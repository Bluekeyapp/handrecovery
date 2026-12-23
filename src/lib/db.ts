// Local-first storage (IndexedDB via Dexie). The repository functions below are the only
// place that touches storage, so a sync/cloud adapter can be added later behind them.

import Dexie, { type Table } from "dexie";
import type {
  Appointment,
  Clearance,
  Equipment,
  LateralityResult,
  MediaItem,
  MedicalDocument,
  Measurement,
  PhaseState,
  Profile,
  Question,
  Reminders,
  Routine,
  SessionLog,
  Side,
  StrengthLog,
  SymptomLog,
} from "./types";
import { todayISO } from "./dates";
import { getExercise } from "./exercises";
import { DEFAULT_CLEARANCE, DEFAULT_PHASE, DEFAULT_PROFILE, DEFAULT_REMINDERS, DEFAULT_ROUTINE, defaultQuestions } from "./defaults";

export interface KVRow {
  key: string;
  value: unknown;
}

export interface Meta {
  initialisedAt: string;
  sampleLoaded: boolean;
  disclaimerAcceptedAt: string;
  schema: number;
  /** Set once the person has said the profile is theirs. Older versions filled it in for everyone. */
  profileConfirmed: boolean;
  /** Last backup file made, and whether it held photos and documents. */
  lastBackupAt: string;
  lastBackupHadFiles: boolean;
  backupSnoozedUntil: string;
}

export interface KVTypes {
  profile: Profile;
  clearance: Clearance;
  routine: Routine;
  phase: PhaseState;
  reminders: Reminders;
  meta: Meta;
}

export const KV_DEFAULTS: KVTypes = {
  profile: DEFAULT_PROFILE,
  clearance: DEFAULT_CLEARANCE,
  routine: DEFAULT_ROUTINE,
  phase: DEFAULT_PHASE,
  reminders: DEFAULT_REMINDERS,
  meta: { initialisedAt: "", sampleLoaded: false, disclaimerAcceptedAt: "", schema: 1, profileConfirmed: false, lastBackupAt: "", lastBackupHadFiles: false, backupSnoozedUntil: "" },
};

export class HandRecoveryDB extends Dexie {
  kv!: Table<KVRow, string>;
  symptoms!: Table<SymptomLog, number>;
  measurements!: Table<Measurement, number>;
  sessions!: Table<SessionLog, number>;
  strength!: Table<StrengthLog, number>;
  equipment!: Table<Equipment, number>;
  documents!: Table<MedicalDocument, number>;
  questions!: Table<Question, number>;
  appointments!: Table<Appointment, number>;
  media!: Table<MediaItem, number>;
  laterality!: Table<LateralityResult, number>;

  constructor(name = "handrecovery") {
    super(name);
    this.version(1).stores({
      kv: "key",
      symptoms: "++id, &date, sample",
      measurements: "++id, date, sample",
      sessions: "++id, date, sample",
      strength: "++id, date, exerciseId, sample",
      equipment: "++id, kind",
      documents: "++id, category, date",
      questions: "++id, order",
      appointments: "++id, date",
      media: "++id, date",
      laterality: "++id, date",
    });
  }
}

export const DATA_TABLES = [
  "symptoms",
  "measurements",
  "sessions",
  "strength",
  "equipment",
  "documents",
  "questions",
  "appointments",
  "media",
  "laterality",
] as const;
export type DataTable = (typeof DATA_TABLES)[number];

let _db: HandRecoveryDB | null = null;
export function getDB(): HandRecoveryDB {
  if (!_db) _db = new HandRecoveryDB();
  return _db;
}
/** For tests: use a separate database instance. */
export function setDB(db: HandRecoveryDB) {
  _db = db;
}

export async function getKV<K extends keyof KVTypes>(key: K, db = getDB()): Promise<KVTypes[K]> {
  const row = await db.kv.get(key);
  if (!row) return structuredClone(KV_DEFAULTS[key]);
  // merge so that new fields added to defaults appear in old records
  const def = KV_DEFAULTS[key] as object;
  return { ...structuredClone(def), ...(row.value as object) } as KVTypes[K];
}

export async function setKV<K extends keyof KVTypes>(key: K, value: KVTypes[K], db = getDB()): Promise<void> {
  await db.kv.put({ key, value });
}

/** Holds went from 3 to 5 seconds (thumb: 2 to 3). Only doses nobody has changed are updated, once. */
async function updateHolds(db: HandRecoveryDB): Promise<void> {
  const meta = await getKV("meta", db);
  if (meta.schema >= 2) return;
  await db.transaction("rw", db.kv, async () => {
    const row = await db.kv.get("routine");
    if (row) {
      const routine = row.value as Routine;
      const items = routine.items.map((i) => {
        const ref = getExercise(i.exerciseId)?.reference;
        const old = i.exerciseId === "thumb-opposition" ? 2 : 3;
        return ref && i.doseSource === "reference" && i.holdSec === old && ref.holdSec > old ? { ...i, holdSec: ref.holdSec } : i;
      });
      await db.kv.put({ key: "routine", value: { ...routine, items } });
    }
    await db.kv.put({ key: "meta", value: { ...meta, schema: 2 } });
  });
}

