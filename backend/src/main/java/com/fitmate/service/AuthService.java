package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import com.fitmate.entity.*;
import com.fitmate.repository.*;
import java.time.*;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
  private final UserRepository users; private final ProfileRepository profiles;
  private final PasswordEncoder passwords; private final JwtEncoder jwt;
  private final List<String> allowed;
  AuthService(UserRepository u, ProfileRepository p, PasswordEncoder e, JwtEncoder j, @Value("${app.allowed-emails}") List<String> allowed) {
    users = u; profiles = p; passwords = e; jwt = j; this.allowed = allowed.stream().map(String::toLowerCase).toList();
  }
  @Transactional public Token register(Register r) {
    var email = r.email().toLowerCase();
    if (!allowed.contains(email)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This email is not on the invite list");
    if (users.findByEmail(email).isPresent()) throw new ResponseStatusException(HttpStatus.CONFLICT, "Account already exists. Sign in instead");
    try { ZoneId.of(r.timezone()); } catch (DateTimeException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown timezone"); }
    var u = new User(); u.name = r.name(); u.email = email; u.timezone = r.timezone(); u.passwordHash = passwords.encode(r.password());
    users.save(u);
    var p = new UserProfile(); p.userId = u.id; profiles.save(p);
    return token(u);
  }
  public Token login(Login l) {
    return users.findByEmail(l.email().toLowerCase()).filter(u -> passwords.matches(l.password(), u.passwordHash)).map(this::token)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Wrong email or password"));
  }
  private Token token(User u) {
    var claims = JwtClaimsSet.builder().subject(u.id.toString()).issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(3600)).build();
    return new Token(jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue());
  }
}
