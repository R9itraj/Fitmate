package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/auth")
public class AuthController {
  private final AuthService auth;
  AuthController(AuthService a) { auth = a; }
  @PostMapping("/register") Token register(@Valid @RequestBody Register r) { return auth.register(r); }
  @PostMapping("/login") Token login(@Valid @RequestBody Login l) { return auth.login(l); }
  @PostMapping("/refresh") Token refresh(@Valid @RequestBody RefreshReq r) { return auth.refresh(r.refreshToken()); }
  @PostMapping("/logout") @ResponseStatus(HttpStatus.NO_CONTENT) void logout(@Valid @RequestBody RefreshReq r) { auth.logout(r.refreshToken()); }
}
