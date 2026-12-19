package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import com.fitmate.entity.*;
import com.fitmate.repository.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.Base64;
import java.util.HexFormat;
import org.springframework.jdbc.core.simple.JdbcClient;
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
  private final PasswordEncoder passwords; private final JwtEncoder jwt; private final JdbcClient jdbc;
  private final List<String> allowed;
  AuthService(UserRepository u, ProfileRepository p, PasswordEncoder e, JwtEncoder j, JdbcClient jdbc, @Value("${app.allowed-emails}") List<String> allowed) {
    users = u; profiles = p; passwords = e; jwt = j; this.jdbc = jdbc; this.allowed = allowed.stream().map(String::toLowerCase).toList();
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
  private Token token(User u) { return new Token(access(u.id), newRefresh(u.id)); }
  private String access(Long id) {   // short-lived: 15 minutes
    var claims = JwtClaimsSet.builder().subject(id.toString()).issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(900)).build();
    return jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
  }
  /** Only a hash of the refresh token is stored, so a database leak does not leak working tokens. */
  private String newRefresh(Long id) {
    var raw = new byte[32]; new SecureRandom().nextBytes(raw);
    var token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
    jdbc.sql("insert into refresh_token(user_id, token_hash, expires_at) values(:u, :h, :e)").param("u", id).param("h", sha(token)).param("e", OffsetDateTime.now().plusDays(30)).update();
    return token;
  }
  private static String sha(String s) {
    try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8))); }
    catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
  }
  /** Each refresh token works once: using it revokes it and issues a new pair. */
  @Transactional public Token refresh(String token) {
    var uid = jdbc.sql("select user_id from refresh_token where token_hash = :h and not revoked and expires_at > now() for update").param("h", sha(token)).query(Long.class).optional()
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again"));
    jdbc.sql("update refresh_token set revoked = true where token_hash = :h").param("h", sha(token)).update();
    return new Token(access(uid), newRefresh(uid));
  }
  public void logout(String token) { jdbc.sql("update refresh_token set revoked = true where token_hash = :h").param("h", sha(token)).update(); }
}
