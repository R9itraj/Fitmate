package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import com.fitmate.repository.ProfileRepository;
import java.time.*;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Walks, sleep, daily habits and personal goals. All rows belong to the signed-in user. GPS routes are never stored, only distance and time. */
@Service
public class LifestyleService {
  private final JdbcClient jdbc; private final DayService days; private final ProfileRepository profiles;
  LifestyleService(JdbcClient j, DayService d, ProfileRepository p) { jdbc = j; days = d; profiles = p; }
  private ResponseStatusException bad(HttpStatus s, String m) { return new ResponseStatusException(s, m); }

  public List<WalkView> walks(Long uid) {
    return jdbc.sql("select to_char(walked_on, 'YYYY-MM-DD') as \"date\", duration_sec, distance_m, kcal_est from walk_log where user_id = :u order by walked_on desc, id desc limit 14")
      .param("u", uid).query(WalkView.class).list();
  }
  /** Rejects speeds no walker could reach, so a streak day cannot be faked with a made-up distance. */
  public List<WalkView> addWalk(Long uid, WalkReq r) {
    if (r.distanceM() > r.durationSec() * 6.0) throw bad(HttpStatus.BAD_REQUEST, "That looks too fast for a walk, so it wasn't saved");
    var kg = profiles.findById(uid).orElseThrow().currentWeight;
    Integer kcal = kg == null ? null : (int) Math.round(3.5 * kg * r.durationSec() / 3600.0);   // rough estimate: walking is about 3.5 MET
    jdbc.sql("insert into walk_log(user_id, walked_on, duration_sec, distance_m, kcal_est) values(:u, :d, :s, :m, :k)")
      .param("u", uid).param("d", days.today(uid)).param("s", r.durationSec()).param("m", r.distanceM()).param("k", kcal).update();
    return walks(uid);
  }

  public List<SleepEntry> sleep(Long uid) {
    return jdbc.sql("select to_char(woke_at at time zone :tz, 'YYYY-MM-DD') as \"date\", round(cast(extract(epoch from woke_at - slept_at) / 3600.0 as numeric), 1) as hours from sleep_log where user_id = :u and woke_at is not null and slept_at is not null order by woke_at desc limit 7")
      .param("u", uid).param("tz", days.zone(uid).getId()).query(SleepEntry.class).list();
  }
  /** Logs last night's sleep, ending this morning. Saving again today replaces it. */
  @Transactional public List<SleepEntry> addSleep(Long uid, SleepReq r) {
    var z = days.zone(uid); var today = days.today(uid);
    var wakeT = LocalTime.parse(r.wake()); var bedT = LocalTime.parse(r.bedtime());
    var wake = ZonedDateTime.of(today, wakeT, z);
    var slept = ZonedDateTime.of(bedT.isBefore(wakeT) ? today : today.minusDays(1), bedT, z);
    if (wake.toInstant().isAfter(Instant.now())) throw bad(HttpStatus.BAD_REQUEST, "Wake time can't be in the future");
    if (Duration.between(slept, wake).toHours() > 16) throw bad(HttpStatus.BAD_REQUEST, "Sleep longer than 16 hours isn't accepted");
    var w = days.window(uid);
    jdbc.sql("delete from sleep_log where user_id = :u and woke_at >= :a and woke_at < :b").param("u", uid).param("a", w[0]).param("b", w[1]).update();
    jdbc.sql("insert into sleep_log(user_id, slept_at, woke_at) values(:u, :s, :w)").param("u", uid).param("s", slept.toOffsetDateTime()).param("w", wake.toOffsetDateTime()).update();
    return sleep(uid);
  }

  public List<HabitView> habits(Long uid) {
    return jdbc.sql("select h.id, h.title, exists(select 1 from habit_log l where l.habit_id = h.id and l.day = :d) as done_today from habit h where h.user_id = :u order by h.id")
      .param("u", uid).param("d", days.today(uid)).query(HabitView.class).list();
  }
  public List<HabitView> addHabit(Long uid, HabitReq r) {
    jdbc.sql("insert into habit(user_id, title) values(:u, :t)").param("u", uid).param("t", r.title()).update();
    return habits(uid);
  }
  @Transactional public List<HabitView> toggleHabit(Long uid, Long id) {
    if (jdbc.sql("select count(*) from habit where id = :i and user_id = :u").param("i", id).param("u", uid).query(Integer.class).single() == 0) throw bad(HttpStatus.NOT_FOUND, "Habit not found");
    var d = days.today(uid);
    if (jdbc.sql("delete from habit_log where habit_id = :i and day = :d").param("i", id).param("d", d).update() == 0)
      jdbc.sql("insert into habit_log(habit_id, day) values(:i, :d)").param("i", id).param("d", d).update();
    return habits(uid);
  }
  public List<HabitView> deleteHabit(Long uid, Long id) {
    jdbc.sql("delete from habit where id = :i and user_id = :u").param("i", id).param("u", uid).update();
    return habits(uid);
  }

  public List<GoalView> goals(Long uid) {
    return jdbc.sql("select id, title, to_char(goal_date, 'YYYY-MM-DD') as target_date, done from daily_goal where user_id = :u order by done, goal_date, id")
      .param("u", uid).query(GoalView.class).list();
  }
  public List<GoalView> addGoal(Long uid, GoalReq r) {
    jdbc.sql("insert into daily_goal(user_id, title, goal_date) values(:u, :t, :d)").param("u", uid).param("t", r.title()).param("d", r.targetDate()).update();
    return goals(uid);
  }
  public List<GoalView> toggleGoal(Long uid, Long id) {
    if (jdbc.sql("update daily_goal set done = not done where id = :i and user_id = :u").param("i", id).param("u", uid).update() == 0) throw bad(HttpStatus.NOT_FOUND, "Goal not found");
    return goals(uid);
  }
  public List<GoalView> deleteGoal(Long uid, Long id) {
    jdbc.sql("delete from daily_goal where id = :i and user_id = :u").param("i", id).param("u", uid).update();
    return goals(uid);
  }
}
