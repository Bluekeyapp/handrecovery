import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { evaluateAlerts } from "@/lib/alerts";
import { addDays } from "@/lib/dates";
import { HandRecoveryDB, upsertSymptom } from "@/lib/db";
import { loadSampleData } from "@/lib/sample";
import { compareMeasurements, periodStats } from "@/lib/stats";
import { buildICS } from "@/lib/reminders";
import { DEFAULT_REMINDERS, DEFAULT_ROUTINE } from "@/lib/defaults";
import { EXERCISES } from "@/lib/exercises";
import { fistLabel } from "@/lib/report";
import { validateBackup } from "@/lib/backup";
import type { Measurement, SymptomLog } from "@/lib/types";

const T = "2026-12-20";
const log = (date: string, p: Partial<SymptomLog> = {}): SymptomLog => ({
  date, painBefore: 3, painAfter: 3, painMorning: 3, swelling: 0, fingerStiffness: 1, wristStiffness: 1, touchSensitivity: 1,
  colourChange: false, temperatureChange: false, numbness: false, weakness: false, tolerance: "good", comments: "", ...p,
});
const week = (over: Partial<SymptomLog> = {}) => Array.from({ length: 7 }, (_, i) => log(addDays(T, -7 + i), over));
const alerts = (l: SymptomLog[]) => evaluateAlerts(l, T);
const ids = (l: SymptomLog[]) => alerts(l).map((a) => a.id);

describe("alert gaps found in the audit", () => {
  it("tendon and infection signs are urgent", () => {
    const a = alerts([...week(), log(T, { tendonSigns: true, infectionSigns: true })]);
    expect(a.filter((x) => x.level === "urgent").map((x) => x.id)).toEqual(["tendon", "infection"]);
  });
  it("a blank entry the next day does not silence an urgent sign", () => {
    const base = week().slice(0, 6);
    expect(ids([...base, log(addDays(T, -1), { numbness: true, tendonSigns: true }), log(T)])).toEqual(expect.arrayContaining(["neuro", "tendon"]));
  });
  it("swelling going from moderate to severe is flagged", () => {
    expect(ids([...week({ swelling: 2 }), log(T, { swelling: 3 })])).toContain("rapid-swelling");
  });
  it("pain far above the usual level is flagged even without an exercise jump", () => {
    expect(ids([...week(), log(T, { painBefore: 8, painAfter: 8 })])).toContain("pain-above-usual");
  });
  it("months-old entries do not count as recent high pain", () => {
    expect(ids([log("2026-08-01", { painAfter: 7 }), log("2026-08-02", { painAfter: 7 }), log(T, { painBefore: 6, painAfter: 6 })])).not.toContain("pain-elevated");
  });
  it("sample entries never influence alerts once real data exists", () => {
    expect(ids([...week({ sample: true, numbness: true }), log(T, { numbness: true })])).toContain("neuro");
  });
});

describe("data integrity", () => {
  let db: HandRecoveryDB;
  beforeEach(() => { db = new HandRecoveryDB(`audit-${Math.random()}`); });
  it("a real entry on a sample day does not inherit invented values", async () => {
    await loadSampleData("2026-12-21", db);
    const d = (await db.symptoms.toArray())[0].date;
    await upsertSymptom(d, { painBefore: 7 }, db);
    const rec = await db.symptoms.where("date").equals(d).first();
    expect(rec).toMatchObject({ painBefore: 7, painAfter: null, swelling: null, fingerStiffness: null });
  });
  it("rejects a backup with no tables", () => {
    expect(validateBackup({ format: "handrecovery-backup", version: 1, kv: [], tables: null })).toBe(false);
  });
  it("a wrist-only measurement is not read as lost thumb reach", () => {
    const none = { index: null, middle: null, ring: null, little: null };
    const m = (date: string, p: Partial<Measurement>): Measurement => ({ date, hand: "left", fist: null, tipToPalm: none, thumbOpposition: { index: false, middle: false, ring: false, little: false }, individualFingerMovement: null, fingerStiffness: null, wristFlexion: null, wristExtension: null, radialDeviation: null, ulnarDeviation: null, pronation: null, supination: null, measuredBy: "self", method: "estimate", notes: "", ...p });
    const c = compareMeasurements([m("2026-12-01", { fist: "partial", thumbOpposition: { index: true, middle: true, ring: true, little: false } }), m("2026-12-08", { wristFlexion: 40 })]);
    expect(c.find((x) => x.metric.key === "thumbReach")).toMatchObject({ latest: 3, direction: null });
  });
  it("days before the first record are not counted as missed sessions", () => {
    const s = periodStats("2026-12-14", T, [], [log(addDays(T, -1)), log(T)], DEFAULT_ROUTINE);
    expect(s.sessionsPlanned).toBe(4);
    expect(periodStats("2026-12-14", T, [], [], DEFAULT_ROUTINE).consistency).toBeNull();
  });
});

describe("session counting", () => {
  it("a session with every exercise skipped is not counted as done", () => {
    const item = { exerciseId: "wrist-flexion", plannedSets: 1, plannedReps: 5, setsDone: 0, repsDone: 0, skipped: true, discomfort: false };
    const ses = { date: T, startedAt: "", endedAt: "", slot: 0, items: [item], painBefore: null, painAfter: null, reducedLoad: false, stoppedEarly: false, stopReason: "", notes: "" };
    expect(periodStats(T, T, [ses], [], DEFAULT_ROUTINE).sessionsDone).toBe(0);
    expect(periodStats(T, T, [{ ...ses, items: [{ ...item, skipped: false, setsDone: 1, repsDone: 5 }] }], [], DEFAULT_ROUTINE).sessionsDone).toBe(1);
  });
});

describe("calendar export", () => {
  it("starts on a selected weekday and warns ahead of appointments", () => {
    const now = new Date();
    const other = (now.getDay() + 3) % 7;
    const ics = buildICS(DEFAULT_REMINDERS, { ...DEFAULT_ROUTINE, days: [other] }, [{ id: 1, date: "2099-01-05", time: "10:00", clinician: "X", kind: "", location: "", notes: "" }], (en) => en);
    const d = /UID:session-1@[\s\S]*?DTSTART:(\d{4})(\d\d)(\d\d)T/.exec(ics)!;
    expect(new Date(+d[1], +d[2] - 1, +d[3]).getDay()).toBe(other);
    expect(ics).toContain("TRIGGER:-PT24H");
  });
});

describe("French wording", () => {
  it("never uses 'droit(e)' for a straight hand, fist or finger position", () => {
    for (const e of EXERCISES.filter((x) => x.category === "finger")) expect(JSON.stringify([e.name.fr, e.steps.map((s) => s.fr)])).not.toMatch(/(main|poing|position) droite?/i);
  });
  it("translates fist results", () => expect(fistLabel("partial", "fr")).toBe("partiel"));
});
