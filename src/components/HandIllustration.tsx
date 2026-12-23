"use client";
// Live 3D hand for every exercise. Poses live in src/lib/handPoses.ts, drawing in src/lib/hand3d.ts.
// During a session it follows the session timer (`drive`); elsewhere it plays the same steps by itself.
// It can be stopped on each named position, and turns when dragged sideways.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, Rotate3d } from "lucide-react";
import type { HandStage, Shot } from "@/lib/hand3d";
import { FRAMES, LATERALITY_POSE, RESTING, between, shotOf, type HandFrame } from "@/lib/handPoses";
import { repSteps } from "@/lib/pace";
import type { IllustrationKind } from "@/lib/types";
import { usePrefs } from "@/lib/prefs";

/** Travel time when the person moves from position to position with the arrows, or when the hand goes back in place */
const LOOK_MS = 1600;

/** Where the session timer wants the hand: `left` ms before the end of a `ms` long step */
export interface Drive {
  from: number;
  to: number;
  ms: number;
  left: number;
  running: boolean;
}

type Pane = { shot: Shot; canvas: HTMLCanvasElement | null };

/** Loads the hand only when something needs it. "failed" = this device cannot show 3D. */
function useStage(onReady: () => void) {
  const stage = useRef<HandStage | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const cb = useRef(onReady);
  cb.current = onReady;
  useEffect(() => {
    let live = true;
    import("@/lib/hand3d")
      .then((m) => m.loadHand())
      .then((s) => {
        if (!live) return;
        stage.current = s;
        setState("ready");
        cb.current();
      })
      .catch(() => live && setState("failed"));
    return () => {
      live = false;
    };
  }, []);
  return { stage, state };
}

/** Frame that best represents the exercise when shown as a still thumbnail. */
function keyFrame(kind: IllustrationKind) {
  if (kind === "tendon-glide") return 2;
  return FRAMES[kind].length > 1 ? 1 : 0;
}

