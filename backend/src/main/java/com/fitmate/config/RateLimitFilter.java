package com.fitmate.config;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Per-IP request limits: 10 a minute for sign-in and sign-up, 300 a minute for everything else. Counts live in memory. */
@Component @Order(-50)   // runs after Spring Security's CORS handling, so 429 replies carry CORS headers and preflight requests are never counted
public class RateLimitFilter extends OncePerRequestFilter {
  private final Map<String, long[]> hits = new ConcurrentHashMap<>();   // key -> {window start ms, count}
  @Override protected void doFilterInternal(HttpServletRequest q, HttpServletResponse s, FilterChain c) throws IOException, ServletException {
    var path = q.getRequestURI(); boolean auth = path.startsWith("/api/v1/auth/");
    if (!path.startsWith("/api/") || allow(q.getRemoteAddr() + (auth ? "|auth" : "|api"), auth ? 10 : 300)) { c.doFilter(q, s); return; }
    s.setStatus(429); s.setContentType("application/problem+json"); s.setHeader("Retry-After", "60");
    s.getWriter().write("{\"title\":\"Too Many Requests\",\"status\":429,\"detail\":\"Too many requests. Wait a minute and try again.\"}");
  }
  boolean allow(String key, int max) {
    long now = System.currentTimeMillis();
    if (hits.size() > 10_000) hits.values().removeIf(w -> now - w[0] > 60_000);
    return hits.compute(key, (k, v) -> v == null || now - v[0] > 60_000 ? new long[] { now, 1 } : new long[] { v[0], v[1] + 1 })[1] <= max;
  }
}
