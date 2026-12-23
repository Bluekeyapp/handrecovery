// Every exercise as real joint angles. Frames with a label are the positions the person steps through.
import type { FingerPose, HandPose, Shot, ThumbPose, View } from "./hand3d";
import type { IllustrationKind, L } from "./types";

const l = (en: string, fr: string): L => ({ en, fr });
type Four<T> = [T, T, T, T];

export interface HandFrame {
  pose: HandPose;
  label?: L;
  /** progress of the object in the scene */
  x?: number;
}

/** Sideways angles (index → little) that bring the fingers together, relaxed, or apart. */
export const TOGETHER: Four<number> = [-4, 0, 5, 9];
const RELAXED: Four<number> = [-1, 0, 3, 5];
const APART: Four<number> = [9, 1, -6, -13];
const THUMB_OUT: ThumbPose = { opp: 0, ab: -8, mcp: 8, ip: 8 };
const THUMB_BESIDE: ThumbPose = { opp: -6, ab: -24, mcp: 6, ip: 4 };

const hand = (mcp: number, pip: number, dip: number, ab: Four<number> = TOGETHER, t: ThumbPose = THUMB_BESIDE, rest: Partial<HandPose> = {}): HandPose => ({
  // The outer fingers of a real hand curl slightly more than the index.
  f: [0, 1, 2, 3].map((i): FingerPose => { const k = Math.min(1, (mcp + pip) / 120); return { mcp: mcp + 2 * i * k, pip: pip + i * k, dip, ab: ab[i] }; }) as Four<FingerPose>,
  t,
  ...rest,
});
const STRAIGHT = hand(0, 2, 2);
const HOOK = hand(2, 95, 62);
const FULL = hand(82, 102, 62);
const TABLE = hand(84, 3, 2);
const FLAT_FIST = hand(82, 98, 4);
const EASY = hand(12, 18, 10, RELAXED, THUMB_OUT);
const FLAT = hand(4, 6, 4, RELAXED, THUMB_OUT);
const GRIP_THUMB: ThumbPose = { opp: 48, ab: 18, mcp: 28, ip: 38 };
const HOLD_BAR = hand(74, 88, 48, TOGETHER, GRIP_THUMB);

const oneBent = (n: number): HandPose => ({ ...EASY, f: STRAIGHT.f.map((q, i) => (i === n ? { mcp: 58, pip: 78, dip: 42, ab: RELAXED[i] } : { ...q, mcp: 4, pip: 8, dip: 5, ab: RELAXED[i] })) as Four<FingerPose> });
/** Fingertip-to-thumb positions, solved so that the two pads really touch. */
export const PINCH: Four<{ f: FingerPose; t: ThumbPose }> = [
  { f: { mcp: 70, pip: 30, dip: 8, ab: -8 }, t: { opp: 46, ab: 15, mcp: 0, ip: 0, twist: -17 } },
  { f: { mcp: 71, pip: 39, dip: 8, ab: -8 }, t: { opp: 57, ab: 22, mcp: 0, ip: 0, twist: -19 } },
  { f: { mcp: 66, pip: 40, dip: 8, ab: 4 }, t: { opp: 61, ab: 29, mcp: 0, ip: 0, twist: -35 } },
  { f: { mcp: 56, pip: 32, dip: 8, ab: 14 }, t: { opp: 71, ab: 29, mcp: 0, ip: 0, twist: -35 } },
];
const pinch = (n: number): HandPose => ({ f: EASY.f.map((q, i) => (i === n ? PINCH[n].f : { ...q, mcp: 8, pip: 14, dip: 8 })) as Four<FingerPose>, t: PINCH[n].t });

const LBL = {
  straight: l("Straight hand", "Main tendue"),
  hook: l("Hook fist", "Poing en crochet"),
  full: l("Full fist", "Poing complet"),
  table: l("Tabletop", "Table"),
  sfist: l("Straight fist", "Poing à plat"),
  neutral: l("Neutral", "Neutre"),
  open: l("Open", "Ouverte"),
};

