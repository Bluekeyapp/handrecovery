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

/** Small bilingual caption inside a drawing. */
function Tx({ en, fr }: { en: string; fr: string }) {
  const { t } = usePrefs();
  return <>{t(en, fr)}</>;
}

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

const BACK_FILL = "var(--hand-back)";
/** Samples the pose a little earlier in the movement: used for finger stagger, follow-through and trails. */
type At = (lag: number) => P;

/** Fading streak that shows the path a fingertip has just travelled. */
function Trail({ at, point }: { at: At; point: (p: P) => Pt }) {
  const pts = Array.from({ length: 13 }, (_, i) => point(at(i * 0.025)));
  if (Math.hypot(pts[0][0] - pts[12][0], pts[0][1] - pts[12][1]) < 1) return null;
  return (
    <g stroke="var(--accent)">
      {pts.slice(1).map((q, i) => (
        <line key={i} x1={pts[i][0]} y1={pts[i][1]} x2={q[0]} y2={q[1]} strokeWidth={7 * (1 - i / 13)} opacity={0.42 * (1 - i / 12)} />
      ))}
    </g>
  );
}
/** Ring that spreads once when a target is reached. */
function Ripple({ c, hold }: { c: Pt; hold: number }) {
  const t = Math.min(1, hold / 0.65);
  if (t <= 0 || t >= 1) return null;
  const e = 1 - Math.pow(1 - t, 3);
  return <circle cx={c[0]} cy={c[1]} r={6 + 15 * e} fill="none" stroke="var(--accent)" strokeWidth={3 * (1 - t)} opacity={1 - t} />;
}

const LINE = { fill: "none", stroke: "var(--hand-edge)", strokeWidth: 1.3, strokeLinecap: "round" as const };

// ---------------------------------------------------------------------------
// Side view: LEFT hand seen from the thumb side, back of the hand up, fingers pointing right.
const KNUCKLE: Pt = [104, 52];
const WRIST: Pt = [38, 57];
const go = (from: Pt, ang: number, len: number): Pt => [from[0] + len * Math.cos(rad(ang)), from[1] + len * Math.sin(rad(ang))];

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
  return { shapes, tip: p3, joints: [base, p1, p2] as Pt[], nail: `M ${n0[0]} ${n0[1]} L ${n1[0]} ${n1[1]}` };
}

/** `far`: seen from the little-finger side, so the thumb is hidden behind the hand. */
function SideHand({ mcp, pip, dip, late, joints = true, forearm = true, far = false, children }: { mcp: number; pip: number; dip: number; late?: P[]; joints?: boolean; forearm?: boolean; far?: boolean; children?: ReactNode }) {
  const index = sideFinger(KNUCKLE, 1, mcp, pip, dip);
  // Middle, ring and little follow the index one after another.
  const own: P = { mcp, pip, dip };
  const [m, g, q] = [late?.[0] ?? own, late?.[1] ?? own, late?.[2] ?? own];
  const back = [
    sideFinger([98, 58], 0.8, q.mcp + 6, q.pip + 3, q.dip),
    sideFinger([101, 55], 0.98, g.mcp + 4, g.pip + 2, g.dip),
    sideFinger([104, 51], 1.08, m.mcp + 1, m.pip, m.dip),
  ];
  const lift = Math.min(1, Math.max(0, mcp / 80)); // the thumb moves out of the way as the knuckles bend
  const t0: Pt = [58, 63];
  const t1 = lerpPt([78, 76], [80, 68], lift);
  const t2 = lerpPt([95, 84], [98, 65], lift);
  const t3 = lerpPt([108, 88], [111, 61], lift);
  const palm: Shape[] = [
    ...(forearm ? [{ k: "tap" as const, a: [-30, 58] as Pt, b: WRIST, ra: 15.5, rb: 12 }] : []),
    { k: "poly", pts: [[40, 52], [70, 49], [103, 50], [102, 57], [84, 66], [58, 67], [40, 62]], r: 7.5 },
  ];
  const body = (
    <g>
      {back.map((f, i) => (
        <Silhouette key={i} shapes={f.shapes} fill={BACK_FILL} sw={1.3} />
      ))}
      {children}
      <Silhouette shapes={[...palm, ...index.shapes]} />
      <path d={index.nail} {...LINE} stroke="var(--hand-lite)" strokeWidth={2.4} />
      {!far && (
        <>
          <Silhouette
            shapes={[
              { k: "tap", a: t0, b: t1, ra: 9.5, rb: 7.6 },
              { k: "tap", a: t1, b: t2, ra: 7.6, rb: 6.6 },
              { k: "tap", a: t2, b: t3, ra: 6.6, rb: 5.2 },
            ]}
          />
          {/* Blend the thumb base into the palm */}
          <path d={taperPath([50, 58], lerpPt(t0, t1, 0.35), 8.5, 8.2)} fill="var(--hand)" />
        </>
      )}
      {joints && index.joints.map((j, i) => (i === 0 && lift > 0.5 && !far ? null : <circle key={i} cx={j[0]} cy={j[1]} r={2} fill="var(--hand-lite)" opacity={0.9} />))}
    </g>
  );
  return forearm ? <FadeOut from={[0, 0]} to={[26, 0]}>{body}</FadeOut> : body;
}

