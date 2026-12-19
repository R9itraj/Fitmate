package com.fitmate.service;
import com.fitmate.dto.Dtos.*;
import com.fitmate.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
public class ProfileService {
  private final UserRepository users; private final ProfileRepository profiles;
  ProfileService(UserRepository u, ProfileRepository p) { users = u; profiles = p; }
  public Me me(Long id) {
    var p = profiles.findById(id).orElseThrow();
    return new Me(users.findById(id).orElseThrow().name,
      new Profile(p.age, p.height, p.currentWeight, p.targetWeight, p.fitnessGoal, p.activityLevel, p.dietaryPreference, p.waterTargetMl, p.calorieTarget, p.proteinTarget, p.carbTarget, p.fatTarget));
  }
  @Transactional public Me update(Long id, Profile d) {
    var p = profiles.findById(id).orElseThrow();
    p.age = d.age(); p.height = d.height(); p.currentWeight = d.currentWeight(); p.targetWeight = d.targetWeight();
    p.fitnessGoal = d.fitnessGoal(); p.activityLevel = d.activityLevel(); p.dietaryPreference = d.dietaryPreference(); p.waterTargetMl = d.waterTargetMl(); p.calorieTarget = d.calorieTarget(); p.proteinTarget = d.proteinTarget(); p.carbTarget = d.carbTarget(); p.fatTarget = d.fatTarget();
    return me(id);
  }
}