export const FRAMES: Record<IllustrationKind, HandFrame[]> = {
  "tendon-glide": [
    { pose: STRAIGHT, label: LBL.straight },
    { pose: HOOK, label: LBL.hook },
    { pose: FULL, label: LBL.full },
    { pose: TABLE, label: LBL.table },
    { pose: FLAT_FIST, label: LBL.sfist },
  ],
  "hook-fist": [{ pose: STRAIGHT, label: LBL.straight }, { pose: HOOK, label: LBL.hook }],
  tabletop: [{ pose: STRAIGHT, label: LBL.straight }, { pose: TABLE, label: LBL.table }],
  "straight-fist": [{ pose: STRAIGHT, label: LBL.straight }, { pose: FLAT_FIST, label: LBL.sfist }],
  "gentle-fist": [
    { pose: EASY, label: LBL.open },
    { pose: hand(50, 66, 34, RELAXED, THUMB_OUT), label: l("Gentle curl — stop at a light stretch", "Enroulement doux — arrêtez à un léger étirement") },
  ],
  "finger-bend": [
    { pose: oneBent(-1), label: l("All straight", "Tous tendus") },
    { pose: oneBent(0), label: l("Index", "Index") },
    { pose: oneBent(1), label: l("Middle", "Majeur") },
    { pose: oneBent(2), label: l("Ring", "Annulaire") },
    { pose: oneBent(3), label: l("Little", "Auriculaire") },
  ],
  "thumb-opposition": [
    { pose: EASY, label: LBL.open },
    { pose: pinch(0), label: l("Thumb → index", "Pouce → index") },
    { pose: EASY },
    { pose: pinch(1), label: l("Thumb → middle", "Pouce → majeur") },
    { pose: EASY },
    { pose: pinch(2), label: l("Thumb → ring", "Pouce → annulaire") },
    { pose: EASY },
    { pose: pinch(3), label: l("Thumb → little", "Pouce → auriculaire") },
  ],
  "finger-spread": [{ pose: hand(3, 4, 3), label: l("Together", "Serrés") }, { pose: hand(2, 3, 2, APART, { opp: -6, ab: 0, mcp: 0, ip: 0 }), label: l("Spread", "Écartés") }],
  "wrist-flexion": [{ pose: { ...EASY, wrist: 0 }, label: LBL.neutral }, { pose: { ...EASY, wrist: 50 }, label: l("Bend down", "Pliez vers le bas") }],
  "wrist-extension": [{ pose: { ...EASY, wrist: 0 }, label: LBL.neutral }, { pose: { ...hand(18, 26, 14, RELAXED, THUMB_OUT), wrist: -40 }, label: l("Lift up", "Relevez") }],
  "radial-deviation": [{ pose: { ...FLAT, dev: 0 }, label: LBL.neutral }, { pose: { ...FLAT, dev: 15 }, label: l("Toward thumb", "Vers le pouce") }],
  "ulnar-deviation": [{ pose: { ...FLAT, dev: 0 }, label: LBL.neutral }, { pose: { ...FLAT, dev: -22 }, label: l("Toward little finger", "Vers l'auriculaire") }],
  pronation: [{ pose: { ...FLAT, roll: -90 }, label: l("Thumb up", "Pouce vers le haut") }, { pose: { ...FLAT, roll: -10 }, label: l("Palm down", "Paume vers le bas") }],
  supination: [{ pose: { ...FLAT, roll: -90 }, label: l("Thumb up", "Pouce vers le haut") }, { pose: { ...FLAT, roll: -170 }, label: l("Palm up", "Paume vers le haut") }],
  "dumbbell-flexion": [{ pose: { ...HOLD_BAR, wrist: 0 } }, { pose: { ...HOLD_BAR, wrist: 30 } }],
  "dumbbell-extension": [{ pose: { ...HOLD_BAR, wrist: 0 } }, { pose: { ...HOLD_BAR, wrist: -30 } }],
  "dumbbell-deviation": [{ pose: { ...HOLD_BAR, dev: 0 } }, { pose: { ...HOLD_BAR, dev: 12 } }],
  "forearm-rotation-weight": [-90, -20, -90, -160].map((roll) => ({ pose: { ...HOLD_BAR, roll } })),
  "motor-imagery": [{ pose: EASY }, { pose: hand(60, 75, 40, RELAXED, { opp: 20, ab: 5, mcp: 20, ip: 20 }) }],
  desensitisation: [{ pose: FLAT, x: 0 }, { pose: FLAT, x: 1 }],
  texture: [{ pose: FLAT, x: 0 }, { pose: FLAT, x: 1 }],
  mirror: [{ pose: hand(45, 60, 32, RELAXED, THUMB_OUT) }, { pose: hand(2, 3, 2, APART, THUMB_OUT) }],
  grip: [{ pose: hand(40, 42, 24, RELAXED, { opp: 36, ab: 20, mcp: 6, ip: 10 }), x: 0 }, { pose: hand(52, 60, 34, RELAXED, { opp: 42, ab: 13, mcp: 12, ip: 22 }), x: 1 }],
  putty: [{ pose: hand(42, 46, 26, RELAXED, { opp: 36, ab: 18, mcp: 8, ip: 12 }), x: 0 }, { pose: hand(62, 72, 40, RELAXED, { opp: 44, ab: 9, mcp: 18, ip: 28 }), x: 1 }],
  "finger-resistance": [{ pose: hand(14, 16, 10) }, { pose: hand(8, 10, 6, [5, 0, -2, -6]) }],
  functional: [{ pose: hand(20, 28, 14, RELAXED, { opp: 30, ab: 26, mcp: 4, ip: 6 }) }, { pose: hand(50, 58, 34, TOGETHER, { opp: 42, ab: 16, mcp: 16, ip: 24 }) }],
  "functional-grip": [{ pose: hand(20, 28, 14, RELAXED, { opp: 30, ab: 26, mcp: 4, ip: 6 }) }, { pose: hand(50, 58, 34, TOGETHER, { opp: 42, ab: 16, mcp: 16, ip: 24 }) }],
  laterality: [{ pose: EASY }, { pose: EASY }],
};