function FingerSide({ p, at, children }: { p: P; at?: At; children?: ReactNode }) {
  const bent = Math.max(p.mcp, p.pip, p.dip) > 4;
  return (
    <g transform="translate(0 6)">
      {bent && !children && <Silhouette shapes={sideFinger(KNUCKLE, 1, 0, 0, 0).shapes} fill="var(--hand-ghost)" stroke="var(--hand-ghost)" sw={0} />}
      {at && <Trail at={at} point={(x) => go(sideFinger(KNUCKLE, 1, x.mcp, x.pip, x.dip).tip, x.mcp + x.pip + x.dip, 4)} />}
      <SideHand mcp={p.mcp} pip={p.pip} dip={p.dip} late={at && [at(0.04), at(0.08), at(0.12)]}>
        {children}
      </SideHand>
      <text x={34} y={94} textAnchor="middle" fontSize={8} fill="var(--muted)">
        ▲ <Tx en="palm" fr="paume" />
      </text>
    </g>
  );
}

// ---------------------------------------------------------------------------
// Top view hand (thumb on the right = LEFT hand seen from the back).
interface TopPose {
  spread?: number; // 0..1
  bend?: [number, number, number, number]; // little, ring, middle, index 0..1
  thumbT?: number; // 0..1 toward target
  thumbTarget?: number; // 0..3 (little..index)
  dev?: number; // deviation degrees (+ = toward thumb)
  drag?: number; // fingers trailing behind the palm while it moves, degrees
  side?: "dorsal" | "palm";
}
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
  const thumbTipRest: Pt = [153, 80];
  const tgt = Math.round(pose.thumbTarget ?? 3);
  const target = tips[Math.max(0, Math.min(3, tgt))];
  const k = ease(pose.thumbT ?? 0);
  const thumbTip = lerpPt(thumbTipRest, [target[0] + 4, target[1] + 6], k);
  const thumbMid = lerpPt([138, 98], [131, 88], k);
  const dev = pose.dev ?? 0;
  const R = (q: Pt) => rotPt(q, dev, W);
  const palm: Shape = { k: "poly", pts: ([[88, 122], [112, 122], [120, 102], [119, 82], [105, 79], [92, 81], [80, 87], [81, 104]] as Pt[]).map(R), r: 7 };
  const lower: Shape[] = bases.map((b, i) => ({ k: "tap" as const, a: R(b), b: R(pips[i]), ra: radii[i] + 0.5, rb: radii[i] - 0.2 }));
  const upper: Shape[] = pips.map((b, i) => ({ k: "tap" as const, a: R(b), b: R(tips[i]), ra: radii[i] - 0.2, rb: radii[i] - 1 }));
  const fingers = [...lower, ...upper];
  const thumb: Shape[] = [
    { k: "tap", a: R([112, 112]), b: R(thumbMid), ra: 11, rb: 7.4 },
    { k: "tap", a: R(thumbMid), b: R(thumbTip), ra: 7.4, rb: 5.6 },
  ];
  const forearm: Shape = { k: "tap", a: [100, 185], b: W, ra: 23, rb: 17.5 };
  const thumbDir = (Math.atan2(thumbTip[1] - thumbMid[1], thumbTip[0] - thumbMid[0]) * 180) / Math.PI + 90 + dev;
  return { palm, fingers, upper, thumb, forearm, tips: tips.map(R), thumbTip: R(thumbTip), thumbDir, angs: angs.map((a) => a + dev), bend, R, k };
}
function Nail({ at, ang, s = 1 }: { at: Pt; ang: number; s?: number }) {
  return <rect x={-2.7 * s} y={-3.4 * s} width={5.4 * s} height={6.6 * s} rx={2.4 * s} transform={`translate(${at[0]} ${at[1]}) rotate(${ang})`} fill="var(--hand-lite)" opacity={0.9} />;
}
function HandTop({ pose, mirror, fill, showForearm = true }: { pose: TopPose; mirror?: boolean; fill?: string; showForearm?: boolean }) {
  const h = topHand(pose);
  const side = pose.side ?? "dorsal";
  const pt = (q: Pt) => h.R(q).join(" ");
  const base = [...(showForearm ? [h.forearm] : []), h.palm, ...h.fingers];
  const crossing = h.k > 0.05; // the thumb passes in front of the palm: give it its own outline
  const body = (
    <g>
      <Silhouette shapes={crossing ? base : [...base, ...h.thumb]} fill={fill} />
      {side === "dorsal" ? (
        <>
          {h.tips.map((t, i) => (h.bend[i] < 0.3 ? <Nail key={i} at={t} ang={h.angs[i]} s={i === 0 ? 0.88 : 1} /> : null))}
          {([[79, 85], [92, 80], [105.5, 78], [118.5, 81]] as Pt[]).map((q, i) => (
            <path key={i} d={`M ${pt([q[0] - 3, q[1]])} Q ${pt([q[0], q[1] - 2.2])} ${pt([q[0] + 3, q[1]])}`} {...LINE} opacity={0.45} />
          ))}
        </>
      ) : (
        <g {...LINE} opacity={0.5}>
          <path d={`M ${pt([77, 97])} Q ${pt([98, 98])} ${pt([110, 85])}`} />
          <path d={`M ${pt([123, 92])} Q ${pt([106, 93])} ${pt([84, 108])}`} />
          <path d={`M ${pt([121, 91])} Q ${pt([103, 99])} ${pt([103, 121])}`} />
        </g>
      )}
      {side === "palm" && h.upper.map((u, i) => (h.bend[i] > 0.1 ? <Silhouette key={i} shapes={[u]} fill={fill} opacity={Math.min(1, (h.bend[i] - 0.1) * 5)} /> : null))}
      {crossing && (
        <>
          <Silhouette shapes={h.thumb} fill={fill} />
          <circle cx={h.R([110, 112])[0]} cy={h.R([110, 112])[1]} r={11.5} fill={fill ?? "var(--hand)"} />
        </>
      )}
      {side === "dorsal" && <Nail at={h.thumbTip} ang={h.thumbDir} s={1.05} />}
    </g>
  );
  return <g transform={mirror ? "translate(200 0) scale(-1 1)" : undefined}>{showForearm ? <FadeOut from={[0, 158]} to={[0, 134]}>{body}</FadeOut> : body}</g>;
}

