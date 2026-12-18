package com.fitmate.entity;
import jakarta.persistence.*;
import java.time.LocalDate;
@Entity @Table(name = "daily_check_in")
public class DailyCheckIn {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  public Long userId;
  public Integer energyLevel;
  public String sleepQuality, medicationStatus, digestionStatus, workoutReadiness, notes;
  public LocalDate checkInDate;
}
