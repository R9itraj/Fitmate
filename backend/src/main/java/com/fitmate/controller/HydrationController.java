package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.WaterService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/hydration")
public class HydrationController {
  private final WaterService svc;
  HydrationController(WaterService s) { svc = s; }
  @GetMapping("/today") WaterToday today(Authentication a) { return svc.today(Long.valueOf(a.getName())); }
  @PostMapping WaterToday add(Authentication a, @Valid @RequestBody WaterReq r) {
    var id = Long.valueOf(a.getName()); svc.add(id, r.quantityMl()); return svc.today(id);
  }
}
