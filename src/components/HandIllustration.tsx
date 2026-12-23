"use client";
// Schematic, animated hand illustrations drawn in SVG from joint angles.
// Poses are interpolated between keyframes; motion respects prefers-reduced-motion.

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { IllustrationKind, L } from "@/lib/types";
import { usePrefs } from "@/lib/prefs";

type P = Record<string, number>;
interface Frame {
  p: P;
  label?: L;
}
const l = (en: string, fr: string): L => ({ en, fr });

// ---------------------------------------------------------------------------
// Geometry helpers
type Pt = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const rotPt = (p: Pt, a: number, c: Pt): Pt => {
  const s = Math.sin(rad(a));
  const co = Math.cos(rad(a));
  const x = p[0] - c[0];
  const y = p[1] - c[1];
  return [c[0] + x * co - y * s, c[1] + x * s + y * co];
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPt = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

type Shape =
  | { k: "tap"; a: Pt; b: Pt; ra: number; rb: number } // tapered limb: circle a to circle b
  | { k: "poly"; pts: Pt[]; r: number }; // polygon with rounded corners

/** Outline of the smallest shape containing circle a and circle b. */
function taperPath(a: Pt, b: Pt, ra: number, rb: number): string {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (d <= Math.abs(ra - rb) + 0.01) {
    const [c, r] = ra > rb ? [a, ra] : [b, rb];
    return `M ${c[0] - r} ${c[1]} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 z`;
  }
  const th = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const be = Math.acos((ra - rb) / d);
  const at = (c: Pt, r: number, ang: number) => `${(c[0] + r * Math.cos(ang)).toFixed(2)} ${(c[1] + r * Math.sin(ang)).toFixed(2)}`;
  const big = be > Math.PI / 2 ? 1 : 0;
  return `M ${at(a, ra, th + be)} L ${at(b, rb, th + be)} A ${rb} ${rb} 0 ${big} 0 ${at(b, rb, th - be)} L ${at(a, ra, th - be)} A ${ra} ${ra} 0 ${1 - big} 0 ${at(a, ra, th + be)} z`;
}

/** Draws shapes as one outlined silhouette (outline pass, then fill pass). */
function Silhouette({ shapes, fill = "var(--hand)", stroke = "var(--hand-edge)", sw = 1.5, opacity = 1 }: { shapes: Shape[]; fill?: string; stroke?: string; sw?: number; opacity?: number }) {
  const pass = (grow: number, color: string) =>
    shapes.map((s, i) =>
      s.k === "tap" ? (
        <path key={`${grow}-${i}`} d={taperPath(s.a, s.b, s.ra + grow, s.rb + grow)} fill={color} />
      ) : (
        <polygon key={`${grow}-${i}`} points={s.pts.map((q) => q.join(",")).join(" ")} fill={color} stroke={color} strokeWidth={(s.r + grow) * 2} strokeLinejoin="round" />
      ),
    );
  return (
    <g opacity={opacity}>
      {pass(sw, stroke)}
      {pass(0, fill)}
    </g>
  );
}

/** Lets the forearm fade out instead of ending in a hard cut. */
function FadeOut({ from, to, children }: { from: Pt; to: Pt; children: ReactNode }) {
  const id = useId();
  return (
    <g>
      <defs>
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]}>
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x={-200} y={-200} width={600} height={600}>
          <rect x={-200} y={-200} width={600} height={600} fill={`url(#${id}g)`} />
        </mask>
      </defs>
      <g mask={`url(#${id}m)`}>{children}</g>
    </g>
  );
}

type At = (lag: number) => P;
const LINE = { fill: "none", stroke: "var(--hand-edge)", strokeWidth: 1.3, strokeLinecap: "round" as const };

// Colour carries one meaning: crimson = the part that moves, pale = the part that stays still.
const MOVE = "var(--hand)";
const MOVE_FAR = "var(--hand-back)";
const STILL = "var(--hand-still)";
const STILL_FAR = "var(--hand-still-back)";

// ---------------------------------------------------------------------------
// Side view: the wearer's own LEFT hand with the thumb toward their face.
// Built with fingers pointing right and palm down; OwnView turns it upright (fingers up, palm to the right).
const KNUCKLE: Pt = [104, 52];
const WRIST: Pt = [38, 57];
const go = (from: Pt, ang: number, len: number): Pt => [from[0] + len * Math.cos(rad(ang)), from[1] + len * Math.sin(rad(ang))];

/** index, middle, ring, little. The view is tilted slightly from above and behind, so each finger shows beside the next. */
const FINGER_BASE: { base: Pt; scale: number }[] = [
  { base: KNUCKLE, scale: 1 },
  { base: [107, 46], scale: 1.06 },
  { base: [107.5, 39.5], scale: 0.99 },
  { base: [105, 33], scale: 0.82 },
];
/** Same hand tilted slightly toward the palm: used when one finger moves alone, so the others never hide it. */
const FINGER_BASE_OPEN: { base: Pt; scale: number }[] = [
  { base: KNUCKLE, scale: 1 },
  { base: [107, 59], scale: 1.06 },
  { base: [107, 66], scale: 0.99 },
  { base: [103.5, 72.5], scale: 0.82 },
];
function sideFinger(base: Pt, scale: number, mcp: number, pip: number, dip: number) {
  const p1 = go(base, mcp, 36 * scale);
  const p2 = go(p1, mcp + pip, 23 * scale);
  const p3 = go(p2, mcp + pip + dip, 15 * scale);
  const shapes: Shape[] = [
    { k: "tap", a: base, b: p1, ra: 8.2 * scale, rb: 6.9 * scale },
    { k: "tap", a: p1, b: p2, ra: 6.9 * scale, rb: 6 * scale },
    { k: "tap", a: p2, b: p3, ra: 6 * scale, rb: 5 * scale },
  ];
  // Fingernail, on the back of the fingertip.
  const end = mcp + pip + dip;
  const n0 = go(go(p3, end + 180, 3.5 * scale), end - 90, 3 * scale);
  const n1 = go(go(p3, end, 3 * scale), end - 90, 2.4 * scale);
  return { shapes, tip: p3, nail: `M ${n0[0]} ${n0[1]} L ${n1[0]} ${n1[1]}` };
}

