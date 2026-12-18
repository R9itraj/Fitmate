package com.fitmate.entity;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name = "water_log")
public class WaterLog {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  public Long userId;
  public Integer quantityMl;
  public Instant loggedAt;
}
