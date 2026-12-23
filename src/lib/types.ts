// HandRecovery data model.
// All records live locally in IndexedDB (see db.ts). Nothing is sent to a server.

export type Lang = "en" | "fr";
/** A bilingual string. */
export interface L {
  en: string;
  fr: string;
}

export type ExerciseCategory = "finger" | "wrist" | "crps" | "strength";
export type Phase = 1 | 2 | 3 | 4;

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
  /** human description of the reference range, e.g. "3–5 sequences" */
  label: L;
}

export interface ExerciseDef {
  id: string;
  category: ExerciseCategory;
  name: L;
  area: L;
  objective: L;
  steps: L[];
  /** approximate seconds for one repetition (movement + hold) */
  repDurationSec: number;
  difficulty: 1 | 2 | 3;
  equipment: L;
  /** exercise is a candidate for the user's dumbbells (still needs clearance) */
  usesDumbbell?: boolean;
  /** needs explicit resistance clearance before it can be used */
  requiresResistance: boolean;
  restrictions: L[];
  mistakes: L[];
  start: L;
  stop: L;
  reference?: ReferenceDose;
  illustration: IllustrationKind;
  /** CRPS techniques: present as options to discuss with a CRPS‑experienced therapist */
  therapistDiscussion?: boolean;
  /** phase in which the exercise is typically introduced */
  phase: Phase;
  /** "reps" = counted repetitions, "timed" = minutes of practice */
  mode: "reps" | "timed";
  /** unit word for one repetition, e.g. sequence / round */
  repUnit?: L;
}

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
  doseSource: DoseSource;
  clinicianNote?: string;
}

export interface Routine {
  sessionsPerDay: number; // 1–4
  sessionTimes: string[]; // "HH:MM" per session
  /** 0 = Sunday … 6 = Saturday */
  days: number[];
  items: RoutineItem[];
  updatedAt: string;
}

export interface Clearance {
  movementAuthorised: boolean;
  stretchingAuthorised: boolean;
  movementAuthorisedBy: string;
  /** null = unknown / not yet confirmed */
  fractureHealingConfirmed: boolean | null;
  fractureHealingConfirmedBy: string;
  fractureHealingDate: string;
  latestXrayDate: string;
  latestXrayNotes: string;
  resistanceApproved: boolean;
  resistanceApprovedBy: string;
  resistanceApprovedDate: string;
  /** exercise ids explicitly permitted by the clinician */
  permittedResistanceExercises: string[];
  /** maximum load (kg) the clinician has approved; null = no load approved */
  maxLoadKg: number | null;
  restrictions: string;
  updatedAt: string;
}

export interface PhaseChange {
  phase: Phase;
  date: string;
  changedBy: "user" | "clinician";
  reason: string;
}

export interface PhaseState {
  current: Phase;
  history: PhaseChange[];
}

/** The hand being rehabilitated. */
export type Side = "left" | "right";

export interface Profile {
  hand: Side;
  displayName: string;
  accidentDate: string;
  surgeryDate: string;
  primaryInjury: string;
  hardware: string;
  diagnosis: string;
  painDuringExercise: string;
  mechanicalBlock: string;
  secondaryInjury: string;
  notes: string;
}

export type Level = 0 | 1 | 2 | 3; // none / mild / moderate / severe

export interface SymptomLog {
  id?: number;
  date: string; // YYYY-MM-DD
  painBefore: number | null;
  painAfter: number | null;
  painMorning: number | null;
  swelling: Level | null;
  fingerStiffness: Level | null;
  wristStiffness: Level | null;
  touchSensitivity: Level | null;
  colourChange: boolean;
  temperatureChange: boolean;
  numbness: boolean;
  weakness: boolean;
  /** thumb/finger crackling or new pain on movement, or sudden loss of bending/straightening (tendon near the plate) */
  tendonSigns?: boolean;
  /** fever, spreading redness/heat, or a leaking or reopening scar */
  infectionSigns?: boolean;
  tolerance: "good" | "ok" | "poor" | null;
  comments: string;
  sample?: boolean;
  updatedAt?: string;
}

export interface FingerSet<T> {
  index: T;
  middle: T;
  ring: T;
  little: T;
}

export interface Measurement {
  id?: number;
  date: string;
  hand: Side;
  fist: "full" | "partial" | "unable" | null;
  /** fingertip-to-distal-palmar-crease distance, cm (null = not measured) */
  tipToPalm: FingerSet<number | null>;
  thumbOpposition: FingerSet<boolean>;
  /** 0 = moves freely … 3 = very limited */
  individualFingerMovement: Level | null;
  fingerStiffness: Level | null;
  wristFlexion: number | null;
  wristExtension: number | null;
  radialDeviation: number | null;
  ulnarDeviation: number | null;
  pronation: number | null;
  supination: number | null;
  measuredBy: "self" | "clinician";
  method: "goniometer" | "estimate" | "photo";
  notes: string;
  sample?: boolean;
}

export interface SessionItemLog {
  exerciseId: string;
  plannedSets: number;
  plannedReps: number;
  setsDone: number;
  repsDone: number;
  minutesDone?: number;
  skipped: boolean;
  discomfort: boolean;
}

export interface SessionLog {
  id?: number;
  date: string;
  startedAt: string;
  endedAt: string;
  slot: number; // index in routine.sessionTimes, -1 = extra
  items: SessionItemLog[];
  painBefore: number | null;
  painAfter: number | null;
  reducedLoad: boolean;
  stoppedEarly: boolean;
  stopReason: string;
  notes: string;
  sample?: boolean;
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
  painAfter: number | null;
  notes: string;
  sample?: boolean;
}

export type DocCategory =
  | "operation"
  | "xray"
  | "prescription"
  | "physio"
  | "surgeon"
  | "crps"
  | "clearance"
  | "other";

export interface MedicalDocument {
  id?: number;
  category: DocCategory;
  title: string;
  date: string;
  notes: string;
  fileName: string;
  mime: string;
  blob: Blob | null;
  createdAt: string;
}

export interface Question {
  id?: number;
  text: string;
  answered: boolean;
  answer: string;
  answeredBy: string;
  answeredDate: string;
  order: number;
}

export interface Appointment {
  id?: number;
  date: string;
  time: string;
  clinician: string;
  kind: string;
  location: string;
  notes: string;
}

export interface MediaItem {
  id?: number;
  date: string;
  kind: "photo" | "video";
  view: string; // e.g. "Fist – side view"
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
  weeklyMeasurement: ReminderSlot & { weekday: number };
  appointments: { enabled: boolean; hoursBefore: number };
  assessment: { enabled: boolean; everyDays: number; time: string };
}

export interface Alert {
  id: string;
  level: "info" | "caution" | "urgent";
  title: L;
  body: L;
  date: string;
}