/** First-run initialisation: an empty profile with nothing authorised. Idempotent. */
export async function ensureInitialised(lang: "en" | "fr", db = getDB()): Promise<void> {
  const meta = await db.kv.get("meta");
  if (meta) return updateHolds(db);
  await db.transaction("rw", [db.kv, db.questions], async () => {
    const now = new Date().toISOString();
    await db.kv.bulkPut([
      { key: "profile", value: DEFAULT_PROFILE },
      { key: "clearance", value: { ...DEFAULT_CLEARANCE, updatedAt: now } },
      { key: "routine", value: { ...DEFAULT_ROUTINE, updatedAt: now } },
      { key: "phase", value: { ...DEFAULT_PHASE, history: DEFAULT_PHASE.history.map((h) => ({ ...h, date: todayISO() })) } },
      { key: "reminders", value: DEFAULT_REMINDERS },
      { key: "meta", value: { ...KV_DEFAULTS.meta, initialisedAt: now } },
    ]);
    if ((await db.questions.count()) === 0) await db.questions.bulkAdd(defaultQuestions(lang));
  });
}

/** Upsert the symptom log for a date (one log per day), merging fields. */
export async function upsertSymptom(date: string, patch: Partial<SymptomLog>, db = getDB()): Promise<number> {
  const existing = await db.symptoms.where("date").equals(date).first();
  // A real entry on a sample day starts from blank: made-up sample values must not become real ones.
  const base: SymptomLog = (existing?.sample && !patch.sample ? undefined : existing) ?? {
    date,
    painBefore: null,
    painAfter: null,
    painMorning: null,
    swelling: null,
    fingerStiffness: null,
    wristStiffness: null,
    touchSensitivity: null,
    colourChange: false,
    temperatureChange: false,
    numbness: false,
    weakness: false,
    tendonSigns: false,
    infectionSigns: false,
    tolerance: null,
    comments: "",
  };
  const next: SymptomLog = { ...base, ...patch, date, updatedAt: new Date().toISOString() };
  if (existing?.id != null) {
    await db.symptoms.put({ ...next, id: existing.id });
    return existing.id;
  }
  return db.symptoms.add(next);
}

export async function clearSampleData(db = getDB()): Promise<void> {
  await db.transaction("rw", [db.symptoms, db.measurements, db.sessions, db.strength, db.kv], async () => {
    for (const t of [db.symptoms, db.measurements, db.sessions, db.strength] as Table<{ sample?: boolean }, number>[]) {
      const all = await t.toArray();
      const ids = all.filter((r) => r.sample).map((r) => (r as { id?: number }).id!) as number[];
      await t.bulkDelete(ids);
    }
    const meta = await getKV("meta", db);
    await setKV("meta", { ...meta, sampleLoaded: false }, db);
  });
}

/** Permanently delete every record and preference. */
export async function deleteAllData(db = getDB()): Promise<void> {
  await db.delete();
  _db = null;
  try {
    localStorage.removeItem("hr-prefs");
    localStorage.removeItem("hr-reminders-fired");
    localStorage.removeItem("hr-active-session");
  } catch {
    /* ignore */
  }
}

export interface SetupAnswers {
  hand: Side;
  /** What the person says their own clinician told them. Never assumed. */
  movementAuthorised: boolean;
  movementAuthorisedBy: string;
}

/**
 * Starts a fresh profile from the welcome questions. Replaces the profile and clearance only;
 * unanswered starter questions follow the chosen language.
 */
export async function startProfile(a: SetupAnswers, lang: "en" | "fr", db = getDB()): Promise<void> {
  await db.transaction("rw", [db.kv, db.questions, db.equipment], async () => {
    const now = new Date().toISOString();
    const meta = await getKV("meta", db);
    // First start only: a version opened earlier may have listed someone else's dumbbells.
    if (!meta.disclaimerAcceptedAt) await db.equipment.clear();
    await setKV("profile", { ...DEFAULT_PROFILE, hand: a.hand }, db);
    await setKV("clearance", { ...DEFAULT_CLEARANCE, movementAuthorised: a.movementAuthorised, stretchingAuthorised: a.movementAuthorised, movementAuthorisedBy: a.movementAuthorised ? a.movementAuthorisedBy.trim() : "", updatedAt: now }, db);
    const qs = await db.questions.toArray();
    if (qs.every((q) => !q.answered && !q.answer) && (!meta.disclaimerAcceptedAt || !qs.length)) {
      await db.questions.clear();
      await db.questions.bulkAdd(defaultQuestions(lang));
    }
    await setKV("meta", { ...meta, profileConfirmed: true, disclaimerAcceptedAt: meta.disclaimerAcceptedAt || now }, db);
  });
}
