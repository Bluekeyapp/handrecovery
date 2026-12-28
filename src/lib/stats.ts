import type { Measurement, Routine } from "./types";

export const mean = (xs: (number | null | undefined)[]): number | null => {
  const v = xs.filter((x): x is number => typeof x === "number" && !Number.isNaN(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export const round1 = (x: number | null): number | null => (x == null ? null : Math.round(x * 10) / 10);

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
  label: string;
}

export const METRICS: MetricDef[] = [
  { key: "tipToPalm", get: avgTipToPalm, unit: "cm", higherIsBetter: false, label: "Distance pulpe-paume (moy.)" },
  { key: "wristFlexion", get: (m) => m.wristFlexion, unit: "°", higherIsBetter: true, label: "Flexion du poignet" },
  { key: "wristExtension", get: (m) => m.wristExtension, unit: "°", higherIsBetter: true, label: "Extension du poignet" },
  { key: "radialDeviation", get: (m) => m.radialDeviation, unit: "°", higherIsBetter: true, label: "Inclinaison radiale" },
  { key: "ulnarDeviation", get: (m) => m.ulnarDeviation, unit: "°", higherIsBetter: true, label: "Inclinaison ulnaire" },
  { key: "pronation", get: (m) => m.pronation, unit: "°", higherIsBetter: true, label: "Pronation" },
  { key: "supination", get: (m) => m.supination, unit: "°", higherIsBetter: true, label: "Supination" },
  { key: "thumbReach", get: thumbReachCount, unit: "/4", higherIsBetter: true, label: "Doigts atteints par le pouce" },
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
