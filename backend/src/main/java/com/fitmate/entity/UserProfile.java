package com.fitmate.entity;
import jakarta.persistence.*;
@Entity @Table(name = "user_profile")
public class UserProfile {
  @Id public Long userId;
  public Integer age, waterTargetMl, calorieTarget, proteinTarget, carbTarget, fatTarget;
  public Double height, currentWeight, targetWeight;
  public String fitnessGoal, activityLevel, dietaryPreference;
}
