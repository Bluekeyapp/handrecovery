// Saved sessions: save, correct, delete, and the unfinished one that can be resumed.

import { getDB } from "./db";
import type { SessionLog } from "./types";

export async function saveSession(log: SessionLog, db = getDB()): Promise<void> {
  await db.sessions.add(log);
}

export async function updateSession(log: SessionLog, db = getDB()): Promise<void> {
  await db.sessions.put(log);
}

export async function deleteSession(log: SessionLog, db = getDB()): Promise<void> {
  await db.sessions.delete(log.id!);
}

/** The scheduled session a session most likely is: the closest one in time not done yet. -1 = an extra one. */
export function closestSlot(times: string[], done: number[], at: Date): number {
  const now = at.getHours() * 60 + at.getMinutes();
  let best = -1, gap = Infinity;
  times.forEach((time, i) => {
    const [h, m] = time.split(":").map(Number);
    const d = Math.abs((h || 0) * 60 + (m || 0) - now);
    if (!done.includes(i) && d < gap) [best, gap] = [i, d];
  });
  return best;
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
  slot: number | null;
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