const ZERO: P = { mcp: 0, pip: 0, dip: 0 };
const OPEN: P = { mcp: 4, pip: 6, dip: 4 };

// Thumb-to-finger touch: where the thumb tip goes, and the finger bend that brings that fingertip to it.
const THUMB_MEETS: Pt[] = [[110, 108], [110, 113], [106, 116], [99, 116]];
const TOUCH: P[] = THUMB_MEETS.map((m, i) => {
  const f = FINGER_BASE_OPEN[i];
  let best = { score: Infinity, pose: ZERO };
  for (let mcp = 20; mcp <= 90; mcp += 2)
    for (let pip = 20; pip <= 90; pip += 2) {
      const pose = { mcp, pip, dip: pip * 0.5 };
      const [x, y] = sideFinger(f.base, f.scale, pose.mcp, pose.pip, pose.dip).tip;
      const score = Math.hypot(x - m[0] - 9, y - m[1] - 3) + Math.abs(mcp - pip) * 0.02;
      if (score < best.score) best = { score, pose };
    }
  return best.pose;
});

/**
 * `fingers`: bend of index, middle, ring, little. `active`: which of them move (crimson).
 * `reach`: 0 = thumb resting, pointing at the viewer so it never hides the fingers; 1 = touching finger `meet`.
 */
function SideHand({ fingers, active, thumbActive, palmActive, reach = 0, meet = 0, thumbPath, forearm = true, far = false, open = false, children }: { open?: boolean; fingers: P[]; active: boolean[]; thumbActive?: boolean; palmActive?: boolean; reach?: number; meet?: number; thumbPath?: [Pt, Pt, Pt]; forearm?: boolean; far?: boolean; children?: ReactNode }) {
  const roots = open ? FINGER_BASE_OPEN : FINGER_BASE;
  const parts = fingers.map((f, i) => sideFinger(roots[i].base, roots[i].scale, f.mcp, f.pip, f.dip));
  const palmFill = palmActive ? MOVE : STILL;
  const palm: Shape[] = [
    ...(forearm ? [{ k: "tap" as const, a: [-30, 58] as Pt, b: WRIST, ra: 15.5, rb: 12 }] : []),
    { k: "poly", pts: [[40, 52], [70, 49], [103, 50], [102, 57], [84, 66], [58, 67], [40, 62]], r: 7.5 },
  ];
  const indexFill = active[0] ? MOVE : STILL;
  const goal = THUMB_MEETS[Math.max(0, Math.min(3, Math.round(meet)))];
  const t0: Pt = [58, 63];
  const t1 = thumbPath?.[0] ?? lerpPt([75, 65], [78, 80], reach);
  const mid = lerpPt([78, 80], goal, 0.56);
  const t2 = thumbPath?.[1] ?? lerpPt([86, 63], [mid[0] - 4, mid[1] + 4], reach);
  const t3 = thumbPath?.[2] ?? lerpPt([94, 60], goal, reach);
  const thumbFill = thumbActive ? MOVE : palmFill;
  const body = (
    <g>
      {[3, 2, 1].map((i) => {
        const hand: Shape = { k: "tap", a: [WRIST[0] + 4, WRIST[1] - 1 + (open ? 1.2 : -1.4) * i], b: roots[i].base, ra: 9, rb: 8.4 * roots[i].scale };
        const f = active[i] ? (active[0] ? MOVE_FAR : MOVE) : STILL_FAR;
        const h = palmActive ? MOVE_FAR : STILL_FAR;
        return (
          <g key={i}>
            {f === h ? <Silhouette shapes={[hand, ...parts[i].shapes]} fill={f} /> : <><Silhouette shapes={[hand]} fill={h} /><Silhouette shapes={parts[i].shapes} fill={f} /></>}
            <path d={parts[i].nail} {...LINE} stroke="var(--hand-lite)" strokeWidth={2} />
          </g>
        );
      })}
      {children}
      {indexFill === palmFill ? (
        <Silhouette shapes={[...palm, ...parts[0].shapes]} fill={palmFill} />
      ) : (
        <>
          <Silhouette shapes={palm} fill={palmFill} />
          <Silhouette shapes={parts[0].shapes} fill={indexFill} />
        </>
      )}
      <path d={parts[0].nail} {...LINE} stroke="var(--hand-lite)" strokeWidth={2.4} />
      {!far && (
        <>
          <Silhouette
            fill={thumbFill}
            shapes={[
              { k: "tap", a: t0, b: t1, ra: 9.5, rb: 7.6 },
              { k: "tap", a: t1, b: t2, ra: 7.6, rb: 6.8 },
              { k: "tap", a: t2, b: t3, ra: 6.8, rb: 5.6 },
            ]}
          />
          {/* Blend the thumb base into the palm */}
          {thumbFill === palmFill && <path d={taperPath([50, 58], lerpPt(t0, t1, 0.35), 8.5, 8.2)} fill={palmFill} />}
          {reach < 0.4 && <ellipse cx={t3[0] + 0.5} cy={t3[1] - 0.5} rx={3.6} ry={2.8} fill="var(--hand-lite)" opacity={1 - reach * 2.5} transform={`rotate(-14 ${t3[0]} ${t3[1]})`} />}
        </>
      )}
    </g>
  );
  return forearm ? <FadeOut from={[20, 0]} to={[36, 0]}>{body}</FadeOut> : body;
}
/** Turns the side view upright, as seen when the elbow rests on the table and the thumb points at the face. */
function OwnView({ children }: { children: ReactNode }) {
  return <g transform="translate(6 197) rotate(-90)">{children}</g>;
}
const ALL = [true, true, true, true];
const same = (p: P) => [p, p, p, p];

