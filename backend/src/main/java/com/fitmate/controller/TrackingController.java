package com.fitmate.controller;
import com.fitmate.dto.Dtos.*;
import com.fitmate.service.TrackingService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/v1")
public class TrackingController {
  private final TrackingService t;
  TrackingController(TrackingService t) { this.t = t; }
  private static Long uid(Authentication a) { return Long.valueOf(a.getName()); }
  @GetMapping("/workouts/history") List<WorkoutSummary> history(Authentication a) { return t.history(uid(a)); }
  @PostMapping("/workouts") List<WorkoutSummary> logWorkout(Authentication a, @Valid @RequestBody WorkoutReq r) { return t.logWorkout(uid(a), r); }
  @GetMapping("/nutrition/foods") List<FoodItem> foods() { return t.foods(); }
  @GetMapping("/nutrition/today") NutritionToday nutrition(Authentication a) { return t.nutrition(uid(a)); }
  @PostMapping("/nutrition/food-logs") NutritionToday logFood(Authentication a, @Valid @RequestBody FoodReq r) { return t.logFood(uid(a), r); }
  @DeleteMapping("/nutrition/food-logs/{id}") NutritionToday deleteFood(Authentication a, @PathVariable Long id) { return t.deleteFood(uid(a), id); }
  @GetMapping("/measurements") List<Measurement> measurements(Authentication a) { return t.measurements(uid(a)); }
  @PostMapping("/measurements") List<Measurement> addMeasurement(Authentication a, @Valid @RequestBody MeasurementReq r) { return t.addMeasurement(uid(a), r); }
  @GetMapping("/workouts/plan") List<PlanDay> plan(Authentication a) { return t.plan(uid(a)); }
  @PutMapping("/workouts/plan") List<PlanDay> savePlan(Authentication a, @Valid @RequestBody PlanReq r) { return t.savePlan(uid(a), r); }
  @GetMapping("/workouts/records") List<PersonalRecord> records(Authentication a) { return t.records(uid(a)); }
}
