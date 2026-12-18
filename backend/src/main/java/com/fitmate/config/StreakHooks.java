package com.fitmate.config;
import com.fitmate.service.StreakService;
import jakarta.servlet.http.*;
import org.slf4j.*;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.*;
/** After any successful save that can count toward a streak, re-evaluate the user's streak on the server. */
@Configuration
public class StreakHooks implements WebMvcConfigurer {
  private static final Logger log = LoggerFactory.getLogger(StreakHooks.class);
  private final StreakService streaks;
  StreakHooks(StreakService s) { streaks = s; }
  @Override public void addInterceptors(InterceptorRegistry r) {
    r.addInterceptor(new HandlerInterceptor() {
      @Override public void afterCompletion(HttpServletRequest q, HttpServletResponse s, Object h, Exception ex) {
        var a = SecurityContextHolder.getContext().getAuthentication();
        if (ex != null || a == null || s.getStatus() >= 300) return;
        try { streaks.evaluate(Long.valueOf(a.getName())); } catch (RuntimeException e) { log.error("Streak evaluation failed", e); }
      }
    }).addPathPatterns("/api/v1/check-ins", "/api/v1/hydration", "/api/v1/workouts", "/api/v1/nutrition/food-logs", "/api/v1/walks");
  }
}