// ---------------------------------------------------------------------------
// View from above (thumb on the right = the wearer's own LEFT hand, palm down).
interface TopPose {
  spread?: number; // 0..1
  bend?: [number, number, number, number]; // little, ring, middle, index 0..1
  thumbT?: number; // 0..1 thumb tucked toward the index
  dev?: number; // deviation degrees (+ = toward thumb)
  drag?: number; // fingers trailing behind the palm while it moves, degrees
  side?: "dorsal" | "palm";
}
/** Which part is crimson: everything, nothing, the fingers, or the whole hand without the forearm. */
type Tone = "all" | "none" | "fingers" | "hand";
function topHand(pose: TopPose) {
  const W: Pt = [100, 124];
  const spread = pose.spread ?? 0.15;
  const bend = pose.bend ?? [0, 0, 0, 0];
  const bases: Pt[] = [
    [79, 83],
    [92, 77],
    [105.5, 75],
    [119, 78],
  ];
  const lens = [31, 43, 48, 42];
  const radii = [5.6, 6.3, 6.6, 6.4];
  const angs = [-16 * spread - 5, -6 * spread - 1.5, 2 * spread + 0.5, 10 * spread + 3].map((a) => a + (pose.drag ?? 0));
  // The end of the finger folds over at the middle joint, seen foreshortened from above.
  const pips: Pt[] = bases.map((b, i) => go(b, angs[i] - 90, lens[i] * 0.55 * Math.cos(rad(40 * bend[i]))));
  const tips: Pt[] = pips.map((b, i) => go(b, angs[i] - 90, lens[i] * 0.45 * Math.cos(rad(150 * bend[i]))));
  const k = ease(pose.thumbT ?? 0);
  const thumbTip = lerpPt([153, 80], [tips[3][0] + 4, tips[3][1] + 6], k);
  const thumbMid = lerpPt([138, 98], [131, 88], k);
  const dev = pose.dev ?? 0;
  const R = (q: Pt) => rotPt(q, dev, W);
  const palm: Shape = { k: "poly", pts: ([[88, 122], [112, 122], [120, 102], [119, 82], [105, 79], [92, 81], [80, 87], [81, 104]] as Pt[]).map(R), r: 7 };
  const fingers: Shape[] = [
    ...bases.map((b, i) => ({ k: "tap" as const, a: R(b), b: R(pips[i]), ra: radii[i] + 0.5, rb: radii[i] - 0.2 })),
    ...pips.map((b, i) => ({ k: "tap" as const, a: R(b), b: R(tips[i]), ra: radii[i] - 0.2, rb: radii[i] - 1 })),
  ];
  const thumb: Shape[] = [
    { k: "tap", a: R([112, 112]), b: R(thumbMid), ra: 11, rb: 7.4 },
    { k: "tap", a: R(thumbMid), b: R(thumbTip), ra: 7.4, rb: 5.6 },
  ];
  const forearm: Shape = { k: "tap", a: [100, 185], b: W, ra: 23, rb: 17.5 };
  const thumbDir = (Math.atan2(thumbTip[1] - thumbMid[1], thumbTip[0] - thumbMid[0]) * 180) / Math.PI + 90 + dev;
  return { palm, fingers, thumb, forearm, tips: tips.map(R), thumbTip: R(thumbTip), thumbDir, angs: angs.map((a) => a + dev), bend, R };
}
function Nail({ at, ang, s = 1, w = 1 }: { at: Pt; ang: number; s?: number; w?: number }) {
  return <rect x={-2.7 * s * w} y={-3.4 * s} width={5.4 * s * w} height={6.6 * s} rx={2.4 * s * w} transform={`translate(${at[0]} ${at[1]}) rotate(${ang})`} fill="var(--hand-lite)" opacity={0.9} />;
}
function HandTop({ pose, mirror, tone = "all", showForearm = true }: { pose: TopPose; mirror?: boolean; tone?: Tone; showForearm?: boolean }) {
  const h = topHand(pose);
  const side = pose.side ?? "dorsal";
  const pt = (q: Pt) => h.R(q).join(" ");
  const arm = showForearm ? [h.forearm] : [];
  const base = tone === "all" ? MOVE : STILL;
  const body = (
    <g>
      {tone === "fingers" ? (
        <>
          <Silhouette shapes={[...arm, h.palm, ...h.fingers, ...h.thumb]} fill={MOVE} />
          <Silhouette shapes={[...arm, h.palm]} fill={STILL} stroke={STILL} sw={0} />
          <path d={taperPath([100, 108], [112, 111], 9, 10)} fill={STILL} />
        </>
      ) : tone === "hand" ? (
        <>
          <Silhouette shapes={arm} fill={STILL} />
          <Silhouette shapes={[h.palm, ...h.fingers, ...h.thumb]} fill={MOVE} />
        </>
      ) : (
        <Silhouette shapes={[...arm, h.palm, ...h.fingers, ...h.thumb]} fill={base} />
      )}
      {side === "dorsal" ? (
        <>
          {h.tips.map((t, i) => (h.bend[i] < 0.3 ? <Nail key={i} at={t} ang={h.angs[i]} s={i === 0 ? 0.88 : 1} /> : null))}
          <Nail at={h.thumbTip} ang={h.thumbDir} s={1.05} />
        </>
      ) : (
        <g {...LINE} opacity={0.5}>
          <path d={`M ${pt([77, 97])} Q ${pt([98, 98])} ${pt([110, 85])}`} />
          <path d={`M ${pt([123, 92])} Q ${pt([106, 93])} ${pt([84, 108])}`} />
          <path d={`M ${pt([121, 91])} Q ${pt([103, 99])} ${pt([103, 121])}`} />
        </g>
      )}
    </g>
  );
  return <g transform={mirror ? "translate(200 0) scale(-1 1)" : undefined}>{showForearm ? <FadeOut from={[0, 158]} to={[0, 134]}>{body}</FadeOut> : body}</g>;
}

