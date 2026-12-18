package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Partner view, privacy, badges, notifications, gifts and challenges. The partner is the other registered user. */
@Service
public class SocialService {
  public record Person(long id, String name) {}
  public record ChallengeRow(long id, String title, LocalDate startDate, LocalDate endDate) {}
  public record Member(long userId, String name, int progress) {}
  private final JdbcClient jdbc; private final DayService days; private final StreakService streaks;
  SocialService(JdbcClient j, DayService d, StreakService s) { jdbc = j; days = d; streaks = s; }

  private Person partner(Long uid) { return jdbc.sql("select id, name from users where id <> :u order by id limit 1").param("u", uid).query(Person.class).optional().orElse(null); }
  private ResponseStatusException bad(String m) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, m); }
  private void ping(Long uid, String text) {
    var who = jdbc.sql("select name from users where id = :u").param("u", uid).query(String.class).single();
    jdbc.sql("insert into notification(user_id, message) select id, :m from users where id <> :u").param("m", who + " " + text).param("u", uid).update();
  }

  public Privacy privacy(Long uid) {
    return jdbc.sql("select share_streak, share_achievements from user_privacy_settings where user_id = :u").param("u", uid).query(Privacy.class).optional().orElse(new Privacy(true, true));
  }
  public Privacy setPrivacy(Long uid, Privacy p) {
    jdbc.sql("insert into user_privacy_settings(user_id, share_streak, share_achievements) values(:u, :a, :b) on conflict (user_id) do update set share_streak = excluded.share_streak, share_achievements = excluded.share_achievements")
      .param("u", uid).param("a", p.shareStreak()).param("b", p.shareAchievements()).update();
    return privacy(uid);
  }
  /** Only the fields the partner chose to share are ever returned. */
  public PartnerStreak partnerStreak(Long uid) {
    var p = partner(uid);
    if (p == null) return new PartnerStreak(null, false, null, null);
    if (!privacy(p.id()).shareStreak()) return new PartnerStreak(p.name(), false, null, null);
    var s = streaks.status(p.id());
    return new PartnerStreak(p.name(), true, s.currentStreak(), s.completedToday());
  }

  public List<AchievementView> achievements(Long uid) {
    return jdbc.sql("select a.id, a.achievement_name as name, a.milestone_days as days, a.reward_points as points, (ua.id is not null) as unlocked from achievement a left join user_achievement ua on ua.achievement_id = a.id and ua.user_id = :u order by a.milestone_days")
      .param("u", uid).query(AchievementView.class).list();
  }
  public List<Notice> notices(Long uid) {
    return jdbc.sql("select id, message, (read_at is not null) as seen, to_char(created_at, 'YYYY-MM-DD') as created_at from notification where user_id = :u order by created_at desc, id desc limit 20")
      .param("u", uid).query(Notice.class).list();
  }
  public List<Notice> markRead(Long uid) {
    jdbc.sql("update notification set read_at = now() where user_id = :u and read_at is null").param("u", uid).update();
    return notices(uid);
  }

  public List<GiftView> gifts(Long uid) {
    return jdbc.sql("""
      select g.id, case when g.sender_user_id = :u then 'sent' else 'received' end as direction,
             case when g.sender_user_id = :u then rc.name else sd.name end as other,
             g.description, g.message, a.achievement_name as milestone, g.status, to_char(g.created_at, 'YYYY-MM-DD') as created_at
      from gift g join users sd on sd.id = g.sender_user_id join users rc on rc.id = g.receiver_user_id
      left join achievement a on a.id = g.achievement_id
      where g.sender_user_id = :u or g.receiver_user_id = :u order by g.created_at desc, g.id desc limit 50""")
      .param("u", uid).query(GiftView.class).list();
  }
  /** Records a promise only. Nothing is purchased; the receiver confirms when they actually get it. */
  public List<GiftView> sendGift(Long uid, GiftReq r) {
    var p = partner(uid);
    if (p == null) throw bad("Your partner hasn't joined yet");
    if (r.achievementId() != null && jdbc.sql("select count(*) from achievement where id = :i").param("i", r.achievementId()).query(Integer.class).single() == 0)
      throw bad("Unknown milestone");
    jdbc.sql("insert into gift(sender_user_id, receiver_user_id, description, message, achievement_id, status) values(:u, :r, :d, :m, :a, 'promised')")
      .param("u", uid).param("r", p.id()).param("d", r.description()).param("m", r.message()).param("a", r.achievementId()).update();
    ping(uid, "sent you a gift: " + r.description());
    return gifts(uid);
  }
  public List<GiftView> markReceived(Long uid, Long id) {
    if (jdbc.sql("update gift set status = 'received' where id = :i and receiver_user_id = :u and status = 'promised'").param("i", id).param("u", uid).update() == 0)
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Gift not found");
    return gifts(uid);
  }

  /** With two users every challenge is shared. Progress is counted from qualified streak days, so it cannot be edited. */
  public List<ChallengeView> challenges(Long uid) {
    var out = new java.util.ArrayList<ChallengeView>();
    for (var c : jdbc.sql("select id, title, start_date, end_date from challenge order by start_date desc, id desc limit 20").query(ChallengeRow.class).list()) {
      var ms = jdbc.sql("""
        select u.id as user_id, u.name, (select count(*) from streak_event e where e.user_id = u.id and e.event_type = 'QUALIFIED'
               and e.event_date between :s and :e) as progress
        from challenge_participant p join users u on u.id = p.user_id where p.challenge_id = :c order by u.name""")
        .param("s", c.startDate()).param("e", c.endDate()).param("c", c.id()).query(Member.class).list();
      out.add(new ChallengeView(c.id(), c.title(), c.startDate().toString(), c.endDate().toString(), (int) ChronoUnit.DAYS.between(c.startDate(), c.endDate()) + 1,
        ms.stream().anyMatch(m -> m.userId() == uid), ms.stream().map(m -> new ChallengeMember(m.name(), m.progress(), m.userId() == uid)).toList()));
    }
    return out;
  }
  @Transactional public List<ChallengeView> createChallenge(Long uid, ChallengeReq r) {
    var start = days.today(uid);
    var id = jdbc.sql("insert into challenge(creator_user_id, title, start_date, end_date, challenge_type, status) values(:u, :t, :s, :e, 'consistency', 'active') returning id")
      .param("u", uid).param("t", r.title()).param("s", start).param("e", start.plusDays(r.days() - 1)).query(Long.class).single();
    jdbc.sql("insert into challenge_participant(challenge_id, user_id, progress, status) values(:c, :u, 0, 'active')").param("c", id).param("u", uid).update();
    ping(uid, "started a challenge: " + r.title());
    return challenges(uid);
  }
  @Transactional public List<ChallengeView> join(Long uid, Long id) {
    var end = jdbc.sql("select end_date from challenge where id = :c").param("c", id).query(LocalDate.class).optional()
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Challenge not found"));
    if (end.isBefore(days.today(uid))) throw bad("This challenge has ended");
    jdbc.sql("insert into challenge_participant(challenge_id, user_id, progress, status) values(:c, :u, 0, 'active') on conflict do nothing").param("c", id).param("u", uid).update();
    return challenges(uid);
  }
}
