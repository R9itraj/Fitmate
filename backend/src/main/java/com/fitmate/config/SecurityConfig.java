package com.fitmate.config;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {
  @Bean SecurityFilterChain chain(HttpSecurity http) throws Exception {
    return http.csrf(c -> c.disable()) // bearer tokens only, no cookies
      .authorizeHttpRequests(a -> a.requestMatchers("/api/v1/auth/**", "/error").permitAll().anyRequest().authenticated())
      .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())).build();
  }
  @Bean PasswordEncoder passwords() { return new BCryptPasswordEncoder(); }
  @Bean SecretKey key(@Value("${app.jwt-secret}") String s) { return new SecretKeySpec(s.getBytes(java.nio.charset.StandardCharsets.UTF_8), "HmacSHA256"); }
  @Bean JwtEncoder encoder(SecretKey k) { return new NimbusJwtEncoder(new ImmutableSecret<>(k)); }
  @Bean JwtDecoder decoder(SecretKey k) { return NimbusJwtDecoder.withSecretKey(k).build(); }
}