// ---------------------------------------------------------------------------
// Wrist side view: forearm resting on the table, thumb toward the viewer. angle + = hand moves down
function WristSide({ p, at, dumbbell, palmUp }: { p: P; at?: At; dumbbell?: boolean; palmUp?: boolean }) {
  const S = 0.64;
  const W: Pt = [84, 66];
  // Hand drawn around its own wrist, then placed, tilted and (palm up) turned over.
  const place = `translate(${W[0]} ${W[1]}) rotate(${p.angle}) scale(${S} ${palmUp ? -S : S}) translate(${-WRIST[0]} ${-WRIST[1]})`;
  const drag = at ? Math.max(-14, Math.min(14, (p.angle - at(0.08).angle) * 0.7)) : 0; // relaxed fingers trail behind the hand
  const curl = dumbbell ? { mcp: 62, pip: 88, dip: 42 } : { mcp: 6 - drag, pip: 10 - drag * 0.4, dip: 6 };
  return (
    <g>
      <rect x={0} y={79} width={74} height={6} rx={2} fill="var(--border)" />
      <FadeOut from={[2, 0]} to={[26, 0]}>
        <Silhouette fill={STILL} shapes={[{ k: "tap", a: [-20, 66], b: W, ra: 12, rb: 8.6 }]} />
      </FadeOut>
      <g transform={place}>
        <SideHand fingers={same(curl)} active={ALL} palmActive thumbActive forearm={false} far={palmUp}>
          {dumbbell && (
            <g>
              <circle cx={98} cy={76} r={29} fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={3} />
              <circle cx={98} cy={76} r={9} fill="var(--muted)" />
            </g>
          )}
        </SideHand>
      </g>
    </g>
  );
}

