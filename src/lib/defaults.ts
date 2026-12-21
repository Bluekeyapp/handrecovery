import type { Clearance, Equipment, L, PhaseState, Profile, Question, Reminders, Routine, RoutineItem } from "./types";
import { DEFAULT_ROUTINE_IDS, getExercise } from "./exercises";

/** Initial medical profile. Editable in Settings. */
export const DEFAULT_PROFILE: Profile = {
  displayName: "",
  accidentDate: "",
  surgeryDate: "",
  primaryInjury: "",
  hardware: "",
  diagnosis: "",
  painDuringExercise: "",
  mechanicalBlock: "",
  secondaryInjury: "",
  notes: "",
};

/** French version of the initial profile, used when the app is first set up in French. */
const DEFAULT_PROFILE_FR: Profile = {
  ...DEFAULT_PROFILE,
  primaryInjury: "",
  hardware: "",
  diagnosis: "",
  painDuringExercise: "",
  mechanicalBlock: "",
  secondaryInjury: "",
  notes: "",
};

export function defaultProfile(lang: "en" | "fr"): Profile {
  return lang === "fr" ? DEFAULT_PROFILE_FR : DEFAULT_PROFILE;
}

/**
 * Initial clearance. Editable in Medical records.
 */
export const DEFAULT_CLEARANCE: Clearance = {
  movementAuthorised: false,
  stretchingAuthorised: false,
  movementAuthorisedBy: "",
  fractureHealingConfirmed: null,
  fractureHealingConfirmedBy: "",
  fractureHealingDate: "",
  latestXrayDate: "",
  latestXrayNotes: "",
  resistanceApproved: false,
  resistanceApprovedBy: "",
  resistanceApprovedDate: "",
  permittedResistanceExercises: [],
  maxLoadKg: null,
  restrictions: "",
  updatedAt: "",
};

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

export const DEFAULT_PHASE: PhaseState = {
  current: 1,
  history: [{ phase: 1, date: "", changedBy: "user", reason: "Initial setup — gentle unweighted mobility" }],
};

export const DEFAULT_REMINDERS: Reminders = {
  enabled: false,
  morning: { enabled: true, time: "09:00" },
  afternoon: { enabled: false, time: "14:00" },
  evening: { enabled: true, time: "18:00" },
  weeklyMeasurement: { enabled: true, time: "10:00", weekday: 0 },
  appointments: { enabled: true, hoursBefore: 24 },
  assessment: { enabled: false, everyDays: 28, time: "10:00" },
};

export const DEFAULT_EQUIPMENT: Equipment[] = [
  { kind: "dumbbell", name: "Dumbbell 1", weightKg: 1, owned: true, notes: "" },
  { kind: "dumbbell", name: "Dumbbell 2", weightKg: 2, owned: true, notes: "" },
  { kind: "dumbbell", name: "Dumbbell 3", weightKg: 5, owned: true, notes: "" },
];

export const DEFAULT_QUESTIONS: L[] = [
  { en: "Has the wrist fracture completely united?", fr: "La fracture du poignet est-elle complètement consolidée ?" },
  { en: "Is the wrist plate correctly positioned?", fr: "La plaque du poignet est-elle correctement positionnée ?" },
  { en: "Could the hardware affect tendon movement?", fr: "Le matériel peut-il gêner le mouvement des tendons ?" },
  { en: "Are there signs of tendon adhesions?", fr: "Y a-t-il des signes d'adhérences tendineuses ?" },
  { en: "What is causing the remaining loss of finger mobility?", fr: "Qu'est-ce qui cause la perte de mobilité restante des doigts ?" },
  { en: "Am I authorised to start resistance exercises?", fr: "Suis-je autorisé(e) à commencer les exercices contre résistance ?" },
  { en: "Can I begin using my dumbbells?", fr: "Puis-je commencer à utiliser mes haltères ?" },
  { en: "Should I have a specialist hand-therapy assessment?", fr: "Devrais-je avoir un bilan en rééducation spécialisée de la main ?" },
  { en: "Would additional CRPS rehabilitation techniques be appropriate?", fr: "Des techniques de rééducation SDRC supplémentaires seraient-elles appropriées ?" },
];

export function defaultQuestions(lang: "en" | "fr"): Question[] {
  return DEFAULT_QUESTIONS.map((q, i) => ({
    text: q[lang],
    answered: false,
    answer: "",
    answeredBy: "",
    answeredDate: "",
    order: i,
  }));
}
