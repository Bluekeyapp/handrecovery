// Which exercises the next session holds. Sessions take turns through the whole routine.
import { CATEGORY_ORDER, getExercise } from "./exercises";
import { exerciseSeconds } from "./pace";
import type { Routine, RoutineItem, SessionLog } from "./types";

const usable = (r: Routine) => r.items.filter((i) => i.enabled && getExercise(i.exerciseId));

/**
 * The exercises not seen for the longest time come first, mixing the categories. They are also done in that order,
 * so stopping a session early never brings the same first exercises back. "All" keeps the order of the routine.
 */
export function nextExercises(routine: Routine, sessions: SessionLog[]): RoutineItem[] {
  const items = usable(routine);
  return routine.perSession ? byTurn(items, sessions).slice(0, routine.perSession) : items;
}

function byTurn(items: RoutineItem[], sessions: SessionLog[]): RoutineItem[] {
  const seen = new Map<string, string>();
  for (const s of sessions) {
    for (const i of s.items) {
      // Skipped on purpose counts as seen; not reached because the session was stopped does not.
      if (!i.skipped && !i.repsDone && !i.minutesDone) continue;
      if (s.startedAt > (seen.get(i.exerciseId) ?? "")) seen.set(i.exerciseId, s.startedAt);
    }
  }
  // Within one turn, spread each category evenly over the list.
  const groups = new Map<string, RoutineItem[]>();
  for (const i of items) {
    const key = `${seen.get(i.exerciseId) ?? ""}|${getExercise(i.exerciseId)!.category}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  return [...groups]
    .flatMap(([key, list]) => list.map((item, n) => ({ item, at: key.split("|")[0], place: (n + 0.5) / list.length, cat: CATEGORY_ORDER.indexOf(getExercise(item.exerciseId)!.category) })))
    .sort((a, b) => a.at.localeCompare(b.at) || a.place - b.place || a.cat - b.cat)
    .map((x) => x.item);
}

export function planMinutes(items: RoutineItem[]): number {
  return Math.round(items.reduce((n, i) => { const ex = getExercise(i.exerciseId)!; return n + exerciseSeconds(ex.illustration, { ...i, mode: ex.mode }); }, 0) / 60);
}