// ---------------------------------------------------------------------------
// Forearm rotation: the wearer looks down along their own LEFT forearm, elbow at the side, fingers pointing away.
// angle 0 = palm down (back of the hand visible, thumb right), 90 = thumb up, 180 = palm up (thumb left).
function TurnHand({ angle, fist }: { angle: number; fist?: boolean }) {
  const c = Math.cos(rad(angle));
  const n = Math.sin(rad(angle));
  type V = [number, number, number]; // sideways, along the arm, height above the back of the hand
  const X = (v: V): Pt => [100 + v[0] * c - v[2] * n, v[1]];
  const Z = (v: V) => v[0] * n + v[2] * c;
  const limb = (vs: V[], rs: number[]): Shape[] => vs.slice(1).map((v, i) => ({ k: "tap", a: X(vs[i]), b: X(v), ra: rs[i], rb: rs[i + 1] }));
  const bases: V[] = [[-20, 83, 0], [-7.5, 77, 0], [5.5, 75, 0], [18, 78, 0]];
  const lens = [31, 43, 48, 42];
  const rad0 = [6.1, 6.8, 7.1, 6.9];
  const rays = bases.map((b, i) => {
    const L = lens[i];
    const vs: V[] = fist
      ? [b, [b[0], b[1] - L * 0.3, -7], [b[0], b[1] - L * 0.12, -22], [b[0], b[1] + 9, -17]]
      : [b, [b[0] * 1.06, b[1] - L * 0.55, -2], [b[0] * 1.08, b[1] - L * 0.82, -5], [b[0] * 1.08, b[1] - L, -8]];
    const r = rad0[i];
    return { i, vs, shapes: limb(vs, [r, r - 0.6, r - 1.1, r - 1.6]), z: Z(vs[1]) };
  });
  const palm = bases.flatMap((b, i) => limb([[b[0] * 0.55, 121, -2], [b[0], b[1] + 1, 0]], [9.5, rad0[i] + 1.4]));
  const tv: V[] = fist ? [[10, 113, -5], [25, 97, -15], [16, 80, -26], [4, 76, -28]] : [[10, 113, -4], [31, 99, -9], [41, 86, -11], [46, 77, -12]];
  palm.push(...limb([[-10, 121, -2], [10, 121, -2]], [9.5, 9.5]));
  const thumb = limb(tv, [11, 7.8, 6.7, 5.6]);
  const thumbFront = Z(tv[2]) > 0;
  const wr = 17 * Math.abs(c) + 13 * Math.abs(n);
  const order = [...rays].sort((a, b) => a.z - b.z);
  const Bar = fist && (
    <g>
      <line x1={X([-54, 70, -16])[0]} y1={70} x2={X([54, 70, -16])[0]} y2={70} stroke="var(--muted)" strokeWidth={7} strokeLinecap="round" />
      {([-56, 56] as const).map((d) => (
        <ellipse key={d} cx={X([d, 70, -16])[0]} cy={70} rx={4 + 9 * Math.abs(n)} ry={14} fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={2.5} />
      ))}
    </g>
  );
  const tip = tv[3];
  return (
    <FadeOut from={[0, 158]} to={[0, 134]}>
      {Bar}
      {!thumbFront && <Silhouette shapes={thumb} />}
      <Silhouette shapes={[{ k: "tap", a: [100, 185], b: [100, 124], ra: wr + 5, rb: wr }]} fill={STILL} />
      <Silhouette shapes={palm} />
      {order.map((r) => (
        <Silhouette key={r.i} shapes={r.shapes} />
      ))}
      {/* Remove the outlines of the finger roots across the palm */}
      {palm.map((s, i) => (s.k === "tap" ? <path key={i} d={taperPath(s.a, s.b, s.ra, s.rb)} fill={MOVE} /> : null))}
      {c > 0.25 && !fist && rays.map((r) => <Nail key={r.i} at={X(r.vs[3])} ang={0} w={c} s={r.i === 0 ? 0.88 : 1} />)}
      {c < -0.4 && !fist && (
        <g {...LINE} opacity={0.5 * -c}>
          <path d={`M ${X([-22, 98, 0]).join(" ")} Q ${X([0, 99, 0]).join(" ")} ${X([11, 86, 0]).join(" ")}`} />
          <path d={`M ${X([21, 91, 0]).join(" ")} Q ${X([4, 99, 0]).join(" ")} ${X([3, 119, 0]).join(" ")}`} />
        </g>
      )}
      {thumbFront && (
        <>
          <Silhouette shapes={thumb} />
          <circle cx={X([8, 112, -3])[0]} cy={112} r={11} fill={MOVE} />
          {n > 0.4 && <Nail at={X(tip)} ang={0} w={n} s={1.05} />}
        </>
      )}
    </FadeOut>
  );
}

// ---------------------------------------------------------------------------
// Keyframes per illustration
const STRAIGHT = { mcp: 0, pip: 0, dip: 0 };
const HOOK = { mcp: 0, pip: 95, dip: 75 };
const FULL = { mcp: 80, pip: 100, dip: 65 };
const TABLE = { mcp: 85, pip: 0, dip: 0 };
const SFIST = { mcp: 80, pip: 95, dip: 0 };

const LBL = {
  straight: l("Straight hand", "Main tendue"),
  hook: l("Hook fist", "Poing en crochet"),
  full: l("Full fist (as far as comfortable)", "Poing complet (jusqu'où c'est confortable)"),
  table: l("Tabletop", "Table"),
  sfist: l("Straight fist", "Poing à plat"),
  neutral: l("Neutral", "Neutre"),
};

