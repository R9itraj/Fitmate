#!/usr/bin/env bash
# Adds one record of every kind through the real API, then shows table row counts before and after.
# Usage: scripts/smoke.sh your@email.com your-password   (run from the fitmate folder, backend running)
set -euo pipefail
B=http://localhost:8080/api/v1
counts() { docker compose exec -T db psql -U fitmate -d fitmate -At -c "
  select 'water_log', count(*) from water_log union all select 'daily_check_in', count(*) from daily_check_in
  union all select 'workout', count(*) from workout union all select 'exercise_set', count(*) from exercise_set
  union all select 'food_log', count(*) from food_log union all select 'body_measurement', count(*) from body_measurement;"; }
T=$(curl -sS --fail-with-body -X POST $B/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"$2\"}" | sed -E 's/.*"token":"([^"]+)".*/\1/')
post() { curl -sS --fail-with-body -X POST "$B$1" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d "$2" > /dev/null && echo "saved via $1"; }
echo "--- before"; counts
post /hydration '{"quantityMl":250}'
post /check-ins '{"energyLevel":3,"sleepQuality":"Good","medicationStatus":"Not scheduled today","digestionStatus":"Normal","workoutReadiness":"Yes","notes":"smoke test"}'
post /workouts '{"workoutType":"Smoke","durationMin":10,"exercises":[{"name":"Test","muscleGroup":"Chest","sets":[{"weight":40,"reps":12}]}]}'
post /nutrition/food-logs '{"foodItemId":1,"grams":100,"mealType":"Lunch"}'
post /measurements '{"weight":70}'
echo "--- after"; counts
echo "--- streak"; curl -sS --fail-with-body "$B/streaks/me" -H "Authorization: Bearer $T"; echo
