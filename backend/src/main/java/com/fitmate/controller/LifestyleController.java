package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.LifestyleService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1")
public class LifestyleController {
  private final LifestyleService s;
  LifestyleController(LifestyleService s) { this.s = s; }
  private static Long uid(Authentication a) { return Long.valueOf(a.getName()); }
  @GetMapping("/walks") List<WalkView> walks(Authentication a) { return s.walks(uid(a)); }
  @PostMapping("/walks") List<WalkView> addWalk(Authentication a, @Valid @RequestBody WalkReq r) { return s.addWalk(uid(a), r); }
  @GetMapping("/sleep") List<SleepEntry> sleep(Authentication a) { return s.sleep(uid(a)); }
  @PostMapping("/sleep") List<SleepEntry> addSleep(Authentication a, @Valid @RequestBody SleepReq r) { return s.addSleep(uid(a), r); }
  @GetMapping("/habits") List<HabitView> habits(Authentication a) { return s.habits(uid(a)); }
  @PostMapping("/habits") List<HabitView> addHabit(Authentication a, @Valid @RequestBody HabitReq r) { return s.addHabit(uid(a), r); }
  @PostMapping("/habits/{id}/toggle") List<HabitView> toggleHabit(Authentication a, @PathVariable Long id) { return s.toggleHabit(uid(a), id); }
  @DeleteMapping("/habits/{id}") List<HabitView> deleteHabit(Authentication a, @PathVariable Long id) { return s.deleteHabit(uid(a), id); }
  @GetMapping("/goals") List<GoalView> goals(Authentication a) { return s.goals(uid(a)); }
  @PostMapping("/goals") List<GoalView> addGoal(Authentication a, @Valid @RequestBody GoalReq r) { return s.addGoal(uid(a), r); }
  @PostMapping("/goals/{id}/toggle") List<GoalView> toggleGoal(Authentication a, @PathVariable Long id) { return s.toggleGoal(uid(a), id); }
  @DeleteMapping("/goals/{id}") List<GoalView> deleteGoal(Authentication a, @PathVariable Long id) { return s.deleteGoal(uid(a), id); }
}
