// HandRecovery data model.
// All records live locally in IndexedDB (see db.ts). Nothing is sent to a server.

export type ExerciseCategory = "finger" | "wrist" | "crps" | "strength";

export type IllustrationKind =
  | "tendon-glide"
  | "hook-fist"
  | "tabletop"
  | "straight-fist"
  | "gentle-fist"
  | "finger-bend"
  | "thumb-opposition"
  | "finger-spread"
  | "wrist-flexion"
  | "wrist-extension"
  | "radial-deviation"
  | "ulnar-deviation"
  | "pronation"
  | "supination"
  | "desensitisation"
  | "texture"
  | "motor-imagery"
  | "laterality"
  | "mirror"
  | "functional"
  | "dumbbell-flexion"
  | "dumbbell-extension"
  | "dumbbell-deviation"
  | "grip"
  | "finger-resistance"
  | "putty"
  | "functional-grip"
  | "forearm-rotation-weight";

export interface ReferenceDose {
  sets: number;
  reps: number;
  /** seconds each position is held */
  holdSec: number;
  restSec: number;
}

export interface ExerciseDef {
  id: string;
  category: ExerciseCategory;
  name: string;
  area: string;
  objective: string;
  steps: string[];
  difficulty: 1 | 2 | 3;
  equipment: string;
  mistakes: string[];
  start: string;
  reference?: ReferenceDose;
  illustration: IllustrationKind;
  /** "reps" = counted repetitions, "timed" = minutes of practice */
  mode: "reps" | "timed";
  /** unit word for one repetition, e.g. sequence / round */
  repUnit?: string;
}

/** "reference" = the starting dose, never changed. Older versions also stored "clinician". */
export type DoseSource = "reference" | "clinician" | "user";

export interface RoutineItem {
  exerciseId: string;
  enabled: boolean;
  sets: number;
  reps: number;
  holdSec: number;
  restSec: number;
  /** minutes, for timed exercises */
  minutes?: number;
  /** part of every session */
  core?: boolean;
  doseSource: DoseSource;
}

export interface Routine {
  sessionsPerDay: number;
  sessionTimes: string[]; // "HH:MM" per session
  /** 0 = Sunday … 6 = Saturday */
  days: number[];
  items: RoutineItem[];
  /** exercises that take turns, added to the base of every session; -1 = all of them */
  extras: number;
  /** 1 left/right recognition, 2 imagined movement, 3 mirror */
  sdrcStep: 1 | 2 | 3;
  /** day the current step was started */
  sdrcStepSince: string;
  /** show the reminder to warm the hand first */
  heat: boolean;
  updatedAt: string;
}

/** The hand being rehabilitated. */
export type Side = "left" | "right";

/** Older versions also stored medical details here: they stay on the phone and in backups. */
export interface Profile {
  hand: Side;
  displayName: string;
}

export interface SessionItemLog {
  exerciseId: string;
  plannedSets: number;
  plannedReps: number;
  setsDone: number;
  repsDone: number;
  minutesDone?: number;
  skipped: boolean;
}

export interface SessionLog {
  id?: number;
  date: string;
  startedAt: string;
  endedAt: string;
  slot: number; // index in routine.sessionTimes, -1 = extra
  items: SessionItemLog[];
  reducedLoad: boolean;
  stoppedEarly: boolean;
  notes: string;
}

export interface Equipment {
  id?: number;
  kind: "dumbbell" | "putty" | "band" | "ball" | "other";
  name: string;
  weightKg: number | null;
  owned: boolean;
  notes: string;
}

export interface StrengthLog {
  id?: number;
  date: string;
  exerciseId: string;
  equipmentId: number | null;
  loadKg: number;
  sets: number;
  reps: number;
  notes: string;
}

/** Files added in older versions. New ones can no longer be added. */
export interface MedicalDocument {
  id?: number;
  category: string;
  title: string;
  date: string;
  notes: string;
  fileName: string;
  mime: string;
  blob: Blob | null;
  createdAt: string;
}

/** Photos and videos added in older versions. New ones can no longer be added. */
export interface MediaItem {
  id?: number;
  date: string;
  kind: "photo" | "video";
  view: string;
  mime: string;
  blob: Blob;
  note: string;
}

export interface LateralityResult {
  id?: number;
  date: string;
  total: number;
  correct: number;
  avgMs: number;
}

export interface ReminderSlot {
  enabled: boolean;
  time: string;
}

export interface Reminders {
  enabled: boolean;
  /** On/off per session of the routine; the times always come from the routine itself. */
  sessions?: boolean[];
  /** Older versions kept their own times here. Only read to keep a reminder the person had turned off. */
  morning?: ReminderSlot;
  afternoon?: ReminderSlot;
  evening?: ReminderSlot;
}
