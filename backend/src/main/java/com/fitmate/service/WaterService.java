package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import com.fitmate.entity.WaterLog;
import com.fitmate.repository.*;
import java.time.Instant;
import org.springframework.stereotype.Service;
@Service
public class WaterService {
  private final WaterRepository repo; private final ProfileRepository profiles; private final DayService days;
  WaterService(WaterRepository r, ProfileRepository p, DayService d) { repo = r; profiles = p; days = d; }
  public void add(Long uid, int ml) {
    var w = new WaterLog(); w.userId = uid; w.quantityMl = ml; w.loggedAt = Instant.now(); repo.save(w);
  }
  public WaterToday today(Long uid) {
    var zone = days.zone(uid); var start = days.today(uid).atStartOfDay(zone);
    return new WaterToday(repo.total(uid, start.toInstant(), start.plusDays(1).toInstant()), profiles.findById(uid).orElseThrow().waterTargetMl);
  }
}
