package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import com.fitmate.repository.ProfileRepository;
import java.util.List;
import java.util.function.ToDoubleFunction;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Workouts, food logs and body measurements. Every query is scoped by user_id taken from the JWT. */
@Service
public class TrackingService {
  private final JdbcClient jdbc; private final DayService days; private final ProfileRepository profiles;
  TrackingService(JdbcClient j, DayService d, ProfileRepository p) { jdbc = j; days = d; profiles = p; }

  public List<WorkoutSummary> history(Long uid) {
    return jdbc.sql("""
      select w.id, w.workout_date, w.workout_type, w.duration, count(distinct e.id) as exercises,
             coalesce(sum(s.weight * s.repetitions), 0) as volume
      from workout w left join exercise e on e.workout_id = w.id left join exercise_set s on s.exercise_id = e.id
      where w.user_id = :u group by w.id order by w.workout_date desc, w.id desc limit 20""")
      .param("u", uid).query(WorkoutSummary.class).list();
  }
  @Transactional public List<WorkoutSummary> logWorkout(Long uid, WorkoutReq r) {
    var wid = jdbc.sql("insert into workout(user_id, workout_date, workout_type, duration, status) values(:u, :d, :t, :m, 'completed') returning id")
      .param("u", uid).param("d", days.today(uid)).param("t", r.workoutType()).param("m", r.durationMin()).query(Long.class).single();
    for (var e : r.exercises()) {
      var eid = jdbc.sql("insert into exercise(workout_id, exercise_name, muscle_group) values(:w, :n, :g) returning id")
        .param("w", wid).param("n", e.name()).param("g", e.muscleGroup()).query(Long.class).single();
      int n = 1;
      for (var s : e.sets()) jdbc.sql("insert into exercise_set(exercise_id, set_number, weight, repetitions) values(:e, :n, :w, :r)")
        .param("e", eid).param("n", n++).param("w", s.weight()).param("r", s.reps()).update();
    }
    return history(uid);
  }

  public List<FoodItem> foods() { return jdbc.sql("select id, name, kcal, protein, carbs, fat from food_item order by name").query(FoodItem.class).list(); }
  public NutritionToday nutrition(Long uid) {
    var w = days.window(uid);
    var rows = jdbc.sql("""
      select id, food_name as name, meal_type, quantity_grams as grams, calories, protein, carbohydrates as carbs, fat
      from food_log where user_id = :u and logged_at >= :a and logged_at < :b order by logged_at""")
      .param("u", uid).param("a", w[0]).param("b", w[1]).query(FoodEntry.class).list();
    var p = profiles.findById(uid).orElseThrow();
    return new NutritionToday(rows, new Totals(sum(rows, FoodEntry::calories), sum(rows, FoodEntry::protein), sum(rows, FoodEntry::carbs), sum(rows, FoodEntry::fat)),
      p.calorieTarget, p.proteinTarget, p.carbTarget, p.fatTarget);
  }
  /** Macros are computed here from per-100 g values, never trusted from the client for database foods. */
  public NutritionToday logFood(Long uid, FoodReq r) {
    String name = r.name(); Double k, p, c, f;
    if (r.foodItemId() != null) {
      var it = jdbc.sql("select id, name, kcal, protein, carbs, fat from food_item where id = :i").param("i", r.foodItemId())
        .query(FoodItem.class).optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown food"));
      name = it.name(); k = it.kcal(); p = it.protein(); c = it.carbs(); f = it.fat();
    } else {
      k = r.kcal(); p = r.protein(); c = r.carbs(); f = r.fat();
      if (name == null || name.isBlank() || k == null || p == null || c == null || f == null)
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Custom foods need a name and calories, protein, carbs and fat per 100 g");
    }
    double m = r.grams() / 100;
    jdbc.sql("insert into food_log(user_id, food_name, quantity_grams, calories, protein, carbohydrates, fat, meal_type, logged_at) values(:u, :n, :g, :k, :p, :c, :f, :t, now())")
      .param("u", uid).param("n", name).param("g", r.grams()).param("k", round(k * m)).param("p", round(p * m))
      .param("c", round(c * m)).param("f", round(f * m)).param("t", r.mealType()).update();
    return nutrition(uid);
  }
  public NutritionToday deleteFood(Long uid, Long id) {
    jdbc.sql("delete from food_log where id = :i and user_id = :u").param("i", id).param("u", uid).update();
    return nutrition(uid);
  }
  private static double round(double v) { return Math.round(v * 10) / 10.0; }
  private static double sum(List<FoodEntry> l, ToDoubleFunction<FoodEntry> f) { return round(l.stream().mapToDouble(f).sum()); }

  public List<Measurement> measurements(Long uid) {
    return jdbc.sql("select to_char(recorded_at, 'YYYY-MM-DD') as entry_date, weight, waist, chest, arms, hips from body_measurement where user_id = :u order by recorded_at desc limit 30")
      .param("u", uid).query(Measurement.class).list();
  }
  public List<Measurement> addMeasurement(Long uid, MeasurementReq r) {
    if (r.weight() == null && r.waist() == null && r.chest() == null && r.arms() == null && r.hips() == null)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter at least one measurement");
    jdbc.sql("insert into body_measurement(user_id, weight, waist, chest, arms, hips, recorded_at) values(:u, :w, :a, :c, :r, :h, now())")
      .param("u", uid).param("w", r.weight()).param("a", r.waist()).param("c", r.chest()).param("r", r.arms()).param("h", r.hips()).update();
    return measurements(uid);
  }

  public List<PlanDay> plan(Long uid) {
    var saved = jdbc.sql("select day_of_week, focus from workout_plan where user_id = :u").param("u", uid).query(PlanDay.class).list();
    return java.util.stream.IntStream.rangeClosed(1, 7).mapToObj(day -> saved.stream().filter(p -> p.dayOfWeek() == day).findFirst().orElse(new PlanDay(day, null))).toList();
  }
  @Transactional public List<PlanDay> savePlan(Long uid, PlanReq r) {
    for (var day : r.days()) {
      if (day.focus() == null || day.focus().isBlank()) jdbc.sql("delete from workout_plan where user_id = :u and day_of_week = :d").param("u", uid).param("d", day.dayOfWeek()).update();
      else jdbc.sql("insert into workout_plan(user_id, day_of_week, focus) values(:u, :d, :f) on conflict (user_id, day_of_week) do update set focus = excluded.focus")
        .param("u", uid).param("d", day.dayOfWeek()).param("f", day.focus().trim()).update();
    }
    return plan(uid);
  }
  /** Heaviest set per exercise (ties go to more reps, then the most recent). */
  public List<PersonalRecord> records(Long uid) {
    return jdbc.sql("""
      select distinct on (lower(e.exercise_name)) e.exercise_name as exercise, s.weight, s.repetitions as reps, to_char(w.workout_date, 'YYYY-MM-DD') as date
      from exercise_set s join exercise e on e.id = s.exercise_id join workout w on w.id = e.workout_id
      where w.user_id = :u and s.weight > 0
      order by lower(e.exercise_name), s.weight desc, s.repetitions desc, w.workout_date desc""").param("u", uid).query(PersonalRecord.class).list();
  }
}
