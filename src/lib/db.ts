// Local-first storage (IndexedDB via Dexie). The repository functions below are the only
// place that touches storage, so a sync/cloud adapter can be added later behind them.

import Dexie, { type Table } from "dexie";
import type {
  Equipment,
  LateralityResult,
  MediaItem,
  MedicalDocument,
  Profile,
  Reminders,
  Routine,
  SessionLog,
  Side,
  StrengthLog,
} from "./types";
import { CORE_IDS, DEFAULT_ROUTINE_IDS, getExercise } from "./exercises";
import { resizeSessionTimes } from "./reminders";
import { DEFAULT_PROFILE, DEFAULT_REMINDERS, DEFAULT_ROUTINE } from "./defaults";

export interface KVRow {
  key: string;
  value: unknown;
}

export interface Meta {
  initialisedAt: string;
  /** When the welcome screen was completed (its name dates from an older version). */
  disclaimerAcceptedAt: string;
  schema: number;
  /** Last backup file made, and whether it held photos and documents. */
  lastBackupAt: string;
  lastBackupHadFiles: boolean;
  backupSnoozedUntil: string;
}

export interface KVTypes {
  profile: Profile;
  routine: Routine;
  reminders: Reminders;
  meta: Meta;
}

export const KV_DEFAULTS: KVTypes = {
  profile: DEFAULT_PROFILE,
  routine: DEFAULT_ROUTINE,
  reminders: DEFAULT_REMINDERS,
  meta: { initialisedAt: "", disclaimerAcceptedAt: "", schema: 5, lastBackupAt: "", lastBackupHadFiles: false, backupSnoozedUntil: "" },
};

export class HandRecoveryDB extends Dexie {
  kv!: Table<KVRow, string>;
  /** No longer used: kept, like the questions and appointments, so that what was entered before is still in the backups. */
  symptoms!: Table<Record<string, unknown>, number>;
  /** Kept for the same reason. */
  measurements!: Table<Record<string, unknown>, number>;
  sessions!: Table<SessionLog, number>;
  strength!: Table<StrengthLog, number>;
  equipment!: Table<Equipment, number>;
  documents!: Table<MedicalDocument, number>;
  questions!: Table<Record<string, unknown>, number>;
  appointments!: Table<Record<string, unknown>, number>;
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

/** Brings data saved by an older version up to date, once. */
async function migrate(db: HandRecoveryDB): Promise<void> {
  const { schema = 1 } = ((await db.kv.get("meta"))?.value ?? {}) as Partial<Meta>;
  if (schema < 2) await updateHolds(db);
  if (schema < 3) await removeExamples(db);
  if (schema < 4) await fillRoutine(db);
  if (schema < 5) await addBase(db);
}

/** The first routine held 9 exercises, always the same. Adds all the others but strength; doses and order are kept. */
async function fillRoutine(db: HandRecoveryDB): Promise<void> {
  await db.transaction("rw", db.kv, async () => {
    const routine = await getKV("routine", db);
    const items = routine.items.map((i) => (DEFAULT_ROUTINE_IDS.includes(i.exerciseId) ? { ...i, enabled: true } : i));
    for (const d of DEFAULT_ROUTINE.items) if (!items.some((i) => i.exerciseId === d.exerciseId)) items.push(d);
    await setKV("routine", { ...routine, items }, db);
    await setKV("meta", { ...(await getKV("meta", db)), schema: 4 }, db);
  });
}

/** Sessions became a fixed base plus a few exercises in turn, shorter and at least three times a day. */
async function addBase(db: HandRecoveryDB): Promise<void> {
  await db.transaction("rw", db.kv, async () => {
    const { perSession, ...old } = (await getKV("routine", db)) as Routine & { perSession?: number };
    const n = Math.max(3, old.sessionsPerDay);
    const items = old.items.map((i) => ({ ...i, core: i.core ?? CORE_IDS.includes(i.exerciseId) }));
    await setKV("routine", { ...old, items, extras: perSession === 0 ? -1 : perSession === 12 ? 4 : 1, sessionsPerDay: n, sessionTimes: resizeSessionTimes(old.sessionTimes, n) }, db);
    await setKV("meta", { ...(await getKV("meta", db)), schema: 5 }, db);
  });
}

/** Older versions could load made-up example entries, all marked `sample`. They no longer exist in the app. */
async function removeExamples(db: HandRecoveryDB): Promise<void> {
  await db.transaction("rw", [db.symptoms, db.measurements, db.sessions, db.strength, db.kv], async () => {
    for (const t of [db.symptoms, db.measurements, db.sessions, db.strength] as Table[]) await t.filter((r) => r.sample === true).delete();
    await setKV("meta", { ...(await getKV("meta", db)), schema: 3 }, db);
  });
}

/** Holds went from 3 to 5 seconds (thumb: 2 to 3). Only doses nobody has changed are updated. */
async function updateHolds(db: HandRecoveryDB): Promise<void> {
  const meta = await getKV("meta", db);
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

/** First-run initialisation. Idempotent. */
export async function ensureInitialised(db = getDB()): Promise<void> {
  if (await db.kv.get("meta")) return migrate(db);
  const now = new Date().toISOString();
  await db.kv.bulkPut([
    { key: "profile", value: DEFAULT_PROFILE },
    { key: "routine", value: { ...DEFAULT_ROUTINE, updatedAt: now } },
    { key: "reminders", value: DEFAULT_REMINDERS },
    { key: "meta", value: { ...KV_DEFAULTS.meta, initialisedAt: now } },
  ]);
}

/** Permanently delete every record and preference. */
export async function deleteAllData(db = getDB()): Promise<void> {
  await db.delete();
  _db = null;
  try {
    localStorage.removeItem("hr-prefs");
    localStorage.removeItem("hr-reminders-fired");
    localStorage.removeItem("hr-push");
    localStorage.removeItem("hr-active-session");
  } catch {
    /* ignore */
  }
}

/** Leaves the welcome screen. */
export async function startProfile(hand: Side, db = getDB()): Promise<void> {
  await db.transaction("rw", db.kv, async () => {
    await setKV("profile", { ...(await getKV("profile", db)), hand }, db);
    await setKV("meta", { ...(await getKV("meta", db)), disclaimerAcceptedAt: new Date().toISOString() }, db);
  });
}
