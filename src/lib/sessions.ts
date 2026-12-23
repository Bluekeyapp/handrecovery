// Saved sessions: save, correct, delete, and the unfinished one that can be resumed.
// The daily pain entry is partly filled from sessions, so every change keeps it in step.

import { getDB, upsertSymptom, type HandRecoveryDB } from "./db";
import type { SessionLog, SymptomLog } from "./types";

/** What a day's sessions put in the daily entry: pain before the first one, highest pain after any. */
function dailyPain(sessions: SessionLog[]): { painBefore: number | null; painAfter: number | null } {
  const order = [...sessions].sort((a, b) => a.endedAt.localeCompare(b.endedAt));
  const afters = order.flatMap((s) => (s.painAfter != null ? [s.painAfter] : []));
  return { painBefore: order.find((s) => s.painBefore != null)?.painBefore ?? null, painAfter: afters.length ? Math.max(...afters) : null };
}

const realOn = async (date: string, db: HandRecoveryDB) => (await db.sessions.where("date").equals(date).toArray()).filter((s) => !s.sample);

function isBlank(s: SymptomLog): boolean {
  return (
    [s.painBefore, s.painAfter, s.painMorning, s.swelling, s.fingerStiffness, s.wristStiffness, s.touchSensitivity, s.tolerance].every((v) => v == null) &&
    ![s.colourChange, s.temperatureChange, s.numbness, s.weakness, s.tendonSigns, s.infectionSigns].some(Boolean) &&
    !s.comments
  );
}

export async function saveSession(log: SessionLog, db = getDB()): Promise<void> {
  await db.transaction("rw", [db.sessions, db.symptoms], async () => {
    await db.sessions.add(log);
    const existing = await db.symptoms.where("date").equals(log.date).first();
    const patch: Partial<SymptomLog> = {};
    if (log.painBefore != null && (existing?.painBefore == null || existing.sample)) patch.painBefore = log.painBefore;
    // Several sessions share one daily entry: keep the highest pain so a bad session is not hidden by a later calm one.
    if (log.painAfter != null) patch.painAfter = existing?.painAfter != null && !existing.sample ? Math.max(existing.painAfter, log.painAfter) : log.painAfter;
    if (Object.keys(patch).length) await upsertSymptom(log.date, patch, db);
  });
}

/** Runs a change, then updates the daily pain values that came from sessions. Values typed by hand are left alone. */
async function changing(date: string, change: () => Promise<unknown>, db: HandRecoveryDB) {
  await db.transaction("rw", [db.sessions, db.symptoms], async () => {
    const before = dailyPain(await realOn(date, db));
    await change();
    const after = dailyPain(await realOn(date, db));
    const day = await db.symptoms.where("date").equals(date).first();
    if (day && day.sample) return;
    if (!day) {
      if (after.painBefore != null || after.painAfter != null) await upsertSymptom(date, after, db);
      return;
    }
    const patch: Partial<SymptomLog> = {};
    for (const k of ["painBefore", "painAfter"] as const) if (day[k] === before[k] && day[k] !== after[k]) patch[k] = after[k];
    if (!Object.keys(patch).length) return;
    if (isBlank({ ...day, ...patch })) await db.symptoms.delete(day.id!);
    else await upsertSymptom(date, patch, db);
  });
}

export async function updateSession(log: SessionLog, db = getDB()): Promise<void> {
  if (log.sample) await db.sessions.put(log);
  else await changing(log.date, () => db.sessions.put(log), db);
}

export async function deleteSession(log: SessionLog, db = getDB()): Promise<void> {
  if (log.sample) await db.sessions.delete(log.id!);
  else await changing(log.date, () => db.sessions.delete(log.id!), db);
}

// ---------------------------------------------------------------------------
// Unfinished session. localStorage, because it must be written instantly when the phone closes the app.
export const ACTIVE_KEY = "hr-active-session";

export interface ActiveSession<State> {
  version: 1;
  date: string;
  startedAt: string;
  /** last moment something was recorded */
  savedAt: string;
  /** time spent away before earlier resumes */
  awayMs: number;
  stage: "run" | "post";
  state: State;
  reducedLoad: boolean;
  painBefore: number | null;
  painAfter: number | null;
  slot: number | null;
  notes: string;
  stopReason: string;
  stoppedEarly: boolean;
}

export function readActive<State>(): ActiveSession<State> | null {
  try {
    const x = JSON.parse(localStorage.getItem(ACTIVE_KEY) || "null");
    const s = x?.state;
    const ok = x?.version === 1 && x.date && x.startedAt && x.savedAt && Array.isArray(s?.plan) && s.plan.length > 0 && Array.isArray(s.logs) && s.logs.length === s.plan.length && !!s.plan[s.idx];
    return ok ? x : null;
  } catch {
    return null;
  }
}
export function writeActive<State>(x: ActiveSession<State>) {
  try {
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(x));
  } catch {
    /* storage full or blocked: the session itself still works */
  }
}
export function clearActive() {
  try {
    localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* ignore */
  }
}
