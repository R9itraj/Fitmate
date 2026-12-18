package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.CheckInService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/check-ins")
public class CheckInController {
  private final CheckInService svc;
  CheckInController(CheckInService s) { svc = s; }
  @GetMapping("/today") TodayCheckIn today(Authentication a) { return svc.today(Long.valueOf(a.getName())); }
  @PostMapping TodayCheckIn save(Authentication a, @Valid @RequestBody CheckInReq r) { return svc.save(Long.valueOf(a.getName()), r); }
}
