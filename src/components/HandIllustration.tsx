"use client";
// Schematic, animated hand illustrations drawn in SVG from joint angles.
// Poses are interpolated between keyframes; motion respects prefers-reduced-motion.

import { useEffect, useRef, useState } from "react";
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

type Shape = { k: "cap"; a: Pt; b: Pt; w: number } | { k: "rect"; x: number; y: number; w: number; h: number; r: number; rot?: number; c?: Pt };

/** Draws shapes as one outlined silhouette (outline pass, then fill pass). */
/** Small bilingual caption inside a drawing. */
function Tx({ en, fr }: { en: string; fr: string }) {
  const { t } = usePrefs();
  return <>{t(en, fr)}</>;
}

function Silhouette({ shapes, fill = "var(--accent-soft)", stroke = "var(--accent)", sw = 2.5, opacity = 1, dashed }: { shapes: Shape[]; fill?: string; stroke?: string; sw?: number; opacity?: number; dashed?: boolean }) {
  const tf = (s: Shape) => (s.k === "rect" && s.rot ? `rotate(${s.rot} ${s.c![0]} ${s.c![1]})` : undefined);
  if (dashed) {
    return (
      <g opacity={opacity} fill="none" stroke={stroke} strokeWidth={1.5} strokeDasharray="4 4">
        {shapes.map((s, i) =>
          s.k === "cap" ? (
            <line key={i} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} strokeWidth={1.5} />
          ) : (
            <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} transform={tf(s)} />
          ),
        )}
      </g>
    );
  }
  return (
    <g opacity={opacity}>
      {shapes.map((s, i) =>
        s.k === "cap" ? (
          <line key={`o${i}`} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke={stroke} strokeWidth={s.w + sw * 2} strokeLinecap="round" />
        ) : (
          <rect key={`o${i}`} x={s.x - sw} y={s.y - sw} width={s.w + sw * 2} height={s.h + sw * 2} rx={s.r + sw} fill={stroke} transform={tf(s)} />
        ),
      )}
      {shapes.map((s, i) =>
        s.k === "cap" ? (
          <line key={`i${i}`} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke={fill} strokeWidth={s.w} strokeLinecap="round" />
        ) : (
          <rect key={`i${i}`} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={fill} transform={tf(s)} />
        ),
      )}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Side view finger: MCP / PIP / DIP angles (degrees of flexion)
function fingerSideShapes(mcp: number, pip: number, dip: number): { shapes: Shape[]; joints: Pt[] } {
  const M: Pt = [96, 64];
  const seg = (from: Pt, ang: number, len: number): Pt => [from[0] + len * Math.cos(rad(ang)), from[1] + len * Math.sin(rad(ang))];
  const P1 = seg(M, mcp, 38);
  const P2 = seg(P1, mcp + pip, 25);
  const P3 = seg(P2, mcp + pip + dip, 17);
  return {
    shapes: [
      { k: "cap", a: [8, 74], b: [40, 72], w: 26 }, // forearm
      { k: "rect", x: 26, y: 50, w: 74, h: 32, r: 14 }, // palm (side)
      { k: "cap", a: M, b: P1, w: 15 },
      { k: "cap", a: P1, b: P2, w: 14 },
      { k: "cap", a: P2, b: P3, w: 13 },
    ],
    joints: [M, P1, P2],
  };
}
function FingerSide({ p }: { p: P }) {
  const ghost = fingerSideShapes(0, 0, 0);
  const cur = fingerSideShapes(p.mcp, p.pip, p.dip);
  return (
    <g>
      <Silhouette shapes={ghost.shapes.slice(2)} dashed stroke="var(--muted)" opacity={0.5} />
      <Silhouette shapes={cur.shapes} />
      {cur.joints.map((j, i) => (
        <circle key={i} cx={j[0]} cy={j[1]} r={2.6} fill="var(--accent)" opacity={0.7} />
      ))}
      <text x={60} y={104} textAnchor="middle" fontSize={8} fill="var(--muted)">
        ◀ <Tx en="palm" fr="paume" />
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
  side?: "dorsal" | "palm";
}
function topHand(pose: TopPose) {
  const W: Pt = [100, 124];
  const spread = pose.spread ?? 0.15;
  const bend = pose.bend ?? [0, 0, 0, 0];
  const bases: Pt[] = [
    [78, 80],
    [92, 74],
    [106, 72],
    [120, 75],
  ];
  const lens = [28, 38, 42, 37];
  const widths = [11.5, 12.5, 13, 12.5];
  const angs = [-16 * spread - 4, -6 * spread - 1, 2 * spread, 10 * spread + 2];
  const tips: Pt[] = bases.map((b, i) => {
    const L = lens[i] * (1 - 0.62 * bend[i]);
    return [b[0] + L * Math.sin(rad(angs[i])), b[1] - L * Math.cos(rad(angs[i]))];
  });
  const thumbBase: Pt = [124, 112];
  const thumbRest: Pt = [152, 88];
  const tgt = Math.round(pose.thumbTarget ?? 3);
  const target = tips[Math.max(0, Math.min(3, tgt))];
  const thumbTip = lerpPt(thumbRest, [target[0] + 4, target[1] + 6], ease(pose.thumbT ?? 0));
  const dev = pose.dev ?? 0;
  const R = (q: Pt) => rotPt(q, dev, W);
  const shapes: Shape[] = [
    { k: "rect", x: 72, y: 72, w: 56, h: 54, r: 16, rot: dev, c: W },
    ...bases.map((b, i) => ({ k: "cap" as const, a: R(b), b: R(tips[i]), w: widths[i] })),
    { k: "cap", a: R(thumbBase), b: R(thumbTip), w: 14 },
  ];
  const forearm: Shape = { k: "cap", a: [100, 160], b: [100, 122], w: 40 };
  return { shapes, forearm, tips: tips.map(R), thumbTip: R(thumbTip), bend, R, bases: bases.map(R) };
}
function HandTop({ pose, mirror, fill, showForearm = true }: { pose: TopPose; mirror?: boolean; fill?: string; showForearm?: boolean }) {
  const h = topHand(pose);
  const side = pose.side ?? "dorsal";
  return (
    <g transform={mirror ? "translate(200 0) scale(-1 1)" : undefined}>
      <Silhouette shapes={showForearm ? [h.forearm, ...h.shapes] : h.shapes} fill={fill} />
      {side === "dorsal"
        ? h.tips.map((t, i) => (h.bend[i] < 0.5 ? <circle key={i} cx={t[0]} cy={t[1] + 4} r={3.2} fill="none" stroke="var(--accent)" strokeWidth={1.2} opacity={0.75} /> : null))
        : (
          <g stroke="var(--accent)" strokeWidth={1.2} fill="none" opacity={0.6}>
            <path d={`M ${h.R([76, 96])[0]} ${h.R([76, 96])[1]} Q ${h.R([100, 90])[0]} ${h.R([100, 90])[1]} ${h.R([126, 94])[0]} ${h.R([126, 94])[1]}`} />
            <path d={`M ${h.R([118, 120])[0]} ${h.R([118, 120])[1]} Q ${h.R([108, 104])[0]} ${h.R([108, 104])[1]} ${h.R([112, 86])[0]} ${h.R([112, 86])[1]}`} />
          </g>
        )}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Wrist side view: angle (+ = hand moves down)
function WristSide({ p, dumbbell, palmUp }: { p: P; dumbbell?: boolean; palmUp?: boolean }) {
  const W: Pt = [100, 70];
  const a = p.angle;
  const R = (q: Pt) => rotPt(q, a, W);
  const fingerCurl: Pt = palmUp ? [168, 66] : [168, 76];
  const shapes: Shape[] = [
    { k: "cap", a: [10, 70], b: [98, 70], w: 26 },
    { k: "cap", a: R([100, 70]), b: R([140, 70]), w: 26 },
    { k: "cap", a: R([140, 70]), b: R(fingerCurl), w: 17 },
  ];
  const ghost: Shape[] = [
    { k: "cap", a: [100, 70], b: [140, 70], w: 26 },
    { k: "cap", a: [140, 70], b: fingerCurl, w: 17 },
  ];
  const db = R([150, 70]);
  return (
    <g>
      <rect x={0} y={86} width={92} height={8} rx={2} fill="var(--surface-2)" stroke="var(--border)" />
      <Silhouette shapes={ghost} dashed stroke="var(--muted)" opacity={0.5} />
      <Silhouette shapes={shapes} />
      <circle cx={W[0]} cy={W[1]} r={3} fill="var(--accent)" opacity={0.7} />
      {dumbbell && (
        <g>
          <circle cx={db[0]} cy={db[1]} r={15} fill="var(--surface-2)" stroke="var(--muted)" strokeWidth={2} />
          <circle cx={db[0]} cy={db[1]} r={5} fill="var(--muted)" />
        </g>
      )}
      <text x={46} y={106} textAnchor="middle" fontSize={8} fill="var(--muted)">
        <Tx en="palm" fr="paume" /> {palmUp ? "▲" : "▼"}
      </text>
    </g>
  );
}

// ---------------------------------------------------------------------------
// Forearm rotation, seen end-on. angle 90 = thumb up, 0 = palm down, 180 = palm up.
function ForearmRotation({ p, weight }: { p: P; weight?: boolean }) {
  const a = p.angle;
  const C: Pt = [100, 74];
  const plate: Shape = { k: "cap", a: rotPt([52, 74], a, C), b: rotPt([148, 74], a, C), w: 22 };
  const thumb: Shape = { k: "cap", a: rotPt([60, 70], a, C), b: rotPt([52, 58], a, C), w: 12 };
  const palmA = rotPt([60, 86], a, C);
  const palmB = rotPt([140, 86], a, C);
  return (
    <g>
      <circle cx={C[0]} cy={C[1]} r={22} fill="var(--surface-2)" stroke="var(--border)" strokeDasharray="3 3" />
      <Silhouette shapes={[plate, thumb]} />
      <line x1={palmA[0]} y1={palmA[1]} x2={palmB[0]} y2={palmB[1]} stroke="var(--chart-3)" strokeWidth={3} strokeLinecap="round" />
      {weight && <circle cx={rotPt([100, 74], a, C)[0]} cy={rotPt([100, 74], a, C)[1]} r={7} fill="var(--muted)" />}
      <path d="M 60 22 A 52 52 0 0 1 140 22" fill="none" stroke="var(--muted)" strokeWidth={1.5} markerEnd="url(#arrow)" markerStart="url(#arrowStart)" opacity={0.6} />
      <g fontSize={8} fill="var(--muted)">
        <rect x={10} y={122} width={10} height={3} fill="var(--chart-3)" />
        <text x={24} y={126}><Tx en="palm" fr="paume" /></text>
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

const FRAMES: Partial<Record<IllustrationKind, Frame[]>> = {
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

function Scene({ kind, p }: { kind: IllustrationKind; p: P }) {
  switch (kind) {
    case "tendon-glide":
    case "hook-fist":
    case "tabletop":
    case "straight-fist":
    case "gentle-fist":
      return <FingerSide p={p} />;
    case "finger-bend":
      return <HandTop pose={{ bend: [p.b0, p.b1, p.b2, p.b3], side: "palm", spread: 0.2 }} mirror />;
    case "thumb-opposition":
      return <HandTop pose={{ thumbT: p.t, thumbTarget: p.tg, side: "palm", spread: 0.3, bend: [0, 0, 0, 0].map((_, i) => (i === Math.round(p.tg) ? 0.25 * p.t : 0)) as [number, number, number, number] }} mirror />;
    case "finger-spread":
      return (
        <g>
          <rect x={30} y={130} width={140} height={6} rx={2} fill="var(--surface-2)" stroke="var(--border)" />
          <HandTop pose={{ spread: p.s * 1.6 }} />
        </g>
      );
    case "wrist-flexion":
    case "wrist-extension":
      return <WristSide p={p} />;
    case "dumbbell-flexion":
      return <WristSide p={p} dumbbell palmUp />;
    case "dumbbell-extension":
      return <WristSide p={p} dumbbell />;
    case "radial-deviation":
    case "ulnar-deviation":
      return (
        <g>
          <HandTop pose={{ dev: p.dev, spread: 0.1 }} />
          <text x={170} y={60} fontSize={8} fill="var(--muted)" textAnchor="middle"><Tx en="thumb" fr="pouce" /></text>
        </g>
      );
    case "dumbbell-deviation":
      return (
        <g>
          <HandTop pose={{ dev: p.dev, spread: 0.1, bend: [0.6, 0.6, 0.6, 0.6] }} />
          <rect x={64} y={88} width={72} height={10} rx={3} fill="var(--muted)" transform={`rotate(${p.dev} 100 124)`} />
        </g>
      );
    case "pronation":
    case "supination":
      return <ForearmRotation p={p} />;
    case "forearm-rotation-weight":
      return <ForearmRotation p={p} weight />;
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
            <HandTop pose={{ bend: [p.b, p.b, p.b, p.b], spread: 0.3 }} fill="var(--surface-2)" />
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
                <g transform="translate(50 0) scale(0.7) translate(-8 26)">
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
          <g transform="translate(-48 6) scale(0.9)" opacity={0.35}>
            <HandTop pose={{ spread: 0.3 }} />
          </g>
          <rect x={97} y={10} width={6} height={124} rx={2} fill="var(--info-soft)" stroke="var(--info)" />
          <g transform="translate(58 6) scale(0.9)">
            <HandTop pose={{ spread: 0.3 + p.s * 0.8, bend: [0, 0, 0, 0] }} mirror />
          </g>
          <text x={52} y={138} fontSize={8} textAnchor="middle" fill="var(--muted)"><Tx en="L (hidden)" fr="G (cachée)" /></text>
          <text x={150} y={138} fontSize={8} textAnchor="middle" fill="var(--muted)"><Tx en="R" fr="D" /></text>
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
          <FingerSide p={{ mcp: 40 + 30 * g, pip: 60 + 25 * g, dip: 40 + 15 * g }} />
          {kind === "grip" ? (
            <ellipse cx={104} cy={96} rx={16 - 3 * g} ry={16} fill="var(--chart-3)" opacity={0.45} />
          ) : (
            <path d={`M 88 ${100 - 4 * g} q 16 ${-10 + 6 * g} 32 0 q 4 14 -16 16 q -20 -2 -16 -16 z`} fill="var(--chart-2)" opacity={0.45} />
          )}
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
  const [phase, setPhase] = useState(0); // 0..1 transition progress to next frame
  const [playing, setPlaying] = useState(true);
  const reduced = useRef(false);
  const effectivePlaying = !still && (playingProp ?? true) && playing;

  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced.current) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!effectivePlaying || frames.length < 2) return;
    let raf = 0;
    let start = performance.now();
    const HOLD = 1300;
    const MOVE = 1000;
    let i = idx;
    const tick = (now: number) => {
      const el = now - start;
      if (el < HOLD) setPhase(0);
      else if (el < HOLD + MOVE) setPhase(ease((el - HOLD) / MOVE));
      else {
        i = (i + 1) % frames.length;
        setIdx(i);
        setPhase(0);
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
    setPhase(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const a = frames[idx % frames.length];
  const b = frames[(idx + 1) % frames.length];
  const p = interpolate(a.p, b.p, phase);
  const label = phase > 0.5 ? b.label ?? a.label : a.label;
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
          <Scene kind={kind} p={p} />
        </svg>
      </div>
      {(controls || label) && size !== "sm" && (
        <figcaption className="mt-1 flex items-center justify-center gap-2 text-sm text-muted">
          {controls && frames.length > 1 && (
            <button type="button" className="rounded-full p-1.5 hover:bg-surface-2" aria-label={t("Previous position", "Position précédente")} onClick={() => { setPlaying(false); setPhase(0); setIdx((i) => (i - 1 + frames.length) % frames.length); }}>
              <ChevronLeft size={18} />
            </button>
          )}
          <span className="min-h-5 text-center font-medium text-text">{label ? tl(label) : ""}</span>
          {controls && frames.length > 1 && (
            <>
              <button type="button" className="rounded-full p-1.5 hover:bg-surface-2" aria-label={t("Next position", "Position suivante")} onClick={() => { setPlaying(false); setPhase(0); setIdx((i) => (i + 1) % frames.length); }}>
                <ChevronRight size={18} />
              </button>
              <button type="button" className="rounded-full p-1.5 hover:bg-surface-2" aria-label={playing ? t("Pause animation", "Mettre l'animation en pause") : t("Play animation", "Lancer l'animation")} onClick={() => setPlaying((x) => !x)}>
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </button>
            </>
          )}
        </figcaption>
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