// ---------------------------------------------------------------------------
// Wrist side view: angle (+ = hand moves down)
function WristSide({ p, at, dumbbell, palmUp }: { p: P; at?: At; dumbbell?: boolean; palmUp?: boolean }) {
  const S = 0.62;
  const W: Pt = [88, 66];
  // Hand drawn around its own wrist, then placed, tilted and (palm up) turned over.
  const place = (a: number) => `translate(${W[0]} ${W[1]}) rotate(${a}) scale(${S} ${palmUp ? -S : S}) translate(${-WRIST[0]} ${-WRIST[1]})`;
  const drag = at ? Math.max(-14, Math.min(14, (p.angle - at(0.08).angle) * 0.7)) : 0; // relaxed fingers trail behind the hand
  const curl = dumbbell ? { mcp: 62, pip: 88, dip: 42 } : { mcp: 6 - drag, pip: 10 - drag * 0.4, dip: 6 };
  return (
    <g>
      <rect x={0} y={79} width={80} height={7} rx={2} fill="var(--surface-2)" stroke="var(--border)" />
      {Math.abs(p.angle) > 3 && !dumbbell && (
        <g transform={place(0)} opacity={0.2}>
          <SideHand mcp={6} pip={10} dip={6} joints={false} forearm={false} />
        </g>
      )}
      {at && !dumbbell && <Trail at={at} point={(x) => go(W, x.angle + 3, 92)} />}
      <g transform={place(p.angle)}>
        <SideHand {...curl} joints={false} forearm={false} far={palmUp}>
          {dumbbell && (
            <g>
              <circle cx={98} cy={76} r={29} fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={3} />
              <circle cx={98} cy={76} r={9} fill="var(--muted)" />
            </g>
          )}
        </SideHand>
      </g>
      <FadeOut from={[2, 0]} to={[26, 0]}>
        <Silhouette shapes={[{ k: "tap", a: [-20, 66], b: W, ra: 12, rb: 8.4 }]} />
      </FadeOut>
      {/* Join forearm and hand without a line across the wrist */}
      <path d={taperPath([W[0] - 6, W[1]], go(W, p.angle, 9), 8.2, 7.4)} fill="var(--hand)" />
      <circle cx={W[0]} cy={W[1]} r={2.6} fill="var(--hand-lite)" />
      <text x={40} y={99} textAnchor="middle" fontSize={8} fill="var(--muted)">
        <Tx en="palm" fr="paume" /> {palmUp ? "▲" : "▼"}
      </text>
    </g>
  );
}

