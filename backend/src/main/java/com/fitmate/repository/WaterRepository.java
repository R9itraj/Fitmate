package com.fitmate.repository;
import com.fitmate.entity.WaterLog;
import java.time.Instant;
import org.springframework.data.jpa.repository.*;
public interface WaterRepository extends JpaRepository<WaterLog, Long> {
  @Query("select coalesce(sum(w.quantityMl), 0) from WaterLog w where w.userId = ?1 and w.loggedAt >= ?2 and w.loggedAt < ?3")
  long total(Long userId, Instant from, Instant to);
}
