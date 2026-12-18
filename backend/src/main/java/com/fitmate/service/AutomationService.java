package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import java.time.*;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Reminders and meal prep. Reminders are pulled by the app (no push yet) and "due" is worked out in the user's own timezone. */
@Service
public class AutomationService {
  private static final String SEL = "select r.id, r.reminder_type as \"type\", to_char(r.scheduled_time, 'HH24:MI') as \"time\", r.recurrence, r.enabled, r.label from reminder r ";
  private final JdbcClient jdbc; private final DayService days;
  AutomationService(JdbcClient j, DayService d) { jdbc = j; days = d; }
  private ResponseStatusException missing(String what) { return new ResponseStatusException(HttpStatus.NOT_FOUND, what + " not found"); }
  private void owns(Long uid, Long id) {
    if (jdbc.sql("select count(*) from reminder where id = :i and user_id = :u").param("i", id).param("u", uid).query(Integer.class).single() == 0) throw missing("Reminder");
  }

  public List<ReminderView> list(Long uid) { return jdbc.sql(SEL + "where r.user_id = :u order by r.scheduled_time, r.id").param("u", uid).query(ReminderView.class).list(); }
  public List<ReminderView> create(Long uid, ReminderReq r) {
    jdbc.sql("insert into reminder(user_id, reminder_type, scheduled_time, recurrence, enabled, label) values(:u, :t, :s, :r, :e, :l)")
      .param("u", uid).param("t", r.type()).param("s", LocalTime.parse(r.time())).param("r", r.recurrence()).param("e", r.enabled()).param("l", r.label()).update();
    return list(uid);
  }
  public List<ReminderView> update(Long uid, Long id, ReminderReq r) {
    if (jdbc.sql("update reminder set reminder_type = :t, scheduled_time = :s, recurrence = :r, enabled = :e, label = :l where id = :i and user_id = :u")
      .param("t", r.type()).param("s", LocalTime.parse(r.time())).param("r", r.recurrence()).param("e", r.enabled()).param("l", r.label()).param("i", id).param("u", uid).update() == 0) throw missing("Reminder");
    return list(uid);
  }
  public List<ReminderView> delete(Long uid, Long id) {
    jdbc.sql("delete from reminder where id = :i and user_id = :u").param("i", id).param("u", uid).update();
    return list(uid);
  }

  /** Due = enabled, scheduled within the last 3 hours today, not yet done or skipped, and not snoozed. Older ones drop off quietly. */
  public List<ReminderView> due(Long uid) {
    var now = ZonedDateTime.now(days.zone(uid));
    var from = now.minusHours(3).toLocalDate().equals(now.toLocalDate()) ? now.minusHours(3).toLocalTime() : LocalTime.MIN;
    return jdbc.sql(SEL + """
      left join reminder_state s on s.reminder_id = r.id and s.day = :d
      where r.user_id = :u and r.enabled and r.scheduled_time <= :t and r.scheduled_time >= :f
        and (r.recurrence = 'Daily' or :w)
        and (s.id is null or (s.status = 'snoozed' and s.snoozed_until <= now()))
      order by r.scheduled_time""")
      .param("d", now.toLocalDate()).param("u", uid).param("t", now.toLocalTime().withSecond(0).withNano(0)).param("f", from)
      .param("w", now.getDayOfWeek().getValue() <= 5).query(ReminderView.class).list();
  }
  @Transactional public List<ReminderView> act(Long uid, Long id, String action) {
    owns(uid, id);
    jdbc.sql("insert into reminder_state(reminder_id, day, status, snoozed_until) values(:r, :d, :s, :t) on conflict (reminder_id, day) do update set status = excluded.status, snoozed_until = excluded.snoozed_until")
      .param("r", id).param("d", days.today(uid)).param("s", action.equals("snooze") ? "snoozed" : action.equals("done") ? "done" : "skipped")
      .param("t", action.equals("snooze") ? OffsetDateTime.now().plusMinutes(30) : null).update();
    return due(uid);
  }

  private static final String PREP = "select id, title, to_char(prep_time, 'HH24:MI') as \"time\", duration_min, ingredients, instructions from meal_prep ";
  public List<MealPrepView> preps(Long uid) { return jdbc.sql(PREP + "where user_id = :u order by prep_time, id").param("u", uid).query(MealPrepView.class).list(); }
  public List<MealPrepView> addPrep(Long uid, MealPrepReq r) {
    jdbc.sql("insert into meal_prep(user_id, title, prep_time, duration_min, ingredients, instructions) values(:u, :t, :s, :d, :i, :n)")
      .param("u", uid).param("t", r.title()).param("s", LocalTime.parse(r.time())).param("d", r.durationMin()).param("i", r.ingredients()).param("n", r.instructions()).update();
    return preps(uid);
  }
  public List<MealPrepView> deletePrep(Long uid, Long id) {
    jdbc.sql("delete from meal_prep where id = :i and user_id = :u").param("i", id).param("u", uid).update();
    return preps(uid);
  }
}
