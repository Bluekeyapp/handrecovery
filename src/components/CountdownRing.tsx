"use client";
// Circular countdown in the Elo Fitness style: a thick accent arc that empties as time runs out.
import type { ReactNode } from "react";

export function CountdownRing({ fraction, children, light, size = 210 }: { fraction: number; children: ReactNode; light?: boolean; size?: number }) {
  const r = 88;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <div className="relative mx-auto grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="100" cy="100" r={r} fill="none" strokeWidth="10" stroke={light ? "rgb(255 255 255 / 0.16)" : "var(--surface-2)"} />
        <circle cx="100" cy="100" r={r} fill="none" strokeWidth="10" strokeLinecap="round" stroke={light ? "#fff" : "var(--accent)"} strokeDasharray={c} strokeDashoffset={c * (1 - f)} style={{ transition: "stroke-dashoffset 0.25s linear" }} />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}
