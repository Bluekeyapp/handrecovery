// The guided session as a pure state machine: one clock for the countdown, the counter and the 3D hand.
import { getExercise } from "./exercises";
import { PREP_MS, RESUME_MS, repSteps, type PaceStep } from "./pace";
import type { SessionItemLog } from "./types";

export interface PlanItem {
  exerciseId: string;
  sets: number;
  reps: number;
  holdSec: number;
  restSec: number;
  minutes: number;
  mode: "reps" | "timed";
}

/** prep = getting the hand in place; step = one step of the repetition (see pace.ts) */
export type Phase = "ready" | "prep" | "step" | "manual" | "rest" | "timed" | "exdone";
export interface S {
  plan: PlanItem[];
  idx: number;
  setNo: number;
  rep: number;
  phase: Phase;
  /** which step of the repetition */
  seg: number;
  remaining: number;
  /** full length of the current countdown */
  total: number;
  paused: boolean;
  guided: boolean;
  slow: boolean;
  logs: SessionItemLog[];
}
export type A =
  | { type: "init"; plan: PlanItem[]; slow: boolean }
  | { type: "restore"; s: S }
  | { type: "begin" }
  | { type: "tick"; dt: number }
  | { type: "rep" }
  | { type: "pause"; v: boolean }
  | { type: "guided"; v: boolean }
  | { type: "slow"; v: boolean }
  | { type: "skipRest" }
  | { type: "skip" }
  | { type: "discomfort"; v: boolean }
  | { type: "toggleDiscomfort"; i: number }
  | { type: "next" };

export const EMPTY: S = { plan: [], idx: 0, setNo: 1, rep: 0, phase: "ready", seg: 0, remaining: 0, total: 0, paused: false, guided: true, slow: false, logs: [] };

export function stepsOf(s: S): PaceStep[] {
  const it = s.plan[s.idx];
  return repSteps(getExercise(it.exerciseId)!.illustration, it.holdSec, s.slow);
}

/** Where the hand must be right now. null = nothing is being timed, it shows the movement by itself. */
export function driveOf(s: S): { from: number; to: number; ms: number; left: number; running: boolean } | null {
  if (s.phase === "exdone" || s.phase === "rest") return { from: 0, to: 0, ms: 0, left: 0, running: false };
  if (s.phase !== "prep" && s.phase !== "step") return null;
  const step = stepsOf(s)[s.seg];
  const to = s.phase === "prep" ? step.from : step.to;
  return { from: step.from, to, ms: s.total, left: s.remaining, running: !s.paused };
}

function vibrate(ms = 25) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}

const timed = (s: S, phase: Phase, ms: number): S => ({ ...s, phase, remaining: ms, total: ms });
const prepare = (s: S, ms = PREP_MS): S => timed(s, "prep", ms);
const toStep = (s: S, seg: number, late = 0): S => {
  const ms = stepsOf(s)[seg].ms;
  return { ...s, phase: "step", seg, total: ms, remaining: ms + late };
};

function completeRep(s: S, late = 0): S {
  const it = s.plan[s.idx];
  const logs = s.logs.map((l, i) => (i === s.idx ? { ...l, repsDone: l.repsDone + 1 } : l));
  const rep = s.rep + 1;
  if (rep >= it.reps) {
    const logs2 = logs.map((l, i) => (i === s.idx ? { ...l, setsDone: l.setsDone + 1 } : l));
    if (s.setNo < it.sets) {
      vibrate(60);
      const n: S = { ...s, logs: logs2, rep: 0, seg: 0, setNo: s.setNo + 1 };
      return it.restSec > 0 ? timed(n, "rest", it.restSec * 1000) : afterRest(n);
    }
    vibrate(120);
    return { ...s, logs: logs2, rep, phase: "exdone", seg: 0, remaining: 0 };
  }
  const n: S = { ...s, logs, rep };
  return s.guided ? toStep(n, 0, late) : { ...n, phase: "manual" };
}
const afterRest = (s: S): S => (s.guided ? prepare({ ...s, seg: 0 }) : { ...s, phase: "manual" });

