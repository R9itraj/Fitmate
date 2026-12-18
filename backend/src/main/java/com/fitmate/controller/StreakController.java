package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.StreakService;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/streaks")
public class StreakController {
  private final StreakService streaks;
  StreakController(StreakService s) { streaks = s; }
  @GetMapping("/me") StreakStatus me(Authentication a) { var id = Long.valueOf(a.getName()); streaks.evaluate(id); return streaks.status(id); }
  @GetMapping("/history") List<StreakEvent> history(Authentication a) { return streaks.history(Long.valueOf(a.getName())); }
}
