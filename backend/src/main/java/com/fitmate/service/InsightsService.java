package com.fitmate.service;
import com.fasterxml.jackson.databind.JsonNode;
import com.fitmate.dto.Dtos.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.client.*;
import org.springframework.web.server.ResponseStatusException;

/** Analytics, rule-based tips and the optional AI assistant. Everything is built from the user's own saved data. */
@Service
public class InsightsService {
  private static final String SYSTEM = "You are FITMATE's fitness assistant. Use only the data provided and never invent numbers or progress. "
    + "If data is missing, say so. Give suggestions, not medical advice. Never advise changing medication or doses, fasting, dehydration or unsafe exercise.";
  private static final String DAYS_SQL = """
    select to_char(g.d, 'YYYY-MM-DD') as "date",
      coalesce((select sum(f.calories) from food_log f where f.user_id = :u and cast(f.logged_at at time zone :tz as date) = g.d), 0) as calories,
      coalesce((select sum(f.protein) from food_log f where f.user_id = :u and cast(f.logged_at at time zone :tz as date) = g.d), 0) as protein,
      coalesce((select sum(w.quantity_ml) from water_log w where w.user_id = :u and cast(w.logged_at at time zone :tz as date) = g.d), 0) as water_ml,
      (select count(*) from workout x where x.user_id = :u and x.workout_date = g.d) as workouts,
      exists(select 1 from streak_event e where e.user_id = :u and e.event_type = 'QUALIFIED' and e.event_date = g.d) as qualified
    from (select cast(generate_series(cast(:start as date), cast(:finish as date), interval '1 day') as date) as d) g order by g.d""";
  private final JdbcClient jdbc; private final DayService days; private final TrackingService tracking; private final WaterService water;
  private final StreakService streaks; private final ProfileService profiles; private final CheckInService checkIns; private final String key, model;
  InsightsService(JdbcClient j, DayService d, TrackingService t, WaterService w, StreakService s, ProfileService p, CheckInService c,
                  @Value("${app.openai-key}") String key, @Value("${app.openai-model}") String model) {
    jdbc = j; days = d; tracking = t; water = w; streaks = s; profiles = p; checkIns = c; this.key = key; this.model = model;
  }
  private static double r1(double v) { return Math.round(v * 10) / 10.0; }
  private static String v(Object o) { return o == null ? "not set" : o.toString(); }

