package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import com.fitmate.entity.DailyCheckIn;
import com.fitmate.repository.CheckInRepository;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
public class CheckInService {
  private final CheckInRepository repo; private final DayService days;
  CheckInService(CheckInRepository r, DayService d) { repo = r; days = d; }
  public TodayCheckIn today(Long uid) {
    return repo.findByUserIdAndCheckInDate(uid, days.today(uid)).map(this::view).orElse(new TodayCheckIn(null, null));
  }
  /** One check-in per day; saving again today replaces it. Past days cannot be written. */
  @Transactional public TodayCheckIn save(Long uid, CheckInReq r) {
    var date = days.today(uid);
    var c = repo.findByUserIdAndCheckInDate(uid, date).orElseGet(DailyCheckIn::new);
    c.userId = uid; c.checkInDate = date; c.energyLevel = r.energyLevel(); c.sleepQuality = r.sleepQuality();
    c.medicationStatus = r.medicationStatus(); c.digestionStatus = r.digestionStatus();
    c.workoutReadiness = r.workoutReadiness(); c.notes = r.notes();
    return view(repo.save(c));
  }
  private TodayCheckIn view(DailyCheckIn c) {
    return new TodayCheckIn(new CheckInRes(c.energyLevel, c.sleepQuality, c.medicationStatus, c.digestionStatus, c.workoutReadiness, c.notes), suggest(c));
  }
  /** General guidance only. It never diagnoses and never changes medication instructions. */
  private String suggest(DailyCheckIn c) {
    var s = new ArrayList<String>();
    if (c.workoutReadiness.equals("Recovery day")) s.add("Take it easy today. A walk or some stretching is plenty.");
    else if (c.energyLevel <= 2 || c.sleepQuality.equals("Poor") || c.workoutReadiness.equals("Light workout"))
      s.add("Keep today's workout light and the intensity low.");
    else s.add("You're good to go with your planned workout.");
    if (!c.digestionStatus.equals("Normal")) s.add("Sip water through the day and keep meals simple. If it continues, talk to a doctor.");
    if (c.medicationStatus.equals("No")) s.add("Take your medication as prescribed. If you're unsure, ask your doctor or pharmacist.");
    return String.join(" ", s);
  }
}
