// Short sounds that mark each step of a session, so the eyes can stay on the hand.
// iPhones do not let web apps vibrate, which leaves sound as the only cue away from the screen.
import type { StepKind } from "./pace";

export type Cue = StepKind | "done";
/** Notes of each cue, in Hz: going up = move, steady = hold, going down = return. */
const NOTES: Record<Cue, number[]> = { move: [523, 659], hold: [784], return: [659, 523], relax: [392], done: [523, 659, 784] };

const KEY = "hr-sound";
export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}
export function setSound(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* the choice still applies to this session */
  }
}

type AudioNav = Navigator & { audioSession?: { type: string } };
let ctx: AudioContext | null = null;

/** Must run inside a tap: phones only allow sound that a tap has started. Safe to call again after an interruption. */
export function unlockSound() {
  try {
    // Without this, an iPhone on silent plays nothing.
    const session = (navigator as AudioNav).audioSession;
    if (session) session.type = "playback";
    ctx ??= new AudioContext();
    if (ctx.state !== "running") ctx.resume().catch(() => {});
  } catch {
    /* no sound on this device: the screen still shows every step */
  }
}

export function playCue(cue: Cue) {
  if (!ctx || ctx.state !== "running") return;
  NOTES[cue].forEach((hz, i) => {
    const at = ctx!.currentTime + i * 0.13;
    const osc = ctx!.createOscillator();
    const vol = ctx!.createGain();
    osc.frequency.value = hz;
    vol.gain.setValueAtTime(0.0001, at);
    vol.gain.exponentialRampToValueAtTime(0.25, at + 0.015);
    vol.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    osc.connect(vol).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + 0.24);
  });
}

/** Gives the phone's sound back to other apps. */
export function closeSound() {
  ctx?.close().catch(() => {});
  ctx = null;
  const session = (navigator as AudioNav).audioSession;
  if (session) session.type = "auto";
}
