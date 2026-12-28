import type { Routine } from "./types";

/** Next scheduled session from now, based on routine days and session times. */
export function nextSession(routine: Routine, now: Date, doneToday: number[]): { date: Date; slot: number } | null {
  if (!routine.days.length || !routine.sessionTimes.length) return null;
  for (let offset = 0; offset < 8; offset++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    if (!routine.days.includes(day.getDay())) continue;
    const times = routine.sessionTimes.slice(0, routine.sessionsPerDay);
    for (let slot = 0; slot < times.length; slot++) {
      const [h, m] = times[slot].split(":").map(Number);
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h || 0, m || 0);
      if (offset === 0 && doneToday.includes(slot)) continue;
      // allow a session whose time passed less than 2h ago and isn't done yet
      if (at.getTime() < now.getTime() - 2 * 3600 * 1000) continue;
      return { date: at, slot };
    }
  }
  return null;
}
