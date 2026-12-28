import type { Measurement, Routine, SessionLog, SymptomLog } from "./types";
import { addDays, listDays, parseISODate } from "./dates";

export const mean = (xs: (number | null | undefined)[]): number | null => {
  const v = xs.filter((x): x is number => typeof x === "number" && !Number.isNaN(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export const round1 = (x: number | null): number | null => (x == null ? null : Math.round(x * 10) / 10);

export function plannedSessions(routine: Routine, from: string, to: string): number {
  return listDays(from, to).filter((d) => routine.days.includes(parseISODate(d).getDay())).length * routine.sessionsPerDay;
}

export interface PeriodStats {
  from: string;
  to: string;
  sessionsDone: number;
  sessionsPlanned: number;
  consistency: number | null; // 0..1
  exercisesPerformed: number;
  avgPainBefore: number | null;
  avgPainAfter: number | null;
  avgPainMorning: number | null;
  avgPain: number | null;
  swellingDays: number;
  loggedDays: number;
  avgSwelling: number | null;
  avgFingerStiffness: number | null;
  avgWristStiffness: number | null;
}

export function periodStats(from: string, to: string, sessions: SessionLog[], symptoms: SymptomLog[], routine: Routine): PeriodStats {
  const s = sessions.filter((x) => x.date >= from && x.date <= to);
  const y = symptoms.filter((x) => x.date >= from && x.date <= to);
  // Days before the first record (before the app was in use) are not missed sessions.
  const first = [...sessions, ...symptoms].reduce<string | null>((a, x) => (a == null || x.date < a ? x.date : a), null);
  const planned = first == null || first > to ? 0 : plannedSessions(routine, first > from ? first : from, to);
  // A session in which every exercise was skipped is not a completed session.
  const done = s.filter((x) => x.items.some((i) => !i.skipped)).length;
  const allPain = y.flatMap((x) => [x.painBefore, x.painAfter, x.painMorning]);
  return {
    from,
    to,
    sessionsDone: done,
    sessionsPlanned: planned,
    consistency: planned > 0 ? Math.min(1, done / planned) : null,
    exercisesPerformed: s.reduce((n, x) => n + x.items.filter((i) => !i.skipped && (i.repsDone > 0 || (i.minutesDone ?? 0) > 0)).length, 0),
    avgPainBefore: round1(mean(y.map((x) => x.painBefore))),
    avgPainAfter: round1(mean(y.map((x) => x.painAfter))),
    avgPainMorning: round1(mean(y.map((x) => x.painMorning))),
    avgPain: round1(mean(allPain)),
    swellingDays: y.filter((x) => (x.swelling ?? 0) > 0).length,
    loggedDays: y.length,
    avgSwelling: round1(mean(y.map((x) => x.swelling))),
    avgFingerStiffness: round1(mean(y.map((x) => x.fingerStiffness))),
    avgWristStiffness: round1(mean(y.map((x) => x.wristStiffness))),
  };
}

export function lastNDays(today: string, n: number): { from: string; to: string } {
  return { from: addDays(today, -(n - 1)), to: today };
}

/** Average fingertip-to-palm distance (cm) across measured fingers. Lower = closer to a full fist. */
export function avgTipToPalm(m: Measurement): number | null {
  return round1(mean([m.tipToPalm.index, m.tipToPalm.middle, m.tipToPalm.ring, m.tipToPalm.little]));
}

/** Fingertips the thumb reaches, or null when that was not filled in: leaving it blank must not read as "reaches none". */
export function thumbReachCount(m: Measurement): number | null {
  const n = Object.values(m.thumbOpposition).filter(Boolean).length;
  return n > 0 || m.thumbChecked ? n : null;
}

/** Whether any finger value was filled in. */
export function fingersMeasured(m: Measurement): boolean {
  return m.fist != null || Object.values(m.tipToPalm).some((v) => v != null) || thumbReachCount(m) != null;
}

export interface MetricDef {
  key: string;
  get: (m: Measurement) => number | null;
  unit: string;
  /** true when a higher value means more movement */
  higherIsBetter: boolean;
  label: { en: string; fr: string };
}

export const METRICS: MetricDef[] = [
  { key: "tipToPalm", get: avgTipToPalm, unit: "cm", higherIsBetter: false, label: { en: "Fingertip-to-palm (avg)", fr: "Distance pulpe-paume (moy.)" } },
  { key: "wristFlexion", get: (m) => m.wristFlexion, unit: "°", higherIsBetter: true, label: { en: "Wrist flexion", fr: "Flexion du poignet" } },
  { key: "wristExtension", get: (m) => m.wristExtension, unit: "°", higherIsBetter: true, label: { en: "Wrist extension", fr: "Extension du poignet" } },
  { key: "radialDeviation", get: (m) => m.radialDeviation, unit: "°", higherIsBetter: true, label: { en: "Radial deviation", fr: "Inclinaison radiale" } },
  { key: "ulnarDeviation", get: (m) => m.ulnarDeviation, unit: "°", higherIsBetter: true, label: { en: "Ulnar deviation", fr: "Inclinaison ulnaire" } },
  { key: "pronation", get: (m) => m.pronation, unit: "°", higherIsBetter: true, label: { en: "Pronation", fr: "Pronation" } },
  { key: "supination", get: (m) => m.supination, unit: "°", higherIsBetter: true, label: { en: "Supination", fr: "Supination" } },
  { key: "thumbReach", get: thumbReachCount, unit: "/4", higherIsBetter: true, label: { en: "Fingertips reached by thumb", fr: "Doigts atteints par le pouce" } },
];

export interface MetricChange {
  metric: MetricDef;
  first: number | null;
  latest: number | null;
  delta: number | null;
  /** "better" | "worse" | "same" in terms of movement — purely descriptive */
  direction: "better" | "worse" | "same" | null;
  firstDate: string;
  latestDate: string;
  /** Measured more than once, but never twice the same way: no change can be claimed. */
  notComparable: boolean;
}

/**
 * Smallest change worth reporting. Deliberately cautious: a goniometer or ruler reading varies by
 * a few degrees between attempts, and an estimate or a photo by more.
 */
export function measurementTolerance(unit: string, method: Measurement["method"]): number {
  if (unit === "/4") return 0;
  const exact = method === "goniometer";
  return unit === "°" ? (exact ? 5 : 10) : exact ? 0.5 : 1;
}

/** Compares the latest value with the first one taken the same way, on the same hand. */
export function compareMeasurements(list: Measurement[]): MetricChange[] {
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
  return METRICS.map((metric) => {
    const all = sorted.filter((m) => metric.get(m) != null);
    const z = all[all.length - 1];
    // Touching a fingertip with the thumb is seen, not measured, so the method does not matter there.
    const withVal = all.filter((m) => m.hand === z.hand && (metric.unit === "/4" || m.method === z.method));
    const notComparable = all.length > 1 && withVal.length === 1;
    const f = withVal[0];
    const first = f ? metric.get(f) : null;
    const latest = z ? metric.get(z) : null;
    const delta = first != null && latest != null ? round1(latest - first) : null;
    let direction: MetricChange["direction"] = null;
    if (delta != null && withVal.length > 1) {
      const tol = measurementTolerance(metric.unit, z.method);
      if (Math.abs(delta) <= tol) direction = "same";
      else direction = (delta > 0) === metric.higherIsBetter ? "better" : "worse";
    }
    return { metric, first, latest, delta, direction, firstDate: f?.date ?? "", latestDate: z?.date ?? "", notComparable };
  });
}

/** Per-exercise count of sessions where discomfort was flagged. */
export function discomfortByExercise(sessions: SessionLog[]): { exerciseId: string; count: number; total: number }[] {
  const map = new Map<string, { count: number; total: number }>();
  for (const s of sessions) {
    for (const i of s.items) {
      if (i.skipped) continue;
      const cur = map.get(i.exerciseId) ?? { count: 0, total: 0 };
      cur.total++;
      if (i.discomfort) cur.count++;
      map.set(i.exerciseId, cur);
    }
  }
  return [...map.entries()]
    .map(([exerciseId, v]) => ({ exerciseId, ...v }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
}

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