export function HandIllustration({ kind, className, controls = false, size = "md", playing: playingProp, still = false, holdSec = 3, slow = false, drive = null }: { kind: IllustrationKind; className?: string; controls?: boolean; size?: "sm" | "md" | "lg"; playing?: boolean; still?: boolean; holdSec?: number; slow?: boolean; drive?: Drive | null }) {
  const { tl, t, hand } = usePrefs();
  // The scene is built for a left hand; its mirror image is the same view of a right hand.
  const flip = hand === "right" && kind !== "laterality";
  const frames = FRAMES[kind];
  const main = useRef<HTMLCanvasElement>(null);
  const second = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const first = still ? keyFrame(kind) : 0;
  const steps3d = useMemo(() => repSteps(kind, holdSec, slow), [kind, holdSec, slow]);
  /** a → b, and how far along (0..1) */
  const pos = useRef<{ a: HandFrame; b: HandFrame; t: number }>({ a: frames[first], b: frames[first], t: 1 });
  /** place in the loop when the hand plays by itself */
  const loop = useRef({ i: 0, ms: 0 });
  /** the arrows are in charge until the movement starts again */
  const looking = useRef(false);
  const driven = !!drive;
  const yaw = useRef(0);
  const [turned, setTurned] = useState(false);
  const [shown, setShown] = useState(first);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const run = !still && (playingProp ?? true) && playing && frames.length > 1;

  const draw = useCallback(() => {
    const s = stageRef.current?.current;
    if (!s) return;
    const now = between(pos.current.a, pos.current.b, pos.current.t);
    const shot = shotOf(kind, now);
    const turn = (x: Shot): Shot => ({ ...x, view: { ...x.view, yaw: yaw.current } });
    const panes: Pane[] =
      kind === "mirror"
        ? [{ shot, canvas: second.current }, { shot: { ...shot, right: true }, canvas: main.current }]
        : kind === "motor-imagery"
          ? [{ shot: { ...shot, pose: RESTING }, canvas: main.current }, { shot, canvas: second.current }]
          : kind === "laterality"
            ? [{ shot, canvas: second.current }, { shot: { ...shot, right: true, view: { ...shot.view, az: 180, tilt: 25 } }, canvas: main.current }]
            : [{ shot, canvas: main.current }];
    for (const p of panes) if (p.canvas) s.draw(p.canvas, turn(p.shot));
  }, [kind]);
  const { stage, state } = useStage(() => draw());
  const stageRef = useRef(stage);

  // Start again from the first position when the exercise changes.
  useEffect(() => {
    const f = still ? keyFrame(kind) : 0;
    pos.current = { a: FRAMES[kind][f], b: FRAMES[kind][f], t: 1 };
    loop.current = { i: 0, ms: 0 };
    looking.current = false;
    yaw.current = 0;
    setTurned(false);
    setShown(f);
    draw();
  }, [kind, still, draw]);

  const reduce = useRef(false);
  useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce.current) setPlaying(false);
  }, []);

  // Draw only what is on screen, and again whenever its size changes.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "150px" });
    const ro = new ResizeObserver(() => draw());
    io.observe(el);
    ro.observe(el);
    return () => {
      io.disconnect();
      ro.disconnect();
    };
  }, [draw]);
  useEffect(() => {
    if (visible && state === "ready") draw();
  }, [visible, state, draw]);

  // The timer re-states the remaining time several times a second; between two statements the hand counts down itself.
  const lead = useRef<(Drive & { at: number }) | null>(null);
  useLayoutEffect(() => {
    lead.current = drive && { ...drive, at: performance.now() };
    if (drive?.running) looking.current = false;
  });

  const raf = useRef(0);
  const animate = useCallback(() => {
    cancelAnimationFrame(raf.current);
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(64, now - last); // a slow frame never makes the hand jump
      last = now;
      const p = pos.current;
      const d = lead.current;
      let again = false;
      if (looking.current) {
        p.t = reduce.current ? 1 : Math.min(1, p.t + dt / LOOK_MS);
        again = p.t < 1;
      } else if (d) {
        const a = frames[d.from], b = frames[d.to];
        const still = d.ms === 0 || a === b || d.to === d.from;
        if (still) {
          // Holding a position. If the hand is elsewhere (it was playing, or paused), it goes there calmly.
          if (p.b !== b) pos.current = { a: between(p.a, p.b, p.t), b, t: 0 };
          pos.current.t = reduce.current ? 1 : Math.min(1, pos.current.t + dt / LOOK_MS);
        } else {
          const left = d.running ? d.left - (now - d.at) : d.left;
          pos.current = { a, b, t: reduce.current ? 1 : Math.min(1, Math.max(0, 1 - left / d.ms)) };
        }
        setShown(d.to);
        again = d.running || pos.current.t < 1;
      } else if (run) {
        const c = loop.current;
        c.ms += dt;
        while (c.ms >= steps3d[c.i % steps3d.length].ms) {
          c.ms -= steps3d[c.i % steps3d.length].ms;
          c.i = (c.i + 1) % steps3d.length;
        }
        const st = steps3d[c.i % steps3d.length];
        pos.current = { a: frames[st.from], b: frames[st.to], t: st.from === st.to ? 1 : c.ms / st.ms };
        setShown(st.to);
        again = true;
      }
      draw();
      if (again) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [draw, frames, run, steps3d]);
  useEffect(() => {
    if (state !== "ready" || !visible || still) return;
    animate();
    return () => cancelAnimationFrame(raf.current);
  }, [state, visible, still, animate, driven, drive?.running, drive?.from, drive?.to]);

  const steps = frames.map((f, i) => ({ i, on: !!f.label })).filter((x) => x.on).map((x) => x.i);
  const active = steps.indexOf(shown);
  const jump = (dir: 1 | -1) => {
    const list = steps.length ? steps : frames.map((_, i) => i);
    const cur = list.indexOf(shown);
    const to = list[(Math.max(0, cur) + dir + list.length) % list.length];
    pos.current = { a: between(pos.current.a, pos.current.b, pos.current.t), b: frames[to], t: 0 };
    // Pressing play goes on from the position being looked at.
    loop.current = { i: Math.max(0, steps3d.findIndex((x) => x.from === to && x.to === to)), ms: 0 };
    looking.current = true;
    setShown(to);
    setPlaying(false);
    animate();
  };

  // Drag sideways to look around the hand; vertical swipes still scroll the page.
  const drag = useRef<number | null>(null);
  const canTurn = !still && size !== "sm";
  const onDown = (e: PointerEvent) => {
    if (!canTurn) return;
    drag.current = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (drag.current === null) return;
    yaw.current -= (e.clientX - drag.current) * (flip ? -0.7 : 0.7);
    drag.current = e.clientX;
    if (Math.abs(yaw.current) > 4) setTurned(true);
    draw();
  };
  const onUp = () => (drag.current = null);
  const resetTurn = () => {
    yaw.current = 0;
    setTurned(false);
    draw();
  };

  // While the timer leads there is nothing to step through: pause first.
  const arrow = `rounded-full p-2 hover:bg-surface-2 ${drive?.running ? "invisible" : ""}`;
  const label = frames[shown]?.label;
  const h = size === "sm" ? "h-24" : size === "lg" ? "h-[clamp(190px,27dvh,320px)]" : "h-44";
  const cv = "block h-full w-full";

  return (
    <figure className={className}>
      <div
        ref={box}
        role="img"
        aria-label={label ? tl(label) : t("Hand showing the movement", "Main montrant le mouvement")}
        className={`relative w-full select-none ${h} ${canTurn ? "cursor-grab touch-pan-y active:cursor-grabbing" : ""}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div className={`h-full w-full ${flip && state !== "failed" ? "-scale-x-100" : ""}`}>
        {state === "failed" ? (
          <p className="grid h-full place-items-center px-3 text-center text-xs text-muted">{size === "sm" ? "—" : t("This device can't show the 3D hand. Follow the written steps.", "Cet appareil ne peut pas afficher la main en 3D. Suivez les étapes écrites.")}</p>
        ) : kind === "mirror" || kind === "laterality" ? (
          <div className="flex h-full items-stretch">
            <canvas ref={second} className={`h-full w-0 flex-1 ${kind === "mirror" ? "opacity-60" : ""}`} />
            {kind === "mirror" && <div className="my-3 w-1 rounded-full bg-gradient-to-b from-border via-muted to-border" />}
            <canvas ref={main} className="h-full w-0 flex-1" />
          </div>
        ) : kind === "motor-imagery" ? (
          <>
            <canvas ref={main} className={`h-full w-[62%] ${size === "sm" ? "opacity-80" : ""}`} />
            <div className="absolute right-0 top-1 aspect-square w-[44%] max-w-40 rounded-full border-2 border-dashed border-border bg-surface-2">
              <canvas ref={second} className={cv} />
            </div>
          </>
        ) : (
          <canvas ref={main} className={cv} />
        )}
        </div>
        {canTurn && turned && (
          <button type="button" onClick={resetTurn} onPointerDown={(e) => e.stopPropagation()} className="absolute right-0 top-0 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold">
            {t("Reset view", "Vue de départ")}
          </button>
        )}
      </div>
      {(controls || label) && size !== "sm" && (
        <figcaption className="mt-1 flex items-center justify-center gap-2 text-sm text-muted">
          {controls && frames.length > 1 && (
            <button type="button" className={arrow} aria-label={t("Previous position", "Position précédente")} onClick={() => jump(-1)}>
              <ChevronLeft size={18} />
            </button>
          )}
          <span key={label?.en} className="hand-caption min-h-5 text-center font-semibold text-text">
            {label ? tl(label) : ""}
          </span>
          {controls && frames.length > 1 && (
            <>
              <button type="button" className={arrow} aria-label={t("Next position", "Position suivante")} onClick={() => jump(1)}>
                <ChevronRight size={18} />
              </button>
              {!driven && <button type="button" className="rounded-full p-2 hover:bg-surface-2" aria-label={playing ? t("Pause animation", "Mettre l'animation en pause") : t("Play animation", "Lancer l'animation")} onClick={() => { looking.current = false; setPlaying((x) => !x); }}>
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </button>}
            </>
          )}
        </figcaption>
      )}
      {size !== "sm" && steps.length > 1 && (
        <div className="mt-2 flex justify-center gap-1.5" aria-hidden="true">
          {steps.map((i, n) => (
            <span key={i} className={`h-1.5 rounded-full transition-all duration-300 ${n === active ? "w-6 bg-accent-fill" : "w-1.5 bg-border"}`} />
          ))}
        </div>
      )}
      {canTurn && controls && size === "lg" && state === "ready" && (
        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted">
          <Rotate3d size={14} aria-hidden="true" /> {t("Slide sideways to turn the hand", "Glissez sur le côté pour tourner la main")}
        </p>
      )}
    </figure>
  );
}

/** Static hand used by the left/right recognition trainer. */
export function LateralityHand({ right, palm, rotation }: { right: boolean; palm: boolean; rotation: number }) {
  const { t } = usePrefs();
  const ref = useRef<HTMLCanvasElement>(null);
  const draw = () => {
    if (ref.current) stage.current?.draw(ref.current, { pose: LATERALITY_POSE, right, view: { az: palm ? 180 : 0, el: 0, tilt: rotation, zoom: 0.78, at: [0, 0.6, 0] } });
  };
  const { stage, state } = useStage(draw);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(draw, [right, palm, rotation, state]);
  if (state === "failed") return <p className="grid h-full place-items-center text-center text-sm text-muted">{t("This device can't show the 3D hand.", "Cet appareil ne peut pas afficher la main en 3D.")}</p>;
  return <canvas ref={ref} className="block h-full w-full" role="img" aria-label={t("hand", "main")} />;
}