export const FRAMES: Partial<Record<IllustrationKind, Frame[]>> = {
  "tendon-glide": [
    { p: STRAIGHT, label: LBL.straight },
    { p: HOOK, label: LBL.hook },
    { p: FULL, label: LBL.full },
    { p: TABLE, label: LBL.table },
    { p: SFIST, label: LBL.sfist },
  ],
  "hook-fist": [{ p: STRAIGHT, label: LBL.straight }, { p: HOOK, label: LBL.hook }],
  tabletop: [{ p: STRAIGHT, label: LBL.straight }, { p: TABLE, label: LBL.table }],
  "straight-fist": [{ p: STRAIGHT, label: LBL.straight }, { p: SFIST, label: LBL.sfist }],
  "gentle-fist": [
    { p: STRAIGHT, label: l("Open", "Ouverte") },
    { p: { mcp: 55, pip: 70, dip: 45 }, label: l("Gentle curl — stop at a light stretch", "Enroulement doux — arrêtez à un léger étirement") },
  ],
  "finger-bend": [
    { p: { b0: 0, b1: 0, b2: 0, b3: 0 }, label: l("All straight", "Tous tendus") },
    { p: { b0: 0, b1: 0, b2: 0, b3: 1 }, label: l("Index", "Index") },
    { p: { b0: 0, b1: 0, b2: 1, b3: 0 }, label: l("Middle", "Majeur") },
    { p: { b0: 0, b1: 1, b2: 0, b3: 0 }, label: l("Ring", "Annulaire") },
    { p: { b0: 1, b1: 0, b2: 0, b3: 0 }, label: l("Little", "Auriculaire") },
  ],
  "thumb-opposition": [
    { p: { t: 0, tg: 3 }, label: l("Open", "Ouverte") },
    { p: { t: 1, tg: 3 }, label: l("Thumb → index", "Pouce → index") },
    { p: { t: 0, tg: 3 } },
    { p: { t: 1, tg: 2 }, label: l("Thumb → middle", "Pouce → majeur") },
    { p: { t: 0, tg: 2 } },
    { p: { t: 1, tg: 1 }, label: l("Thumb → ring", "Pouce → annulaire") },
    { p: { t: 0, tg: 1 } },
    { p: { t: 1, tg: 0 }, label: l("Thumb → little", "Pouce → auriculaire") },
    { p: { t: 0, tg: 0 } },
  ],
  "finger-spread": [{ p: { s: 0 }, label: l("Together", "Serrés") }, { p: { s: 1 }, label: l("Spread", "Écartés") }],
  "wrist-flexion": [{ p: { angle: 0 }, label: LBL.neutral }, { p: { angle: 50 }, label: l("Bend down", "Pliez vers le bas") }],
  "wrist-extension": [{ p: { angle: 0 }, label: LBL.neutral }, { p: { angle: -40 }, label: l("Lift up", "Relevez") }],
  "radial-deviation": [{ p: { dev: 0 }, label: LBL.neutral }, { p: { dev: 15 }, label: l("Toward thumb", "Vers le pouce") }],
  "ulnar-deviation": [{ p: { dev: 0 }, label: LBL.neutral }, { p: { dev: -22 }, label: l("Toward little finger", "Vers l'auriculaire") }],
  pronation: [{ p: { angle: 90 }, label: l("Thumb up", "Pouce vers le haut") }, { p: { angle: 10 }, label: l("Palm down", "Paume vers le bas") }],
  supination: [{ p: { angle: 90 }, label: l("Thumb up", "Pouce vers le haut") }, { p: { angle: 170 }, label: l("Palm up", "Paume vers le haut") }],
  "dumbbell-flexion": [{ p: { angle: 0 } }, { p: { angle: -30 } }],
  "dumbbell-extension": [{ p: { angle: 0 } }, { p: { angle: -30 } }],
  "dumbbell-deviation": [{ p: { dev: 0 } }, { p: { dev: 12 } }],
  "forearm-rotation-weight": [{ p: { angle: 90 } }, { p: { angle: 20 } }, { p: { angle: 90 } }, { p: { angle: 160 } }],
  "motor-imagery": [{ p: { b: 0 } }, { p: { b: 0.8 } }],
  desensitisation: [{ p: { x: 0 } }, { p: { x: 1 } }],
  texture: [{ p: { x: 0 } }, { p: { x: 1 } }],
  mirror: [{ p: { s: 0 } }, { p: { s: 1 } }],
  grip: [{ p: { g: 0 } }, { p: { g: 1 } }],
  putty: [{ p: { g: 0 } }, { p: { g: 1 } }],
  "finger-resistance": [{ p: { s: 0 } }, { p: { s: 1 } }],
  functional: [{ p: { x: 0 } }, { p: { x: 1 } }],
  "functional-grip": [{ p: { x: 0 } }, { p: { x: 1 } }],
  laterality: [{ p: { x: 0 } }, { p: { x: 1 } }],
};

function interpolate(a: P, b: P, t: number): P {
  const out: P = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === "tg") out[k] = t < 0.5 ? a[k] ?? b[k] : b[k] ?? a[k];
    else out[k] = lerp(a[k] ?? 0, b[k] ?? 0, t);
  }
  return out;
}

/** Upright drawings need a taller frame. */
const TALL = new Set<IllustrationKind>(["tendon-glide", "hook-fist", "tabletop", "straight-fist", "gentle-fist", "finger-bend", "thumb-opposition", "grip", "putty", "functional", "functional-grip"]);
export const frameOf = (kind: IllustrationKind) => (TALL.has(kind) ? "0 0 170 176" : "0 0 200 140");