const UPRIGHT: View = { az: 118, el: 8, zoom: 1.1, at: [0, 0.8, -0.12] };
const ON_TABLE: View = { az: 68, el: 0, tilt: 90, zoom: 0.8, at: [0, 0.3, 0], fade: [-0.7, -1.25] };
const UPRIGHT_GLASS: View = { az: 205, el: 0, tilt: 90, zoom: 0.88, at: [0, 0.5, -0.1], fade: [-0.5, -1.05] };
const FROM_ABOVE: View = { az: 0, el: -8, zoom: 0.92, at: [0.05, 0.68, 0] };

const VIEWS: Partial<Record<IllustrationKind, Omit<Shot, "pose">>> = {
  "finger-bend": { view: { ...UPRIGHT, az: 140 } },
  "thumb-opposition": { view: { ...UPRIGHT, az: 150 } },
  "finger-spread": { view: FROM_ABOVE },
  "wrist-flexion": { view: ON_TABLE, table: "palm" },
  "wrist-extension": { view: ON_TABLE, table: "palm" },
  "radial-deviation": { view: FROM_ABOVE },
  "ulnar-deviation": { view: FROM_ABOVE },
  pronation: { view: { ...FROM_ABOVE, at: [0, 0.68, 0] } },
  supination: { view: { ...FROM_ABOVE, at: [0, 0.68, 0] } },
  "dumbbell-flexion": { view: { ...ON_TABLE, az: 112, tilt: -90 }, table: "back", prop: "dumbbell" },
  "dumbbell-extension": { view: ON_TABLE, table: "palm", prop: "dumbbell" },
  "dumbbell-deviation": { view: { ...FROM_ABOVE, zoom: 1, at: [0, 0.4, 0] }, prop: "dumbbell" },
  "forearm-rotation-weight": { view: { ...FROM_ABOVE, zoom: 1, at: [0, 0.4, 0] }, prop: "dumbbell" },
  "motor-imagery": { view: FROM_ABOVE },
  desensitisation: { view: { ...FROM_ABOVE, az: 14, zoom: 0.85, at: [0, 0.45, 0], fade: [-0.75, -1.1] }, prop: "cotton" },
  texture: { view: { ...FROM_ABOVE, az: 14, zoom: 0.85, at: [0, 0.45, 0], fade: [-0.75, -1.1] }, prop: "towel" },
  mirror: { view: { ...FROM_ABOVE, zoom: 0.8 } },
  grip: { view: { ...UPRIGHT, az: 98 }, prop: "ball" },
  putty: { view: { ...UPRIGHT, az: 98 }, prop: "putty" },
  "finger-resistance": { view: FROM_ABOVE, prop: "band" },
  functional: { view: UPRIGHT_GLASS, prop: "cup" },
  "functional-grip": { view: UPRIGHT_GLASS, prop: "cup" },
  laterality: { view: { ...FROM_ABOVE, zoom: 0.72 } },
};

/** Smoothest natural reach (minimum jerk): slow start, slow stop, never past the target. */
const reach = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * u * (10 - 15 * u + 6 * u * u); };
const mix = (a = 0, b = 0, t: number) => a + (b - a) * t;

/** Pose `t` (0..1) of the way between two frames: the wrist leads, fingers follow one after the other, knuckle before fingertip. */
export function between(a: HandFrame, b: HandFrame, t: number): { pose: HandPose; x: number } {
  const at = (lag: number) => reach((t - lag) / 0.76);
  const f = a.pose.f.map((p, i): FingerPose => {
    const q = b.pose.f[i], lag = i * 0.045;
    return { mcp: mix(p.mcp, q.mcp, at(lag)), pip: mix(p.pip, q.pip, at(lag + 0.04)), dip: mix(p.dip, q.dip, at(lag + 0.08)), ab: mix(p.ab, q.ab, at(lag)) };
  }) as Four<FingerPose>;
  const p = a.pose, q = b.pose, u = at(0.06), v = at(0.12), w = at(0);
  return {
    pose: {
      f,
      t: { opp: mix(p.t.opp, q.t.opp, u), ab: mix(p.t.ab, q.t.ab, u), mcp: mix(p.t.mcp, q.t.mcp, v), ip: mix(p.t.ip, q.t.ip, v), twist: mix(p.t.twist, q.t.twist, u) },
      wrist: mix(p.wrist, q.wrist, w), dev: mix(p.dev, q.dev, w), roll: mix(p.roll, q.roll, w),
    },
    x: mix(a.x, b.x, w),
  };
}

export const shotOf = (kind: IllustrationKind, s: { pose: HandPose; x: number }): Shot => ({ view: UPRIGHT, ...VIEWS[kind], ...s });
export const RESTING = EASY;
export const LATERALITY_POSE = FLAT;