  public Analytics analytics(Long uid, int n) {
    if (!List.of(7, 30, 90, 180, 365).contains(n)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Range must be 7, 30, 90, 180 or 365 days");
    var to = days.today(uid); var from = to.minusDays(n - 1); var tz = days.zone(uid).getId();
    var pts = jdbc.sql(DAYS_SQL).param("u", uid).param("tz", tz).param("start", from).param("finish", to).query(DayPoint.class).list();
    var wt = jdbc.sql("select to_char(recorded_at at time zone :tz, 'YYYY-MM-DD') as \"date\", weight from body_measurement where user_id = :u and weight is not null and recorded_at >= cast(:start as date) order by recorded_at")
      .param("u", uid).param("tz", tz).param("start", from).query(WeightPoint.class).list();
    var sum = new Summary(r1(pts.stream().filter(p -> p.calories() > 0).mapToDouble(DayPoint::calories).average().orElse(0)),
      r1(pts.stream().filter(p -> p.protein() > 0).mapToDouble(DayPoint::protein).average().orElse(0)),
      Math.round(pts.stream().filter(p -> p.waterMl() > 0).mapToDouble(DayPoint::waterMl).average().orElse(0)),
      pts.stream().mapToLong(DayPoint::workouts).sum(), pts.stream().filter(DayPoint::qualified).count(),
      wt.size() >= 2 ? r1(wt.get(wt.size() - 1).weight() - wt.get(0).weight()) : null);
    return new Analytics(pts, wt, sum);
  }

  /** Simple rules over today's saved data. They suggest; they never prescribe. */
  public List<String> recommendations(Long uid) {
    var tips = new ArrayList<String>();
    var n = tracking.nutrition(uid); var w = water.today(uid); var c = checkIns.today(uid).checkIn();
    if (n.proteinTarget() != null) {
      double left = n.proteinTarget() - n.totals().protein();
      if (left > 0) {
        var f = jdbc.sql("select id, name, kcal, protein, carbs, fat from food_item where name not like 'Whey%' order by protein desc limit 1").query(FoodItem.class).single();
        tips.add("You have about %.0f g of protein left today. %s has roughly %.0f g per 100 g (approximate).".formatted(left, f.name(), f.protein()));
      } else tips.add("You've reached your protein target today.");
    }
    if (n.calorieTarget() != null) {
      double left = n.calorieTarget() - n.totals().calories();
      tips.add(left > 0 ? "About %.0f kcal left of your daily target.".formatted(left) : "You've reached your calorie target today.");
    }
    if (w.targetMl() != null && w.totalMl() < w.targetMl()) tips.add("You've had %d of %d ml of water. A glass (250 ml) now helps.".formatted(w.totalMl(), w.targetMl()));
    var today = days.today(uid);
    boolean trained = jdbc.sql("select count(*) from workout where user_id = :u and workout_date = :d").param("u", uid).param("d", today).query(Integer.class).single() > 0;
    var last = jdbc.sql("select workout_type from workout where user_id = :u order by workout_date desc, id desc limit 1").param("u", uid).query(String.class).optional();
    if (trained) tips.add("Workout logged today. Nice work.");
    else if (c != null && c.workoutReadiness().equals("Recovery day")) tips.add("You marked today as a recovery day. Rest is part of training.");
    else if (c != null && c.workoutReadiness().equals("Light workout")) tips.add("You wanted a light workout. Keep the intensity low today.");
    else if (last.isPresent()) tips.add("Your last workout was " + last.get() + ". Consider a different muscle group today, and only add intensity if you feel recovered.");
    else tips.add("No workouts logged yet. Log your first one on the Workout screen.");
    if (n.proteinTarget() == null && n.calorieTarget() == null) tips.add("Set calorie and protein targets in your profile to get nutrition tips.");
    tips.add("These are general suggestions, not medical advice.");
    return tips;
  }

  /** Sends only today's totals, targets, streak, goal and recent workout types. Never notes, check-ins, medication or measurements. */
  public AskRes ask(Long uid, String question) {
    if (key.isBlank()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The AI assistant is switched off. Add OPENAI_API_KEY on the server to turn it on.");
    var n = tracking.nutrition(uid); var w = water.today(uid); var p = profiles.me(uid).profile();
    var recent = jdbc.sql("select workout_type from workout where user_id = :u order by workout_date desc, id desc limit 3").param("u", uid).query(String.class).list();
    var data = "Today so far: %s kcal (target %s), protein %s g (target %s), carbs %s g, fat %s g, water %s ml (target %s). Streak: %s days. Goal: %s. Activity level: %s. Diet: %s. Recent workouts: %s."
      .formatted(n.totals().calories(), v(n.calorieTarget()), n.totals().protein(), v(n.proteinTarget()), n.totals().carbs(), n.totals().fat(), w.totalMl(), v(w.targetMl()),
        streaks.status(uid).currentStreak(), v(p.fitnessGoal()), v(p.activityLevel()), v(p.dietaryPreference()), recent.isEmpty() ? "none logged" : String.join(", ", recent));
    var f = new SimpleClientHttpRequestFactory(); f.setConnectTimeout(5000); f.setReadTimeout(30000);
    try {
      JsonNode res = RestClient.builder().requestFactory(f).build().post().uri("https://api.openai.com/v1/chat/completions")
        .header("Authorization", "Bearer " + key).contentType(MediaType.APPLICATION_JSON)
        .body(Map.of("model", model, "messages", List.of(Map.of("role", "system", "content", SYSTEM), Map.of("role", "user", "content", data + "\n\nQuestion: " + question))))
        .retrieve().body(JsonNode.class);
      return new AskRes(res.path("choices").path(0).path("message").path("content").asText("No answer was returned."));
    } catch (RestClientException e) { throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "The AI service could not be reached. Check your key and try again."); }
  }
}