export function Scene({ kind, p, at }: { kind: IllustrationKind; p: P; at?: At }) {
  switch (kind) {
    case "tendon-glide":
    case "hook-fist":
    case "tabletop":
    case "straight-fist":
    case "gentle-fist":
      return (
        <OwnView>
          <SideHand fingers={same(p)} active={ALL} />
        </OwnView>
      );
    case "finger-bend": {
      // Frames are little..index; the side view wants index..little.
      const bends = [p.b3, p.b2, p.b1, p.b0];
      return (
        <OwnView>
          <SideHand open fingers={bends.map((b) => ({ mcp: 4 + 62 * b, pip: 6 + 88 * b, dip: 4 + 48 * b }))} active={bends.map((b) => b > 0.02)} />
        </OwnView>
      );
    }
    case "thumb-opposition": {
      const i = Math.round(p.tg);
      const meet = 3 - i;
      return (
        <OwnView>
          <SideHand
            open
            fingers={[0, 1, 2, 3].map((n) => (n === meet ? { mcp: lerp(OPEN.mcp, TOUCH[n].mcp, p.t), pip: lerp(OPEN.pip, TOUCH[n].pip, p.t), dip: lerp(OPEN.dip, TOUCH[n].dip, p.t) } : OPEN))}
            active={[0, 1, 2, 3].map((n) => n === meet && p.t > 0.02)}
            thumbActive
            reach={p.t}
            meet={meet}
          />
        </OwnView>
      );
    }
    case "finger-spread":
      return <HandTop pose={{ spread: p.s * 1.6 }} tone="fingers" />;
    case "wrist-flexion":
    case "wrist-extension":
      return <WristSide p={p} at={at} />;
    case "dumbbell-flexion":
      return <WristSide p={p} at={at} dumbbell palmUp />;
    case "dumbbell-extension":
      return <WristSide p={p} at={at} dumbbell />;
    case "radial-deviation":
    case "ulnar-deviation":
      return <HandTop pose={{ dev: p.dev, spread: 0.1, drag: at ? (at(0.08).dev - p.dev) * 0.8 : 0 }} tone="hand" />;
    case "dumbbell-deviation":
      return (
        <g>
          <g transform={`rotate(${p.dev} 100 124)`} fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={2}>
            <rect x={58} y={64} width={84} height={7} rx={3} />
            <rect x={48} y={55} width={11} height={25} rx={4} />
            <rect x={141} y={55} width={11} height={25} rx={4} />
          </g>
          <HandTop pose={{ dev: p.dev, spread: 0.1, bend: [0.6, 0.6, 0.6, 0.6] }} tone="hand" />
        </g>
      );
    case "pronation":
    case "supination":
      return <TurnHand angle={p.angle} />;
    case "forearm-rotation-weight":
      return <TurnHand angle={p.angle} fist />;
    case "desensitisation":
    case "texture":
      // A soft cloth stroking the back of the hand.
      return (
        <g>
          <HandTop pose={{ spread: 0.2 }} tone="none" />
          <g transform={`translate(${lerp(0, -4, p.x)} ${lerp(14, -26, p.x)})`}>
            <path d="M 74 84 q 13 -9 26 0 t 26 0 l 0 22 q -13 9 -26 0 t -26 0 z" fill={MOVE} stroke="var(--hand-edge)" strokeWidth={1.5} strokeLinejoin="round" />
            {kind === "texture" &&
              [0, 1, 2, 3, 4].map((i) => <circle key={i} cx={81 + i * 9.5} cy={95 + (i % 2 ? 3 : -3)} r={2} fill="var(--hand-lite)" />)}
          </g>
        </g>
      );
    case "motor-imagery":
      return (
        <g>
          <g transform="translate(-42 0)">
            <HandTop pose={{ spread: 0.2 }} tone="none" />
          </g>
          <ellipse cx={150} cy={48} rx={44} ry={38} fill="var(--surface)" stroke="var(--border)" strokeWidth={2} />
          <circle cx={121} cy={92} r={5} fill="var(--surface)" stroke="var(--border)" strokeWidth={2} />
          <g transform="translate(103 4) scale(0.47)">
            <HandTop pose={{ bend: [p.b, p.b, p.b, p.b], spread: 0.3 }} />
          </g>
        </g>
      );
    case "laterality":
      return (
        <g>
          {[0, 1].map((i) => (
            <g key={i} transform={`translate(${i * 100} 0)`}>
              <rect x={8} y={12} width={84} height={116} rx={12} fill="var(--surface)" stroke="var(--border)" strokeWidth={1.5} />
              <g transform={`translate(50 74) rotate(${i ? 25 : -20}) scale(0.72) translate(-108 -78)`}>
                <HandTop pose={{ spread: 0.4, side: i ? "palm" : "dorsal" }} mirror={i === 1} showForearm={false} />
              </g>
            </g>
          ))}
        </g>
      );
    case "mirror":
      return (
        <g>
          <g transform="translate(-50 14) scale(0.82)" opacity={0.45}>
            <HandTop pose={{ spread: 0.3 }} tone="none" />
          </g>
          <rect x={97} y={10} width={6} height={122} rx={3} fill="var(--info-soft)" stroke="var(--info)" />
          <g transform="translate(86 14) scale(0.82)">
            <HandTop pose={{ spread: 0.3 + p.s * 0.8 }} mirror tone="fingers" />
          </g>
        </g>
      );
    case "functional":
    case "functional-grip":
    case "grip":
    case "putty": {
      // Looking down on the object as the fingers close around it.
      const g = p.g ?? p.x;
      const cup = kind === "functional" || kind === "functional-grip";
      const curl = { mcp: 30 + 18 * g, pip: 38 + 24 * g, dip: 22 + 14 * g };
      return (
        <OwnView>
          <SideHand fingers={same(curl)} active={ALL} thumbActive thumbPath={[[69, 83], [76, 99], lerpPt([86, 114], [91, 109], g)]}>
            {cup ? (
              <g fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={2.5}>
                {kind === "functional" && <path d="M 104 108 q 0 20 -14 20 q -12 0 -10 -20" fill="none" strokeWidth={5} />}
                <circle cx={98} cy={88} r={21} />
                <circle cx={98} cy={88} r={15.5} fill="none" strokeWidth={1.5} />
              </g>
            ) : (
              <ellipse cx={99} cy={86} rx={kind === "putty" ? 22 - 2 * g : 19 - 2 * g} ry={kind === "putty" ? 17 + 2 * g : 19 - g} fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={2.5} />
            )}
          </SideHand>
        </OwnView>
      );
    }
    case "finger-resistance":
      return (
        <g>
          <HandTop pose={{ spread: 0.3 + p.s * 1.1, thumbT: 0.3 }} tone="fingers" />
          <ellipse cx={104} cy={50} rx={24 + p.s * 10} ry={6} fill="none" stroke="var(--muted)" strokeWidth={3} />
        </g>
      );
    default:
      return <HandTop pose={{}} />;
  }
}

/** Frame that best represents the exercise when shown as a still thumbnail. */
function keyFrame(kind: IllustrationKind, n: number) {
  if (kind === "tendon-glide") return 2;
  if (kind === "thumb-opposition") return 1;
  if (kind === "finger-bend") return 2;
  return n > 1 ? 1 : 0;
}

