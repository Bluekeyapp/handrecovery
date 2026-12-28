import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { EXERCISES, getExercise } from "@/lib/exercises";
import { FRAMES } from "@/lib/handPoses";
import { exerciseSeconds, repMs, repSteps, lighterDose } from "@/lib/pace";
import { EMPTY, driveOf, reducer, stepsOf, type PlanItem, type S } from "@/lib/player";
import { HandRecoveryDB, ensureInitialised, getKV, setKV } from "@/lib/db";

const item = (exerciseId: string, o: Partial<PlanItem> = {}): PlanItem => {
  const ex = getExercise(exerciseId)!;
  return { exerciseId, sets: 1, reps: 3, holdSec: ex.reference?.holdSec ?? 3, restSec: 30, minutes: 2, mode: ex.mode, ...o };
};
const begin = (...plan: PlanItem[]): S => reducer(reducer(EMPTY, { type: "init", plan, slow: false }), { type: "begin" });
const reps = EXERCISES.filter((e) => e.mode === "reps");

describe("one rhythm for the timer and the hand", () => {
  it("every counted exercise visits and holds every position, slowly, then comes back", () => {
    for (const e of reps) {
      const steps = repSteps(e.illustration, 5);
      const held = steps.filter((s) => s.kind === "hold").map((s) => s.to);
      expect(held, e.id).toEqual(FRAMES[e.illustration].map((_, i) => i).slice(1));
      for (const s of steps) {
        if (s.kind === "hold") expect(s.ms).toBe(5000);
        if (s.kind === "move" || s.kind === "return") expect(s.ms, e.id).toBeGreaterThanOrEqual(4000);
      }
      // no jump: each step starts where the previous one ended, and the repetition closes on itself
      steps.forEach((s, i) => expect(s.from, `${e.id} ${i}`).toBe(steps[(i + steps.length - 1) % steps.length].to));
    }
  });
  it("counts tendon gliding after all five positions, not after one", () => {
    expect(repSteps("tendon-glide", 5).map((s) => `${s.kind}${s.to}`)).toEqual(["move1", "hold1", "move2", "hold2", "move3", "hold3", "move4", "hold4", "return0", "relax0"]);
    expect(repMs("tendon-glide", 5)).toBe(42000);
  });
  it("the hand is always where the countdown says, for a whole exercise", () => {
    for (const e of reps) {
      let s = begin(item(e.id, { reps: 2, sets: 2, restSec: 5 }));
      expect(s.phase).toBe("prep");
      let ms = 0;
      while (s.phase !== "exdone" && ms < 900000) {
        const d = driveOf(s)!;
        if (s.phase === "step") {
          const st = stepsOf(s)[s.seg];
          expect([d.from, d.to]).toEqual([st.from, st.to]);
          expect(d.left).toBe(s.remaining);
          expect(d.ms).toBe(st.ms);
          expect(d.left).toBeLessThanOrEqual(d.ms);
        } else expect(d.to).toBe(0);
        s = reducer(s, { type: "tick", dt: 100 });
        ms += 100;
      }
      expect(s.logs[0]).toMatchObject({ repsDone: 4, setsDone: 2 });
      const expected = 2 * 5000 + 5000 + 4 * repMs(e.illustration, item(e.id).holdSec);
      expect(Math.abs(ms - expected), e.id).toBeLessThanOrEqual(500);
    }
  });
  it("does not drift with irregular ticks", () => {
    let s = begin(item("tendon-gliding"));
    let ms = 0;
    for (let i = 0; s.phase !== "exdone"; i++) {
      const dt = 70 + ((i * 37) % 90);
      s = reducer(s, { type: "tick", dt });
      ms += dt;
    }
    expect(Math.abs(ms - 5000 - 3 * 42000)).toBeLessThan(400);
  });
  it("after a pause during a hold, gives time to get back in place and redoes the movement", () => {
    let s = begin(item("hook-fist"));
    while (!(s.phase === "step" && stepsOf(s)[s.seg].kind === "hold")) s = reducer(s, { type: "tick", dt: 100 });
    s = reducer(s, { type: "pause", v: true });
    expect(reducer(s, { type: "tick", dt: 60000 })).toBe(s);
    s = reducer(s, { type: "pause", v: false });
    expect(s).toMatchObject({ phase: "prep", remaining: 3000, seg: 0, rep: 0, paused: false });
  });
  it("slower movements take half as long again, holds do not change", () => {
    const a = repSteps("hook-fist", 5), b = repSteps("hook-fist", 5, true);
    expect(b.map((x) => x.ms)).toEqual(a.map((x) => (x.kind === "hold" ? x.ms : x.ms * 1.5)));
  });
  it("resumes a session interrupted in the previous version", () => {
    const old = { ...begin(item("hook-fist")), phase: "hold", rep: 1, remaining: 1200, seg: undefined, total: undefined } as unknown as S;
    let s = reducer(EMPTY, { type: "restore", s: old });
    expect(s).toMatchObject({ phase: "prep", seg: 0, rep: 1, paused: true });
    s = reducer(s, { type: "pause", v: false });
    for (let i = 0; i < 40; i++) s = reducer(s, { type: "tick", dt: 100 });
    expect(s.phase).toBe("step");
  });
  it("a lighter session only ever reduces", () => {
    for (const [r, n, h] of [[5, 2, 5], [3, 1, 3], [1, 1, 0]]) {
      const d = lighterDose(r, n, h);
      expect(d.reps).toBeLessThanOrEqual(r);
      expect(d.reps).toBeGreaterThanOrEqual(1);
      expect(d.sets).toBe(1);
      expect(d.holdSec).toBeLessThanOrEqual(h);
    }
  });
  it("estimates a realistic length", () => {
    expect(exerciseSeconds("hook-fist", { mode: "reps", sets: 1, reps: 3, holdSec: 5, restSec: 30 })).toBe(5 + 45 + 15);
  });
});

describe("longer holds in an existing routine", () => {
  it("updates only doses nobody changed, once", async () => {
    const db = new HandRecoveryDB("pace-test");
    await ensureInitialised(db);
    const routine = await getKV("routine", db);
    const set = (id: string, o: object) => (routine.items = routine.items.map((i) => (i.exerciseId === id ? { ...i, ...o } : i)));
    routine.items = routine.items.map((i) => ({ ...i, holdSec: i.exerciseId === "thumb-opposition" ? 2 : 3 }));
    set("wrist-extension", { doseSource: "clinician" });
    set("tendon-gliding", { doseSource: "user", holdSec: 3 });
    await setKV("routine", routine, db);
    await setKV("meta", { ...(await getKV("meta", db)), schema: 1 }, db);
    await ensureInitialised(db);
    const hold = async (id: string) => (await getKV("routine", db)).items.find((i) => i.exerciseId === id)?.holdSec;
    expect(await hold("wrist-flexion")).toBe(5);
    expect(await hold("wrist-extension")).toBe(3);
    expect(await hold("tendon-gliding")).toBe(3);
    if (routine.items.some((i) => i.exerciseId === "thumb-opposition")) expect(await hold("thumb-opposition")).toBe(3);
    await db.delete();
  });
});
