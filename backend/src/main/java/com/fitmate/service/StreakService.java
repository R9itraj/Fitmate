package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Streak rules (all calculated here, never by the frontend):
 * - A day qualifies when the user has saved today's check-in AND logged at least one activity (workout, food or water).
 * - Only the user's current local day is ever evaluated, so past days cannot be back-filled.
 * - The streak row is locked while evaluating and each day counts once, so repeated or concurrent calls are safe.
 * - One missed day is covered automatically by an unused freeze; any longer gap restarts the streak at 1.
 * - A freeze is earned on reaching day 21 and day 30. Milestones come from the achievement table and unlock once.
 */
@Service
public class StreakService {
  public record Row(int currentStreak, int longestStreak, LocalDate lastQualifiedDate) {}
  public record Done(boolean checkin, boolean activity) {}
  private final JdbcClient jdbc; private final DayService days;
  StreakService(JdbcClient j, DayService d) { jdbc = j; days = d; }

  private Done done(Long uid) {
    var w = days.window(uid);
    return jdbc.sql("""
      select exists(select 1 from daily_check_in where user_id = :u and check_in_date = :d) as checkin,
             (exists(select 1 from workout where user_id = :u and workout_date = :d)
              or exists(select 1 from food_log where user_id = :u and logged_at >= :a and logged_at < :b)
              or exists(select 1 from water_log where user_id = :u and logged_at >= :a and logged_at < :b)
              or exists(select 1 from walk_log where user_id = :u and walked_on = :d)) as activity""")
      .param("u", uid).param("d", days.today(uid)).param("a", w[0]).param("b", w[1]).query(Done.class).single();
  }
  private void event(Long uid, LocalDate d, String type, String text) {
    jdbc.sql("insert into streak_event(user_id, event_date, event_type, description) values(:u, :d, :t, :x) on conflict do nothing")
      .param("u", uid).param("d", d).param("t", type).param("x", text).update();
  }
  private boolean useFreeze(Long uid, LocalDate missed) {
    return jdbc.sql("update streak_freeze set used_on = :d where id = (select id from streak_freeze where user_id = :u and used_on is null order by earned_at limit 1)")
      .param("d", missed).param("u", uid).update() > 0;
  }

  @Transactional public void evaluate(Long uid) {
    var today = days.today(uid);
    jdbc.sql("insert into streak(user_id, current_streak, longest_streak) values(:u, 0, 0) on conflict (user_id) do nothing").param("u", uid).update();
    var s = jdbc.sql("select current_streak, longest_streak, last_qualified_date from streak where user_id = :u for update").param("u", uid).query(Row.class).single();
    var last = s.lastQualifiedDate();
    if (last != null && !last.isBefore(today)) return;           // today already counted
    var d = done(uid);
    if (!(d.checkin() && d.activity())) return;                  // minimum commitment not met yet
    int cur;
    if (last == null) cur = 1;
    else {
      long gap = ChronoUnit.DAYS.between(last, today);
      if (gap == 1) cur = s.currentStreak() + 1;
      else if (gap == 2 && useFreeze(uid, today.minusDays(1))) { event(uid, today.minusDays(1), "FREEZE_USED", "A freeze covered a missed day"); cur = s.currentStreak() + 1; }
      else { event(uid, today, "RESET", "Streak restarted after " + (gap - 1) + " missed days"); cur = 1; }
    }
    jdbc.sql("update streak set current_streak = :c, longest_streak = :l, last_qualified_date = :d, updated_at = now() where user_id = :u")
      .param("c", cur).param("l", Math.max(cur, s.longestStreak())).param("d", today).param("u", uid).update();
    event(uid, today, "QUALIFIED", "Day " + cur);
    var unlocked = jdbc.sql("""
      with ins as (insert into user_achievement(user_id, achievement_id, unlocked_at)
                   select :u, id, now() from achievement where milestone_days <= :c
                   on conflict (user_id, achievement_id) do nothing returning achievement_id)
      select a.achievement_name from ins join achievement a on a.id = ins.achievement_id""")
      .param("u", uid).param("c", cur).query(String.class).list();
    for (var name : unlocked) { event(uid, today, "MILESTONE", "Unlocked " + name); notifyPartner(uid, "unlocked " + name + ". Time to celebrate!"); }
    if (cur == 21 || cur == 30) {
      jdbc.sql("insert into streak_freeze(user_id, earned_at) values(:u, now())").param("u", uid).update();
      event(uid, today, "FREEZE_EARNED", "Earned a streak freeze for reaching " + cur + " days");
    }
  }

  /** Tells the partner, unless this user turned off sharing achievements. */
  private void notifyPartner(Long uid, String text) {
    var who = jdbc.sql("select name from users where id = :u").param("u", uid).query(String.class).single();
    jdbc.sql("insert into notification(user_id, message) select id, :m from users where id <> :u and coalesce((select share_achievements from user_privacy_settings where user_id = :u), true)")
      .param("m", who + " just " + text).param("u", uid).update();
  }

  public StreakStatus status(Long uid) {
    var today = days.today(uid);
    var s = jdbc.sql("select current_streak, longest_streak, last_qualified_date from streak where user_id = :u").param("u", uid)
      .query(Row.class).optional().orElse(new Row(0, 0, null));
    var d = done(uid);
    int freezes = jdbc.sql("select count(*) from streak_freeze where user_id = :u and used_on is null").param("u", uid).query(Integer.class).single();
    long gap = s.lastQualifiedDate() == null ? 999 : ChronoUnit.DAYS.between(s.lastQualifiedDate(), today);
    int shown = (gap <= 1 || (gap == 2 && freezes > 0)) ? s.currentStreak() : 0;
    var next = jdbc.sql("select milestone_days as days, achievement_name as name from achievement where milestone_days > :c order by milestone_days limit 1")
      .param("c", shown).query(Milestone.class).optional().orElse(null);
    long xp = jdbc.sql("select coalesce(sum(a.reward_points), 0) from user_achievement ua join achievement a on a.id = ua.achievement_id where ua.user_id = :u")
      .param("u", uid).query(Long.class).single();
    var w = days.window(uid);
    var today_ = jdbc.sql("select a.achievement_name from user_achievement ua join achievement a on a.id = ua.achievement_id where ua.user_id = :u and ua.unlocked_at >= :a and ua.unlocked_at < :b order by a.milestone_days desc limit 1")
      .param("u", uid).param("a", w[0]).param("b", w[1]).query(String.class).optional().orElse(null);
    return new StreakStatus(shown, s.longestStreak(), gap == 0, d.checkin(), d.activity(), freezes, next, (int) xp, today_);
  }
  public List<StreakEvent> history(Long uid) {
    return jdbc.sql("select to_char(event_date, 'YYYY-MM-DD') as event_date, event_type, description from streak_event where user_id = :u order by event_date desc, id desc limit 50")
      .param("u", uid).query(StreakEvent.class).list();
  }
}
