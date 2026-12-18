package com.fitmate.repository;
import com.fitmate.entity.DailyCheckIn;
import java.time.LocalDate;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
public interface CheckInRepository extends JpaRepository<DailyCheckIn, Long> {
  Optional<DailyCheckIn> findByUserIdAndCheckInDate(Long userId, LocalDate date);
}