// ---------------------------------------------------------------------------
// Forearm rotation: LEFT hand seen from the front, fingertips toward the viewer.
// angle 90 = thumb up, 0 = palm down, 180 = palm up.
function ForearmRotation({ p, at, weight }: { p: P; at?: At; weight?: boolean }) {
  const xs = [72, 91, 110, 128];
  const rs = [10, 10.6, 10.2, 8.8];
  return (
    <g>
      {at && <Trail at={at} point={(x) => rotPt([44, 87], x.angle, [100, 72])} />}
      <g transform={`rotate(${p.angle} 100 72)`}>
        {weight && (
          <g fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={2}>
            <rect x={44} y={85} width={112} height={7} rx={3} />
            <rect x={34} y={76} width={12} height={25} rx={4} />
            <rect x={154} y={76} width={12} height={25} rx={4} />
          </g>
        )}
        {/* back of the hand and thumb, further from the viewer */}
        <Silhouette fill={BACK_FILL} shapes={[{ k: "poly", pts: [[68, 64], [100, 61], [130, 65], [129, 73], [70, 74]], r: 7 }, { k: "tap", a: [68, 74], b: [52, 82], ra: 9, rb: 7.5 }]} />
        <Silhouette shapes={[{ k: "tap", a: [52, 82], b: [47, 86], ra: 8, rb: 7.4 }]} />
        <path d="M 40.5 82 Q 42 77.5 47 76.8" {...LINE} stroke="var(--hand-lite)" strokeWidth={2.4} />
        {xs.map((x, i) => (
          <g key={x}>
            <Silhouette shapes={[{ k: "tap", a: [x, 71 + i * 0.5], b: [x, 73 + i * 0.5], ra: rs[i] - 1, rb: rs[i] - 1 }]} />
            <path d={`M ${x - 5} ${66 + i * 0.5} Q ${x} ${62.5 + i * 0.5} ${x + 5} ${66 + i * 0.5}`} {...LINE} stroke="var(--hand-lite)" strokeWidth={2.4} />
          </g>
        ))}
        <line x1={66} y1={weight ? 97 : 89} x2={132} y2={weight ? 97 : 89} stroke="var(--chart-3)" strokeWidth={3} strokeLinecap="round" />
      </g>
      <path d="M 58 20 A 54 54 0 0 1 142 20" fill="none" stroke="var(--muted)" strokeWidth={1.5} markerEnd="url(#arrow)" markerStart="url(#arrowStart)" opacity={0.6} />
      <g fontSize={8} fill="var(--muted)">
        <rect x={10} y={128} width={10} height={3} rx={1.5} fill="var(--chart-3)" />
        <text x={24} y={132}><Tx en="palm side" fr="côté paume" /></text>
      </g>
    </g>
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
    { p: { b0: 0, b1: 0, b2: 0, b3: 0.85 }, label: l("Index", "Index") },
    { p: { b0: 0, b1: 0, b2: 0.85, b3: 0 }, label: l("Middle", "Majeur") },
    { p: { b0: 0, b1: 0.85, b2: 0, b3: 0 }, label: l("Ring", "Annulaire") },
    { p: { b0: 0.85, b1: 0, b2: 0, b3: 0 }, label: l("Little", "Auriculaire") },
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

export function Scene({ kind, p, at, hold = 0 }: { kind: IllustrationKind; p: P; at?: At; hold?: number }) {
  switch (kind) {
    case "tendon-glide":
    case "hook-fist":
    case "tabletop":
    case "straight-fist":
    case "gentle-fist":
      return <FingerSide p={p} at={at} />;
    case "finger-bend":
      return <HandTop pose={{ bend: [p.b0, p.b1, p.b2, p.b3], side: "palm", spread: 0.2 }} mirror />;
    case "thumb-opposition": {
      const pose = (x: P): TopPose => ({ thumbT: x.t, thumbTarget: x.tg, side: "palm", spread: 0.3, bend: [0, 1, 2, 3].map((i) => (i === Math.round(x.tg) ? 0.36 * x.t : 0)) as [number, number, number, number] });
      const tip = (x: P): Pt => {
        const q = topHand(pose(x)).thumbTip;
        return [200 - q[0], q[1]];
      };
      return (
        <g>
          {at && <Trail at={at} point={tip} />}
          <HandTop pose={pose(p)} mirror />
          {p.t > 0.98 && <Ripple c={tip(p)} hold={hold} />}
        </g>
      );
    }
    case "finger-spread":
      return (
        <g>
          <rect x={30} y={130} width={140} height={6} rx={2} fill="var(--surface-2)" stroke="var(--border)" />
          <HandTop pose={{ spread: p.s * 1.6 }} />
        </g>
      );
    case "wrist-flexion":
    case "wrist-extension":
      return <WristSide p={p} at={at} />;
    case "dumbbell-flexion":
      return <WristSide p={p} at={at} dumbbell palmUp />;
    case "dumbbell-extension":
      return <WristSide p={p} at={at} dumbbell />;
    case "radial-deviation":
    case "ulnar-deviation":
      return (
        <g>
          {at && <Trail at={at} point={(x) => topHand({ dev: x.dev, spread: 0.1 }).tips[2]} />}
          <HandTop pose={{ dev: p.dev, spread: 0.1, drag: at ? (at(0.08).dev - p.dev) * 0.8 : 0 }} />
          <text x={170} y={60} fontSize={8} fill="var(--muted)" textAnchor="middle"><Tx en="thumb" fr="pouce" /></text>
        </g>
      );
    case "dumbbell-deviation":
      return (
        <g>
          <g transform={`rotate(${p.dev} 100 124)`} fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={2}>
            <rect x={58} y={64} width={84} height={7} rx={3} />
            <rect x={48} y={55} width={11} height={25} rx={4} />
            <rect x={141} y={55} width={11} height={25} rx={4} />
          </g>
          <HandTop pose={{ dev: p.dev, spread: 0.1, bend: [0.6, 0.6, 0.6, 0.6] }} />
        </g>
      );
    case "pronation":
    case "supination":
      return <ForearmRotation p={p} at={at} />;
    case "forearm-rotation-weight":
      return <ForearmRotation p={p} at={at} weight />;
    case "desensitisation":
      return (
        <g>
          <HandTop pose={{ spread: 0.3 }} />
          <g transform={`translate(${lerp(-10, 10, p.x)} ${lerp(0, -40, p.x)})`}>
            <path d="M 120 120 q 10 -8 20 0 t 20 0 l 0 14 q -10 8 -20 0 t -20 0 z" fill="var(--chart-2)" opacity={0.35} stroke="var(--chart-2)" />
          </g>
        </g>
      );
    case "texture":
      return (
        <g>
          <g transform="translate(-40 0)">
            <HandTop pose={{ spread: 0.3, bend: [0, 0.2, 0.2, 0.25] }} />
          </g>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${130 + i * 0} ${24 + i * 36})`} opacity={i === Math.round(p.x * 2) ? 1 : 0.55}>
              <rect width={44} height={28} rx={6} fill="var(--surface-2)" stroke="var(--border)" />
              {i === 0 && <path d="M6 14 q 8 -8 16 0 t 16 0" stroke="var(--chart-2)" fill="none" />}
              {i === 1 && [8, 16, 24, 32].map((x) => <circle key={x} cx={x + 2} cy={14} r={2} fill="var(--chart-2)" />)}
              {i === 2 && [8, 14, 20, 26, 32].map((x) => <line key={x} x1={x + 2} x2={x + 2} y1={6} y2={22} stroke="var(--chart-2)" />)}
            </g>
          ))}
        </g>
      );
    case "motor-imagery":
      return (
        <g>
          <g opacity={0.5}>
            <HandTop pose={{ spread: 0.2 }} />
          </g>
          <ellipse cx={152} cy={36} rx={40} ry={30} fill="var(--surface)" stroke="var(--chart-2)" strokeWidth={1.5} />
          <circle cx={124} cy={74} r={4} fill="var(--surface)" stroke="var(--chart-2)" />
          <circle cx={116} cy={84} r={2.5} fill="var(--surface)" stroke="var(--chart-2)" />
          <g transform="translate(118 6) scale(0.36)">
            <HandTop pose={{ bend: [p.b, p.b, p.b, p.b], spread: 0.3 }} />
          </g>
        </g>
      );
    case "laterality":
      return (
        <g>
          {[0, 1].map((i) => (
            <g key={i} transform={`translate(${i * 100} 0)`}>
              <rect x={8} y={8} width={84} height={124} rx={10} fill="var(--surface)" stroke={i === Math.round(p.x) ? "var(--accent)" : "var(--border)"} strokeWidth={i === Math.round(p.x) ? 2 : 1} />
              <g transform={`translate(${-50 + 0} ${-10}) scale(1) rotate(${i ? 25 : -20} 100 80)`}>
                <g transform="translate(50 0) scale(0.6) translate(6 40)">
                  <HandTop pose={{ spread: 0.4, side: i ? "palm" : "dorsal" }} mirror={i === 1} showForearm={false} />
                </g>
              </g>
              <text x={50} y={124} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--muted)">?</text>
            </g>
          ))}
        </g>
      );
    case "mirror":
      return (
        <g>
          <g transform="translate(-50 14) scale(0.82)" opacity={0.35}>
            <HandTop pose={{ spread: 0.3 }} />
          </g>
          <rect x={97} y={10} width={6} height={124} rx={2} fill="var(--info-soft)" stroke="var(--info)" />
          <g transform="translate(86 14) scale(0.82)">
            <HandTop pose={{ spread: 0.3 + p.s * 0.8, bend: [0, 0, 0, 0] }} mirror />
          </g>
          <text x={72} y={136} fontSize={8} textAnchor="middle" fill="var(--muted)"><Tx en="L (hidden)" fr="G (cachée)" /></text>
          <text x={122} y={136} fontSize={8} textAnchor="middle" fill="var(--muted)"><Tx en="R" fr="D" /></text>
        </g>
      );
    case "functional":
    case "functional-grip":
      return (
        <g>
          <g transform="translate(-30 0)">
            <HandTop pose={{ spread: 0.2, bend: [0.4 * p.x, 0.4 * p.x, 0.4 * p.x, 0.4 * p.x], thumbT: 0.4 * p.x }} />
          </g>
          {kind === "functional" ? (
            <g transform="translate(138 60)">
              <rect width={34} height={44} rx={6} fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={2} />
              <path d="M34 12 q 14 0 14 12 t -14 12" fill="none" stroke="var(--muted)" strokeWidth={2} />
            </g>
          ) : (
            <g transform="translate(138 40)">
              <path d="M6 20 h36 l-4 60 h-28 z" fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={2} />
              <path d="M14 20 q 10 -18 20 0" fill="none" stroke="var(--muted)" strokeWidth={2} />
            </g>
          )}
        </g>
      );
    case "grip":
    case "putty": {
      const g = p.g;
      return (
        <g>
          <FingerSide p={{ mcp: 42 + 14 * g, pip: 58 + 12 * g, dip: 34 + 6 * g }}>
            {kind === "grip" ? (
              <ellipse cx={108 - 3 * g} cy={86 - g} rx={21 - 3 * g} ry={19 - g} fill="var(--chart-3)" />
            ) : (
              <path d={`M 84 ${80 + 2 * g} q 20 ${-14 + 8 * g} 42 0 q 6 24 -20 26 q -30 -2 -22 -26 z`} fill="var(--chart-2)" />
            )}
          </FingerSide>
        </g>
      );
    }
    case "finger-resistance":
      return (
        <g>
          <HandTop pose={{ spread: 0.3 + p.s * 1.1, thumbT: 0.3 }} />
          <ellipse cx={104} cy={50} rx={24 + p.s * 10} ry={6} fill="none" stroke="var(--chart-3)" strokeWidth={3} />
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
  const [hold, setHold] = useState(0); // 0..1 progress of the pause on this frame
  const phaseRef = useRef(0);
  const [playing, setPlaying] = useState(true);
  const effectivePlaying = !still && (playingProp ?? true) && playing;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!effectivePlaying || frames.length < 2) return;
    const HOLD = 1200;
    const MOVE = 1500;
    let raf = 0;
    // Resume in the middle of a move rather than jumping back to its start.
    let start = performance.now() - (phaseRef.current > 0 ? HOLD + phaseRef.current * MOVE : 0);
    let i = idx;
    const show = (ph: number, ho: number) => {
      phaseRef.current = ph;
      setPhase(ph);
      setHold(ho);
    };
    const tick = (now: number) => {
      const wait = frames[i].label || frames.every((x) => !x.label) ? HOLD : 150; // in-between positions barely pause
      const el = now - start;
      if (el < wait) show(0, Math.max(0, el) / wait);
      else if (el < wait + MOVE) show((el - wait) / MOVE, 0);
      else {
        i = (i + 1) % frames.length;
        setIdx(i);
        show(0, 0);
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
    setHold(0);
    setIdx(steps.length ? steps[(Math.max(0, active) + dir + steps.length) % steps.length] : (cur + dir + frames.length) % frames.length);
  };
  const h = size === "sm" ? "h-24" : size === "lg" ? "h-56 sm:h-64" : "h-40";

  return (
    <figure className={className}>
      <div className={`relative w-full ${h}`}>
        <svg viewBox="0 0 200 140" className="h-full w-full" role="img" aria-label={label ? tl(label) : kind}>
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--muted)" />
            </marker>
            <marker id="arrowStart" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--muted)" />
            </marker>
          </defs>
          <circle cx={100} cy={70} r={66} fill="var(--hand-stage)" />
          <Scene kind={kind} p={p} at={still ? undefined : at} hold={hold} />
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
