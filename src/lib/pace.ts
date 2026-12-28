// The rhythm of one repetition. The session timer AND the 3D hand both read these steps, so they cannot disagree.
// Hospital hand-therapy leaflets ask for 3 to 5 seconds in EACH position; movements are slow and always return to the start.
import { FRAMES } from "./handPoses";
import type { IllustrationKind } from "./types";

export const MOVE_MS = 4000;
export const RELAX_MS = 2000;
/** Between two fingers of the same repetition */
export const BETWEEN_MS = 1000;
/** Time to put the hand in place before the first movement, and after a pause */
export const PREP_MS = 5000;
export const RESUME_MS = 3000;
/** "Slower" gives half as much time again to move and to relax. Holds stay as planned. */
export const SLOW = 1.5;

export type StepKind = "move" | "hold" | "return" | "relax";
export interface PaceStep {
  kind: StepKind;
  /** positions in FRAMES: the hand travels from one to the other during `ms` */
  from: number;
  to: number;
  ms: number;
}

/** Every step of one repetition, starting and ending in the first position. */
export function repSteps(kind: IllustrationKind, holdSec: number, slow = false): PaceStep[] {
  const k = slow ? SLOW : 1;
  const last = FRAMES[kind].length - 1;
  const out: PaceStep[] = [];
  const go = (type: StepKind, from: number, to: number, ms: number) => ms > 0 && out.push({ kind: type, from, to, ms });
  // Tendon gliding goes from one position straight to the next; everything else comes back to the start in between.
  const chain = kind === "tendon-glide";
  for (let i = 1; i <= last; i++) {
    go("move", chain ? i - 1 : 0, i, MOVE_MS * k);
    go("hold", i, i, holdSec * 1000);
    if (!chain || i === last) {
      go("return", i, 0, MOVE_MS * k);
      go("relax", 0, 0, (i === last ? RELAX_MS : BETWEEN_MS) * k);
    }
  }
  return out;
}

export const repMs = (kind: IllustrationKind, holdSec: number, slow = false) => repSteps(kind, holdSec, slow).reduce((n, s) => n + s.ms, 0);

/** Realistic length of one exercise, in seconds, including getting into position. */
export function exerciseSeconds(kind: IllustrationKind, d: { mode: "reps" | "timed"; sets: number; reps: number; holdSec: number; restSec: number; minutes?: number }, slow = false): number {
  if (d.mode === "timed") return (d.minutes ?? 2) * 60 + 15;
  return Math.round((d.sets * (PREP_MS + d.reps * repMs(kind, d.holdSec, slow))) / 1000 + Math.max(0, d.sets - 1) * d.restSec + 15);
}

/** Dose of a lighter session: half the repetitions, one set, shorter holds. */
export function lighterDose(reps: number, sets: number, holdSec: number): { reps: number; sets: number; holdSec: number } {
  return { reps: Math.max(1, Math.floor(reps / 2)), sets: Math.min(1, sets), holdSec: Math.ceil(holdSec / 2) };
}
