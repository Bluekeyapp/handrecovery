// What the next session holds: a base done every time, the current SDRC step, and a few exercises taking turns.
import { addDays, todayISO } from "./dates";
import { SDRC_STEPS, getExercise } from "./exercises";
import { exerciseSeconds } from "./pace";
import type { Routine, RoutineItem, SessionItemLog, SessionLog } from "./types";

const categoryOf = (i: { exerciseId: string }) => getExercise(i.exerciseId)?.category;
const reached = (i: SessionItemLog) => i.skipped || i.repsDone > 0 || (i.minutesDone ?? 0) > 0;

export function nextExercises(routine: Routine, sessions: SessionLog[], today = todayISO()): RoutineItem[] {
  // Left/right recognition, then imagined movement, then the mirror: each only helped after the one before it.
  const step = SDRC_STEPS[routine.sdrcStep - 1];
  const items = routine.items.filter((i) => i.enabled && getExercise(i.exerciseId) && (!SDRC_STEPS.includes(i.exerciseId) || i.exerciseId === step));

  const isBase = (i: RoutineItem) => !!i.core || i.exerciseId === step;
  // Strength takes turns too, but every other day.
  const strengthRecently = sessions.some((s) => s.date >= addDays(today, -1) && s.date < today && s.items.some((i) => categoryOf(i) === "strength" && i.repsDone > 0));
  const others = items.filter((i) => !isBase(i) && !(strengthRecently && categoryOf(i) === "strength"));
  const chosen = [...items.filter((i) => i.core && i.exerciseId !== step), ...items.filter((i) => i.exerciseId === step), ...(routine.extras < 0 ? others : takeTurns(others, sessions, routine.extras))];

  // What the last session did not get to comes first, so stopping early never brings the same first exercises back.
  const last = sessions.reduce<SessionLog | null>((a, s) => (!a || s.startedAt > a.startedAt ? s : a), null);
  const missed = new Set(last?.items.filter((i) => !reached(i)).map((i) => i.exerciseId));
  // Strength always comes after the hand has moved.
  const rank = (i: RoutineItem) => (categoryOf(i) === "strength" ? 2 : missed.has(i.exerciseId) ? 0 : 1);
  return chosen.map((item, n) => ({ item, n })).sort((a, b) => rank(a.item) - rank(b.item) || a.n - b.n).map((x) => x.item);
}

/** Plain character order. localeCompare would put "~" before the dates. */
const before = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Picks `n`, each time from the kind (mobility, SDRC, strength) and then the exercise not seen for the longest time. */
function takeTurns(items: RoutineItem[], sessions: SessionLog[], n: number): RoutineItem[] {
  const seen = new Map<string, string>();
  for (const s of sessions) for (const i of s.items) if (reached(i) && s.startedAt > (seen.get(i.exerciseId) ?? "")) seen.set(i.exerciseId, s.startedAt);
  const at = (i: RoutineItem) => seen.get(i.exerciseId) ?? "";
  const kind = (i: RoutineItem) => { const c = categoryOf(i); return c === "crps" || c === "strength" ? c : "mobility"; };
  const latest = new Map<string, string>();
  for (const i of items) if (at(i) > (latest.get(kind(i)) ?? "")) latest.set(kind(i), at(i));
  const left = [...items], out: RoutineItem[] = [];
  while (out.length < n && left.length) {
    const k = [...new Set(left.map(kind))].sort((a, b) => before(latest.get(a) ?? "", latest.get(b) ?? ""))[0];
    const pick = left.filter((i) => kind(i) === k).sort((a, b) => before(at(a), at(b)))[0];
    out.push(pick);
    left.splice(left.indexOf(pick), 1);
    latest.set(k, `~${out.length}`); // just used: after every real date
  }
  return out;
}

export function planMinutes(items: RoutineItem[]): number {
  return Math.round(items.reduce((n, i) => { const ex = getExercise(i.exerciseId)!; return n + exerciseSeconds(ex.illustration, { ...i, mode: ex.mode }); }, 0) / 60);
}
