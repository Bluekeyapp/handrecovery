import type { Profile, Reminders, Routine, RoutineItem } from "./types";
import { DEFAULT_ROUTINE_IDS, getExercise } from "./exercises";

export const DEFAULT_PROFILE: Profile = { hand: "left", displayName: "" };

export function defaultRoutineItem(exerciseId: string, enabled = true): RoutineItem {
  const ex = getExercise(exerciseId);
  const ref = ex?.reference;
  return {
    exerciseId,
    enabled,
    sets: ref?.sets ?? 1,
    reps: ref?.reps ?? 3,
    holdSec: ref?.holdSec ?? 3,
    restSec: ref?.restSec ?? 30,
    minutes: ex?.mode === "timed" ? 2 : undefined,
    doseSource: "reference",
  };
}

export const DEFAULT_ROUTINE: Routine = {
  sessionsPerDay: 2,
  sessionTimes: ["09:00", "18:00"],
  days: [0, 1, 2, 3, 4, 5, 6],
  items: DEFAULT_ROUTINE_IDS.map((id) => defaultRoutineItem(id)),
  updatedAt: "",
};

export const DEFAULT_REMINDERS: Reminders = {
  enabled: false,
  weeklyMeasurement: { enabled: true, time: "10:00", weekday: 0 },
  appointments: { enabled: true, hoursBefore: 24 },
};
