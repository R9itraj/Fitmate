package com.fitmate.dto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
public final class Dtos {
  public record Register(@NotBlank String name, @NotBlank @Email String email, @Size(min = 8, max = 72) String password, @NotBlank String timezone) {}
  public record Login(@NotBlank String email, @NotBlank String password) {}
  public record Token(String token, String refreshToken) {}
  public record RefreshReq(@NotBlank String refreshToken) {}
  public record Profile(@Min(13) @Max(120) Integer age, @Positive Double height, @Positive Double currentWeight,
    @Positive Double targetWeight, String fitnessGoal, String activityLevel, String dietaryPreference, @Positive Integer waterTargetMl, @Positive Integer calorieTarget, @Positive Integer proteinTarget, @Positive Integer carbTarget, @Positive Integer fatTarget) {}
  public record Me(String name, Profile profile) {}
  public record CheckInReq(@Min(1) @Max(5) int energyLevel,
    @NotNull @Pattern(regexp = "Poor|Average|Good|Excellent") String sleepQuality,
    @NotNull @Pattern(regexp = "Yes|No|Not scheduled today") String medicationStatus,
    @NotNull @Pattern(regexp = "Normal|Constipated|Bloating|Discomfort") String digestionStatus,
    @NotNull @Pattern(regexp = "Yes|Light workout|Recovery day") String workoutReadiness,
    @Size(max = 500) String notes) {}
  public record CheckInRes(int energyLevel, String sleepQuality, String medicationStatus, String digestionStatus, String workoutReadiness, String notes) {}
  public record TodayCheckIn(CheckInRes checkIn, String suggestion) {}
  public record WaterReq(@Min(1) @Max(2000) int quantityMl) {}
  public record WaterToday(long totalMl, Integer targetMl) {}
  public record SetReq(@DecimalMin("0") @DecimalMax("1000") double weight, @Min(1) @Max(200) int reps) {}
  public record ExerciseReq(@NotBlank @Size(max = 80) String name, @Size(max = 40) String muscleGroup, @Valid @NotEmpty @Size(max = 20) List<SetReq> sets) {}
  public record WorkoutReq(@NotBlank @Size(max = 40) String workoutType, @Min(1) @Max(600) int durationMin, @Valid @NotEmpty @Size(max = 30) List<ExerciseReq> exercises) {}
  public record WorkoutSummary(long id, java.time.LocalDate workoutDate, String workoutType, int duration, long exercises, double volume) {}
  public record FoodItem(long id, String name, double kcal, double protein, double carbs, double fat) {}
  public record FoodReq(Long foodItemId, @Size(max = 80) String name, @DecimalMin("1") @DecimalMax("5000") double grams,
    @NotNull @Pattern(regexp = "Breakfast|Mid-morning|Lunch|Pre-workout|Post-workout|Evening snack|Dinner") String mealType,
    @PositiveOrZero Double kcal, @PositiveOrZero Double protein, @PositiveOrZero Double carbs, @PositiveOrZero Double fat) {}
  public record FoodEntry(long id, String name, String mealType, double grams, double calories, double protein, double carbs, double fat) {}
  public record Totals(double calories, double protein, double carbs, double fat) {}
  public record NutritionToday(List<FoodEntry> entries, Totals totals, Integer calorieTarget, Integer proteinTarget, Integer carbTarget, Integer fatTarget) {}
  public record MeasurementReq(@Positive Double weight, @Positive Double waist, @Positive Double chest, @Positive Double arms, @Positive Double hips) {}
  public record Measurement(String entryDate, Double weight, Double waist, Double chest, Double arms, Double hips) {}
  public record Milestone(int days, String name) {}
  public record StreakStatus(int currentStreak, int longestStreak, boolean completedToday, boolean checkInDone, boolean activityDone,
    int freezes, Milestone nextMilestone, int xp, String unlockedToday) {}
  public record StreakEvent(String eventDate, String eventType, String description) {}
  public record Privacy(boolean shareStreak, boolean shareAchievements) {}
  public record PartnerStreak(String name, boolean visible, Integer currentStreak, Boolean completedToday) {}
  public record AchievementView(long id, String name, int days, int points, boolean unlocked) {}
  public record Notice(long id, String message, boolean seen, String createdAt) {}
  public record GiftReq(@NotBlank @Size(max = 200) String description, @Size(max = 300) String message, Long achievementId) {}
  public record GiftView(long id, String direction, String other, String description, String message, String milestone, String status, String createdAt) {}
  public record ChallengeReq(@NotBlank @Size(max = 80) String title, @Min(3) @Max(365) int days) {}
  public record ChallengeMember(String name, int progress, boolean me) {}
  public record ChallengeView(long id, String title, String startDate, String endDate, int totalDays, boolean joined, List<ChallengeMember> members) {}
  public record ReminderReq(@NotNull @Pattern(regexp = "Water|Medication|Green tea|Breakfast|Lunch|Dinner|Workout|Post-workout meal|Evening walk|Sleep") String type,
    @NotNull @Pattern(regexp = "([01]\\d|2[0-3]):[0-5]\\d") String time, @NotNull @Pattern(regexp = "Daily|Weekdays") String recurrence,
    boolean enabled, @Size(max = 60) String label) {}
  public record ReminderView(long id, String type, String time, String recurrence, boolean enabled, String label) {}
  public record ReminderAction(@NotNull @Pattern(regexp = "done|skip|snooze") String action) {}
  public record MealPrepReq(@NotBlank @Size(max = 80) String title, @NotNull @Pattern(regexp = "([01]\\d|2[0-3]):[0-5]\\d") String time,
    @Min(1) @Max(480) int durationMin, @Size(max = 1000) String ingredients, @Size(max = 2000) String instructions) {}
  public record MealPrepView(long id, String title, String time, int durationMin, String ingredients, String instructions) {}
  public record DayPoint(String date, double calories, double protein, long waterMl, long workouts, boolean qualified) {}
  public record WeightPoint(String date, double weight) {}
  public record Summary(double avgCalories, double avgProtein, double avgWaterMl, long workouts, long qualifiedDays, Double weightChange) {}
  public record Analytics(List<DayPoint> days, List<WeightPoint> weight, Summary summary) {}
  public record AskReq(@NotBlank @Size(max = 500) String question) {}
  public record AskRes(String answer) {}
  public record WalkReq(@Min(60) @Max(43200) int durationSec, @Min(0) @Max(100000) int distanceM) {}
  public record WalkView(String date, int durationSec, int distanceM, Integer kcalEst) {}
  public record SleepReq(@NotNull @Pattern(regexp = "([01]\\d|2[0-3]):[0-5]\\d") String bedtime, @NotNull @Pattern(regexp = "([01]\\d|2[0-3]):[0-5]\\d") String wake) {}
  public record SleepEntry(String date, double hours) {}
  public record HabitReq(@NotBlank @Size(max = 60) String title) {}
  public record HabitView(long id, String title, boolean doneToday) {}
  public record GoalReq(@NotBlank @Size(max = 100) String title, @NotNull java.time.LocalDate targetDate) {}
  public record GoalView(long id, String title, String targetDate, boolean done) {}
  public record PlanDay(@Min(1) @Max(7) int dayOfWeek, @Size(max = 40) String focus) {}
  public record PlanReq(@Valid @NotEmpty @Size(max = 7) List<PlanDay> days) {}
  public record PersonalRecord(String exercise, double weight, int reps, String date) {}
}