export function HandIllustration({ kind, className, controls = false, size = "md", playing: playingProp, still = false }: { kind: IllustrationKind; className?: string; controls?: boolean; size?: "sm" | "md" | "lg"; playing?: boolean; still?: boolean }) {
  const { tl, t } = usePrefs();
  const frames = FRAMES[kind] ?? [{ p: {} }];
  const [idx, setIdx] = useState(still ? keyFrame(kind, frames.length) : 0);
  const [phase, setPhase] = useState(0); // 0..1 linear progress of the move to the next frame
  const phaseRef = useRef(0);
  const [playing, setPlaying] = useState(true);
  const effectivePlaying = !still && (playingProp ?? true) && playing;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!effectivePlaying || frames.length < 2) return;
    const HOLD = 1800; // long enough to look at each position
    const MOVE_MS = 1700;
    let raf = 0;
    // Resume in the middle of a move rather than jumping back to its start.
    let start = performance.now() - (phaseRef.current > 0 ? HOLD + phaseRef.current * MOVE_MS : 0);
    let i = idx;
    const show = (ph: number) => {
      phaseRef.current = ph;
      setPhase(ph);
    };
    const tick = (now: number) => {
      const wait = frames[i].label || frames.every((x) => !x.label) ? HOLD : 150; // in-between positions barely pause
      const el = now - start;
      if (el < wait) show(0);
      else if (el < wait + MOVE_MS) show((el - wait) / MOVE_MS);
      else {
        i = (i + 1) % frames.length;
        setIdx(i);
        show(0);
        start = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectivePlaying, kind, frames.length]);

  useEffect(() => {
    setIdx(still ? keyFrame(kind, frames.length) : 0);
    phaseRef.current = 0;
    setPhase(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const cur = idx % frames.length;
  const a = frames[cur];
  const b = frames[(cur + 1) % frames.length];
  // The lead part arrives at 68% of the move; whatever trails it has caught up by the end, so nothing jumps.
  const at: At = (lag) => interpolate(a.p, b.p, ease(Math.min(1, Math.max(0, (phase - lag) / 0.68))));
  const p = at(0);
  const label = phase > 0.35 ? b.label ?? a.label : a.label;
  // Named positions only: in-between frames are not steps of their own.
  const steps = frames.map((x, i) => ({ i, on: !!x.label })).filter((x) => x.on).map((x) => x.i);
  const shown = phase > 0.35 && b.label ? (cur + 1) % frames.length : cur;
  const active = steps.filter((i) => i <= shown).length - 1;
  const jump = (dir: 1 | -1) => {
    setPlaying(false);
    phaseRef.current = 0;
    setPhase(0);
    setIdx(steps.length ? steps[(Math.max(0, active) + dir + steps.length) % steps.length] : (cur + dir + frames.length) % frames.length);
  };
  const h = size === "sm" ? "h-24" : size === "lg" ? "h-64 sm:h-72" : "h-40";

  return (
    <figure className={className}>
      <div className={`relative w-full ${h}`}>
        <svg viewBox={frameOf(kind)} className="h-full w-full" role="img" aria-label={label ? tl(label) : kind}>
          <Scene kind={kind} p={p} at={still ? undefined : at} />
        </svg>
      </div>
      {(controls || label) && size !== "sm" && (
        <figcaption className="mt-1 flex items-center justify-center gap-2 text-sm text-muted">
          {controls && frames.length > 1 && (
            <button type="button" className="rounded-full p-1.5 hover:bg-surface-2" aria-label={t("Previous position", "Position précédente")} onClick={() => jump(-1)}>
              <ChevronLeft size={18} />
            </button>
          )}
          <span key={label?.en} className="hand-caption min-h-5 text-center font-semibold text-text">{label ? tl(label) : ""}</span>
          {controls && frames.length > 1 && (
            <>
              <button type="button" className="rounded-full p-1.5 hover:bg-surface-2" aria-label={t("Next position", "Position suivante")} onClick={() => jump(1)}>
                <ChevronRight size={18} />
              </button>
              <button type="button" className="rounded-full p-1.5 hover:bg-surface-2" aria-label={playing ? t("Pause animation", "Mettre l'animation en pause") : t("Play animation", "Lancer l'animation")} onClick={() => setPlaying((x) => !x)}>
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </button>
            </>
          )}
        </figcaption>
      )}
      {size !== "sm" && steps.length > 1 && (
        <div className="mt-2 flex justify-center gap-1.5" aria-hidden="true">
          {steps.map((i, n) => (
            <span key={i} className={`h-1.5 rounded-full transition-all duration-300 ${n === active ? "w-6 bg-accent" : "w-1.5 bg-border"}`} />
          ))}
        </div>
      )}
    </figure>
  );
}

/** Static hand used by the left/right recognition trainer. */
export function LateralityHand({ right, palm, rotation }: { right: boolean; palm: boolean; rotation: number }) {
  const { t } = usePrefs();
  return (
    <svg viewBox="0 0 200 170" className="h-full w-full" role="img" aria-label={t("hand", "main")}>
      <g transform={`rotate(${rotation} 100 90)`}>
        <g transform="translate(0 10)">
          <HandTop pose={{ spread: 0.5, side: palm ? "palm" : "dorsal" }} mirror={right !== palm} />
        </g>
      </g>
    </svg>
  );
}
