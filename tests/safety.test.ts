import { describe, it, expect, vi, afterEach } from "vitest";
import { exerciseLock, dumbbellStatus, canLogStrength, checkPhaseChange, resistanceCleared, progressionNote, reducedDose } from "@/lib/safety";
import { DEFAULT_CLEARANCE } from "@/lib/defaults";
import { EXERCISES, getExercise } from "@/lib/exercises";
import type { Clearance, Equipment } from "@/lib/types";

const DEFAULT_EQUIPMENT: Equipment[] = [1, 2, 5].map((weightKg) => ({ kind: "dumbbell", name: `${weightKg} kg`, weightKg, owned: true, notes: "" }));
const base: Clearance = { ...DEFAULT_CLEARANCE, movementAuthorised: true };
const strength = EXERCISES.filter((e) => e.category === "strength");
const mobility = EXERCISES.filter((e) => e.category !== "strength");

afterEach(() => vi.useRealTimers());

describe("initial clearance (user profile)", () => {
  it("fracture healing is unknown and resistance is not approved", () => {
    expect(base.fractureHealingConfirmed).toBeNull();
    expect(base.resistanceApproved).toBe(false);
    expect(resistanceCleared(base)).toBe(false);
  });
  it("locks every strength exercise", () => {
    expect(strength.length).toBe(8);
    for (const e of strength) expect(exerciseLock(e, base).locked).toBe(true);
  });
  it("keeps mobility, wrist and CRPS exercises available (movement authorised)", () => {
    for (const e of mobility) expect(exerciseLock(e, base).locked).toBe(false);
  });
  it("marks all three dumbbells, including 1 kg, as awaiting clearance", () => {
    for (const eq of DEFAULT_EQUIPMENT) expect(dumbbellStatus(eq, base)).toBe("awaiting");
  });
});

describe("unlocking requires explicit clearance, never elapsed time", () => {
  it("remains locked years later when nothing is recorded", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2030-01-01"));
    for (const e of strength) expect(exerciseLock(e, base).locked).toBe(true);
    expect(dumbbellStatus(DEFAULT_EQUIPMENT[0], base).toString()).toBe("awaiting");
  });
  it("resistance approval alone is not enough without fracture healing", () => {
    const c = { ...base, resistanceApproved: true, permittedResistanceExercises: strength.map((e) => e.id) };
    expect(exerciseLock(getExercise("str-wrist-flexion")!, c).locked).toBe(true);
  });
  it("fracture healing alone is not enough without resistance approval", () => {
    const c = { ...base, fractureHealingConfirmed: true, permittedResistanceExercises: strength.map((e) => e.id) };
    expect(exerciseLock(getExercise("str-wrist-flexion")!, c).locked).toBe(true);
  });
  it("only exercises on the permitted list unlock", () => {
    const c = { ...base, fractureHealingConfirmed: true, resistanceApproved: true, permittedResistanceExercises: ["str-putty"] };
    expect(exerciseLock(getExercise("str-putty")!, c).locked).toBe(false);
    expect(exerciseLock(getExercise("str-wrist-extension")!, c).locked).toBe(true);
  });
  it("dumbbells need a clinician max load; weights above it stay blocked", () => {
    const c = { ...base, fractureHealingConfirmed: true, resistanceApproved: true, permittedResistanceExercises: ["str-wrist-flexion"] };
    expect(dumbbellStatus(DEFAULT_EQUIPMENT[0], c)).toBe("awaiting");
    const c2 = { ...c, maxLoadKg: 1 };
    expect(dumbbellStatus(DEFAULT_EQUIPMENT[0], c2)).toBe("permitted");
    expect(dumbbellStatus(DEFAULT_EQUIPMENT[1], c2)).toBe("above-limit");
    expect(dumbbellStatus(DEFAULT_EQUIPMENT[2], c2)).toBe("above-limit");
    expect(canLogStrength(getExercise("str-wrist-flexion")!, 2, c2).ok).toBe(false);
    expect(canLogStrength(getExercise("str-wrist-flexion")!, 1, c2).ok).toBe(true);
  });
  it("strength logging is refused under the initial clearance", () => {
    expect(canLogStrength(getExercise("str-wrist-flexion")!, 1, base).ok).toBe(false);
  });
});

describe("phases", () => {
  it("blocks phase 3 and 4 without resistance clearance", () => {
    expect(checkPhaseChange(3, 1, base, []).allowed).toBe(false);
    expect(checkPhaseChange(4, 2, base, []).allowed).toBe(false);
    expect(checkPhaseChange(2, 1, base, []).allowed).toBe(true);
  });
  it("adds a caution when progressing during active symptom alerts", () => {
    const r = checkPhaseChange(2, 1, base, [{ id: "x", level: "caution", title: { en: "", fr: "" }, body: { en: "", fr: "" }, date: "" }]);
    expect(r.cautions.length).toBeGreaterThan(1);
  });
});

describe("progression", () => {
  it("warns against jumping 1→2 and 2→5 kg", () => {
    expect(progressionNote(1, [1, 2, 5])!.en).toMatch(/100% heavier/);
    expect(progressionNote(2, [1, 2, 5])!.en).toMatch(/150% heavier/);
    expect(progressionNote(5, [1, 2, 5])).toBeNull();
  });
  it("flare dose only ever reduces", () => {
    for (const [r, s, h] of [[5, 2, 5], [3, 1, 3], [1, 1, 0]]) {
      const d = reducedDose(r, s, h);
      expect(d.reps).toBeLessThanOrEqual(r);
      expect(d.sets).toBeLessThanOrEqual(s);
      expect(d.holdSec).toBeLessThanOrEqual(h);
      expect(d.reps).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("exercise library completeness", () => {
  it("has the required categories and fields", () => {
    const count = (c: string) => EXERCISES.filter((e) => e.category === c).length;
    expect([count("finger"), count("wrist"), count("crps"), count("strength")]).toEqual([8, 6, 6, 8]);
    for (const e of EXERCISES) {
      expect(e.steps.length).toBeGreaterThan(0);
      expect(e.mistakes.length).toBeGreaterThan(0);
      expect(e.restrictions.length).toBeGreaterThan(0);
      expect(e.start.en && e.start.fr && e.stop.en && e.stop.fr).toBeTruthy();
      expect(e.name.fr).toBeTruthy();
    }
    for (const e of EXERCISES.filter((x) => x.category === "crps")) expect(e.therapistDiscussion).toBe(true);
    for (const e of EXERCISES.filter((x) => x.category !== "strength")) expect(e.requiresResistance).toBe(false);
  });
});
