package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1/auth")
public class AuthController {
  private final AuthService auth;
  AuthController(AuthService a) { auth = a; }
  @PostMapping("/register") Token register(@Valid @RequestBody Register r) { return auth.register(r); }
  @PostMapping("/login") Token login(@Valid @RequestBody Login l) { return auth.login(l); }
}
