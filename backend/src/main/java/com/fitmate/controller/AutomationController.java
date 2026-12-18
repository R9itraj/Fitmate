package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.AutomationService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1")
public class AutomationController {
  private final AutomationService s;
  AutomationController(AutomationService s) { this.s = s; }
  private static Long uid(Authentication a) { return Long.valueOf(a.getName()); }
  @GetMapping("/reminders") List<ReminderView> list(Authentication a) { return s.list(uid(a)); }
  @PostMapping("/reminders") List<ReminderView> create(Authentication a, @Valid @RequestBody ReminderReq r) { return s.create(uid(a), r); }
  @PutMapping("/reminders/{id}") List<ReminderView> update(Authentication a, @PathVariable Long id, @Valid @RequestBody ReminderReq r) { return s.update(uid(a), id, r); }
  @DeleteMapping("/reminders/{id}") List<ReminderView> delete(Authentication a, @PathVariable Long id) { return s.delete(uid(a), id); }
  @GetMapping("/reminders/due") List<ReminderView> due(Authentication a) { return s.due(uid(a)); }
  @PostMapping("/reminders/{id}/action") List<ReminderView> act(Authentication a, @PathVariable Long id, @Valid @RequestBody ReminderAction r) { return s.act(uid(a), id, r.action()); }
  @GetMapping("/meal-prep") List<MealPrepView> preps(Authentication a) { return s.preps(uid(a)); }
  @PostMapping("/meal-prep") List<MealPrepView> addPrep(Authentication a, @Valid @RequestBody MealPrepReq r) { return s.addPrep(uid(a), r); }
  @DeleteMapping("/meal-prep/{id}") List<MealPrepView> deletePrep(Authentication a, @PathVariable Long id) { return s.deletePrep(uid(a), id); }
}
