package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.InsightsService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1")
public class InsightsController {
  private final InsightsService s;
  InsightsController(InsightsService s) { this.s = s; }
  private static Long uid(Authentication a) { return Long.valueOf(a.getName()); }
  @GetMapping("/analytics") Analytics analytics(Authentication a, @RequestParam(defaultValue = "30") int days) { return s.analytics(uid(a), days); }
  @GetMapping("/recommendations") List<String> tips(Authentication a) { return s.recommendations(uid(a)); }
  @PostMapping("/assistant") AskRes ask(Authentication a, @Valid @RequestBody AskReq r) { return s.ask(uid(a), r.question()); }
}