export function reducer(s: S, a: A): S {
  const it = s.plan[s.idx];
  switch (a.type) {
    case "init":
      return { ...s, plan: a.plan, slow: a.slow, idx: 0, setNo: 1, rep: 0, seg: 0, phase: "ready", logs: a.plan.map((p) => ({ exerciseId: p.exerciseId, plannedSets: p.sets, plannedReps: p.reps, setsDone: 0, repsDone: 0, minutesDone: p.mode === "timed" ? 0 : undefined, skipped: false, discomfort: false })) };
    case "restore": {
      const r: S = { ...EMPTY, ...a.s, paused: true };
      // Sessions interrupted in an earlier version used other step names: replay the current repetition.
      if (["move", "hold", "return"].includes(a.s.phase as string)) return prepare({ ...r, seg: 0 }, RESUME_MS);
      if (!a.s.total) r.total = r.phase === "timed" ? it0(r).minutes * 60000 : r.phase === "rest" ? it0(r).restSec * 1000 : r.remaining;
      return r;
    }
    case "begin":
      if (it.mode === "timed") return { ...timed(s, "timed", it.minutes * 60000), paused: false };
      return { ...(s.guided ? prepare({ ...s, seg: 0 }) : { ...s, phase: "manual" as const }), paused: false };
    case "pause":
      if (!a.v && s.paused && s.phase === "step") {
        // The hand has relaxed during the pause: get back in place, then redo the interrupted movement.
        const seg = stepsOf(s)[s.seg].kind === "hold" ? s.seg - 1 : s.seg;
        return { ...prepare({ ...s, seg }, RESUME_MS), paused: false };
      }
      return { ...s, paused: a.v };
    case "guided":
      return { ...s, guided: a.v };
    case "slow":
      return { ...s, slow: a.v };
    case "rep":
      return completeRep(s);
    case "skipRest":
      return { ...afterRest(s), paused: false };
    case "tick": {
      if (s.paused || !["prep", "step", "rest", "timed"].includes(s.phase)) return s;
      const remaining = s.remaining - a.dt;
      if (s.phase === "timed") {
        const logs = s.logs.map((l, i) => (i === s.idx ? { ...l, minutesDone: Math.round(((s.total - Math.max(0, remaining)) / 60000) * 10) / 10 } : l));
        if (remaining <= 0) {
          vibrate(120);
          return { ...s, logs, phase: "exdone", remaining: 0 };
        }
        return { ...s, logs, remaining };
      }
      if (remaining > 0) return { ...s, remaining };
      // Carry the few milliseconds over so the rhythm never drifts (but never a whole absence).
      const late = Math.max(-150, remaining);
      if (s.phase === "rest") {
        vibrate(60);
        return afterRest(s);
      }
      vibrate();
      if (s.phase === "prep") return toStep(s, s.seg, late);
      return s.seg + 1 < stepsOf(s).length ? toStep(s, s.seg + 1, late) : completeRep({ ...s, seg: 0 }, late);
    }
    case "skip": {
      const logs = s.logs.map((l, i) => (i === s.idx ? { ...l, skipped: l.repsDone === 0 && !(l.minutesDone && l.minutesDone > 0) } : l));
      return { ...s, logs, phase: "exdone", paused: false };
    }
    case "discomfort":
      return { ...s, logs: s.logs.map((l, i) => (i === s.idx ? { ...l, discomfort: a.v } : l)) };
    case "toggleDiscomfort":
      return { ...s, logs: s.logs.map((l, i) => (i === a.i ? { ...l, discomfort: !l.discomfort } : l)) };
    case "next":
      return { ...s, idx: s.idx + 1, setNo: 1, rep: 0, seg: 0, phase: "ready", remaining: 0 };
  }
}
const it0 = (s: S) => s.plan[s.idx];
