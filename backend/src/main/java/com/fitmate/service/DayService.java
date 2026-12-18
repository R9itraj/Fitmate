package com.fitmate.service;
import com.fitmate.repository.UserRepository;
import java.time.*;
import org.springframework.stereotype.Service;
/** "Today" is always the user's own local day, taken from their stored timezone. */
@Service
public class DayService {
  private final UserRepository users;
  DayService(UserRepository u) { users = u; }
  ZoneId zone(Long id) { return ZoneId.of(users.findById(id).orElseThrow().timezone); }
  public LocalDate today(Long id) { return LocalDate.now(zone(id)); }
  public OffsetDateTime[] window(Long id) { var z = zone(id); var s = LocalDate.now(z).atStartOfDay(z); return new OffsetDateTime[] { s.toOffsetDateTime(), s.plusDays(1).toOffsetDateTime() }; }
}
