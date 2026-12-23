import type { Clearance, L, PhaseState, Profile, Question, Reminders, Routine, RoutineItem } from "./types";
import { DEFAULT_ROUTINE_IDS, getExercise } from "./exercises";

/** A new person starts with an empty profile: nothing about anyone's injury is assumed. */
export const DEFAULT_PROFILE: Profile = {
  hand: "left",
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

/** Nothing is authorised until the person records what their own clinician said. */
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
  weeklyMeasurement: { enabled: true, time: "10:00", weekday: 0 },
  appointments: { enabled: true, hoursBefore: 24 },
  assessment: { enabled: false, everyDays: 28, time: "10:00" },
};

export const DEFAULT_QUESTIONS: L[] = [
  { en: "If I had a fracture, has it completely united?", fr: "Si j'ai eu une fracture, est-elle complètement consolidée ?" },
  { en: "If I have hardware (plate, screws, pin), is it correctly positioned?", fr: "Si j'ai du matériel (plaque, vis, broche), est-il bien positionné ?" },
  { en: "Could hardware affect tendon movement?", fr: "Du matériel peut-il gêner le mouvement des tendons ?" },
  { en: "Are there signs of tendon adhesions?", fr: "Y a-t-il des signes d'adhérences tendineuses ?" },
  { en: "What is causing the remaining loss of finger mobility?", fr: "Qu'est-ce qui cause la perte de mobilité restante des doigts ?" },
  { en: "Am I authorised to start resistance exercises?", fr: "Suis-je autorisé(e) à commencer les exercices contre résistance ?" },
  { en: "Can I begin using dumbbells, and at what weight?", fr: "Puis-je commencer les haltères, et avec quel poids ?" },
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
