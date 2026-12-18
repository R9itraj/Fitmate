package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.ProfileService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/users/me")
public class UserController {
  private final ProfileService profiles;
  UserController(ProfileService p) { profiles = p; }
  @GetMapping Me me(Authentication a) { return profiles.me(Long.valueOf(a.getName())); }
  @PutMapping Me update(Authentication a, @Valid @RequestBody Profile p) { return profiles.update(Long.valueOf(a.getName()), p); }
}
