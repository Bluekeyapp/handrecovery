import { describe, it, expect } from "vitest";
import { evaluateAlerts } from "@/lib/alerts";
import type { SymptomLog } from "@/lib/types";
import { addDays } from "@/lib/dates";

const T = "2026-12-20";
const log = (date: string, p: Partial<SymptomLog> = {}): SymptomLog => ({
  date, painBefore: 4, painAfter: 4, painMorning: 4, swelling: 0, fingerStiffness: 1, wristStiffness: 1, touchSensitivity: 1,
  colourChange: false, temperatureChange: false, numbness: false, weakness: false, tolerance: "good", comments: "", ...p,
});
const week = (over: Partial<SymptomLog> = {}) => Array.from({ length: 7 }, (_, i) => log(addDays(T, -7 + i), over));
const ids = (logs: SymptomLog[]) => evaluateAlerts(logs, T).map((a) => a.id);

describe("symptom alerts", () => {
  it("no alerts on a stable week", () => {
    expect(ids([...week(), log(T)])).toEqual([]);
  });
  it("no alerts when there is no recent log", () => {
    expect(ids([log(addDays(T, -10), { painAfter: 10 })])).toEqual([]);
  });
  it("new numbness → urgent", () => {
    const a = evaluateAlerts([...week(), log(T, { numbness: true })], T);
    expect(a.find((x) => x.id === "neuro")?.level).toBe("urgent");
  });
  it("new colour/temperature change → urgent", () => {
    expect(ids([...week(), log(T, { temperatureChange: true })])).toContain("colour-temp");
  });
  it("severe pain → urgent", () => {
    expect(ids([...week(), log(T, { painAfter: 9 })])).toContain("severe-pain");
  });
  it("pain jump during exercise → caution", () => {
    expect(ids([...week(), log(T, { painBefore: 3, painAfter: 6 })])).toContain("pain-jump");
  });
  it("pain remaining elevated → caution", () => {
    const logs = [...week(), log(addDays(T, -2), { painAfter: 6 }), log(addDays(T, -1), { painAfter: 7 }), log(T, { painAfter: 6 })];
    expect(ids(logs)).toContain("pain-elevated");
  });
  it("swelling increase → caution", () => {
    expect(ids([...week(), log(T, { swelling: 2 })])).toContain("swelling-up");
  });
  it("stiffness worsening → caution", () => {
    const logs = [...week({ fingerStiffness: 1, wristStiffness: 1 }), log(addDays(T, -1), { fingerStiffness: 3, wristStiffness: 2 }), log(T, { fingerStiffness: 3, wristStiffness: 3 })];
    // last3 = day-2 (from week, stiffness 1), day-1, today
    expect(ids(logs)).toContain("stiffness-up");
  });
  it("morning pain higher than previous pre-exercise pain → caution", () => {
    expect(ids([...week(), log(T, { painMorning: 7, painBefore: 5, painAfter: 5 })])).toContain("morning-pain");
  });
  it("persisting (not new) numbness does not re-trigger the 'new' alert", () => {
    expect(ids([...week({ numbness: true }), log(T, { numbness: true })])).not.toContain("neuro");
  });
});
