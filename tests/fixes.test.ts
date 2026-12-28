import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateAlerts } from "@/lib/alerts";
import { exportBackup, importBackup, sessionsCSV } from "@/lib/backup";
import { addDays, localTime, todayISO } from "@/lib/dates";
import { HandRecoveryDB, ensureInitialised, getKV, markHandled, upsertSymptom } from "@/lib/db";
import { DEFAULT_CLEARANCE, DEFAULT_PROFILE, DEFAULT_REMINDERS, DEFAULT_ROUTINE } from "@/lib/defaults";
import { getExercise } from "@/lib/exercises";
import { generateReportPDF } from "@/lib/pdf";
import { computeDueReminders } from "@/lib/reminders";
import { buildReport, type ReportInput } from "@/lib/report";
import { exerciseLock } from "@/lib/safety";
import { closestSlot } from "@/lib/sessions";
import { compareMeasurements, thumbReachCount } from "@/lib/stats";
import type { Measurement, SessionLog, SymptomLog } from "@/lib/types";

const T = "2026-12-20";
const day = (date: string, p: Partial<SymptomLog> = {}): SymptomLog => ({ date, painBefore: null, painAfter: null, painMorning: null, swelling: null, fingerStiffness: null, wristStiffness: null, touchSensitivity: null, colourChange: false, temperatureChange: false, numbness: false, weakness: false, tolerance: null, comments: "", ...p });
const ses = (date: string, painBefore: number, painAfter: number, p: Partial<SessionLog> = {}): SessionLog => ({ date, startedAt: "", endedAt: "", slot: 0, items: [{ exerciseId: "tendon-gliding", plannedSets: 1, plannedReps: 3, setsDone: 1, repsDone: 3, skipped: false, discomfort: false }], painBefore, painAfter, reducedLoad: false, stoppedEarly: false, stopReason: "", notes: "", ...p });
const none = { index: false, middle: false, ring: false, little: false };
const meas = (date: string, p: Partial<Measurement> = {}): Measurement => ({ date, hand: "left", fist: null, tipToPalm: { index: null, middle: null, ring: null, little: null }, thumbOpposition: none, individualFingerMovement: null, fingerStiffness: null, wristFlexion: null, wristExtension: null, radialDeviation: null, ulnarDeviation: null, pronation: null, supination: null, measuredBy: "self", method: "estimate", notes: "", ...p });
const ids = (logs: SymptomLog[], today: string, s: SessionLog[] = []) => evaluateAlerts(logs, today, s).map((a) => a.id);
const at = (h: number, m: number) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
const en = (x: string) => x;

describe("a pain rise is not cleared by a morning entry", () => {
  const logs = [day(T, { painBefore: 3, painAfter: 7 })];
  const s = [ses(T, 3, 7)];
  const next = addDays(T, 1);
  it("stays the next morning, with its own date", () => {
    const a = evaluateAlerts([...logs, day(next, { painMorning: 4 })], next, s).find((x) => x.id === "pain-jump");
    expect(a).toMatchObject({ date: T });
  });
  it("goes after a calmer session", () => expect(ids([...logs, day(next, { painBefore: 3, painAfter: 4 })], next, [...s, ses(next, 3, 4)])).not.toContain("pain-jump"));
  it("goes after 3 days", () => expect(ids([...logs, day(addDays(T, 3), { painMorning: 2 })], addDays(T, 3), s)).not.toContain("pain-jump"));
});

describe("tendon and infection warnings stay until a clinician was told", () => {
  const sign = day(T, { tendonSigns: true, infectionSigns: true });
  it("never expire, with or without newer entries", () => {
    expect(ids([sign], addDays(T, 40))).toEqual(["tendon", "infection"]);
    expect(ids([sign, day(addDays(T, 20), { painBefore: 2 })], addDays(T, 20))).toEqual(["tendon", "infection"]);
  });
  it("are cleared one by one, and a new sign warns again", async () => {
    const db = new HandRecoveryDB("handled");
    const { date: _, ...signs } = sign;
    await upsertSymptom(T, signs, db);
    await markHandled("tendon", T, db);
    expect(ids(await db.symptoms.toArray(), T)).toEqual(["infection"]);
    await upsertSymptom(addDays(T, 9), { tendonSigns: true }, db);
    expect(ids(await db.symptoms.toArray(), addDays(T, 9))).toEqual(["tendon", "infection"]);
  });
});

it("strength exercises lock again when movement is withdrawn", () => {
  const c = { ...DEFAULT_CLEARANCE, movementAuthorised: true, fractureHealingConfirmed: true, resistanceApproved: true, permittedResistanceExercises: ["str-grip"], maxLoadKg: 1 };
  expect(exerciseLock(getExercise("str-grip")!, c).locked).toBe(false);
  expect(exerciseLock(getExercise("str-grip")!, { ...c, movementAuthorised: false }).locked).toBe(true);
});

describe("the report", () => {
  const nine = new Date(2026, 11, 20, 9, 0).toISOString();
  const input = (p: Partial<ReportInput> = {}): ReportInput => ({ from: addDays(T, -6), to: T, lang: "fr", profile: DEFAULT_PROFILE, clearance: DEFAULT_CLEARANCE, routine: DEFAULT_ROUTINE, symptoms: [day(addDays(T, -1), { painBefore: 2, painAfter: 4 }), day(T, { painBefore: 2, painAfter: 5, tolerance: "good" })], sessions: [ses(T, 2, 5, { startedAt: nine, stoppedEarly: true, stopReason: "pain" })], measurements: [], strength: [], questions: [], ...p });
  const raw = (i: ReportInput) => generateReportPDF(buildReport(i)).output();
  it("shows the phone's time and French words", () => {
    const out = raw(input());
    expect(localTime(nine)).toBe("09:00");
    expect(out).toContain("(09:00)");
    expect(out).toContain("douleur");
    expect(out).toContain("(bonne)");
    expect(out).not.toMatch(/\((good|arr.t.e: pain)\)/);
    expect(sessionsCSV(input().sessions).split("\r\n")[1]).toContain("2026-12-20,09:00");
  });
  it("is dated today on the phone, even late in the evening", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 20, 23, 30));
    expect(raw(input())).toMatch(/20 d.c\. 2026 avec HandRecovery/);
    vi.setSystemTime(new Date(2026, 11, 20, 0, 30));
    expect(raw(input())).toMatch(/20 d.c\. 2026 avec HandRecovery/);
    vi.useRealTimers();
  });
  it("the pain chart key uses the colours of its lines", () => {
    const out = raw(input());
    const fills = [...out.matchAll(/([\d.]+ [\d.]+ [\d.]+) rg\n[\d. -]+ re\nf/g)].map((m) => m[1]);
    const lines = new Set([...out.matchAll(/([\d.]+ [\d.]+ [\d.]+) RG/g)].map((m) => m[1]));
    expect(fills.slice(-2).every((c) => lines.has(c))).toBe(true);
  });
  it("a fist left blank is not reported as a change", () => {
    const r = buildReport(input({ measurements: [meas(addDays(T, -20), { wristFlexion: 20 }), meas(T, { fist: "partial" })] }));
    expect(r.functional.join()).not.toContain("Poing");
  });
});

describe("thumb reach", () => {
  const three = meas("2026-12-01", { fist: "partial", thumbOpposition: { index: true, middle: true, ring: true, little: false } });
  const reach = (...l: Measurement[]) => compareMeasurements(l).find((c) => c.metric.key === "thumbReach")!;
  it("left blank is not a decline", () => expect(reach(three, meas("2026-12-08", { fist: "partial" }))).toMatchObject({ latest: 3, direction: null }));
  it("checked and reaching none is one", () => {
    expect(thumbReachCount(meas(T, { thumbChecked: true }))).toBe(0);
    expect(reach(three, meas("2026-12-08", { thumbChecked: true }))).toMatchObject({ latest: 0, direction: "worse" });
  });
});

describe("which session was it", () => {
  const times = ["09:00", "18:00"];
  it("an evening session after a missed morning is the evening one", () => expect(closestSlot(times, [], at(17, 40))).toBe(1));
  it("then nothing reminds of it again", () => {
    const done = [ses(todayISO(), 1, 1, { slot: closestSlot(times, [], at(17, 40)), startedAt: at(17, 40).toISOString() })];
    expect(computeDueReminders(at(18, 5), { ...DEFAULT_REMINDERS, enabled: true, weeklyMeasurement: { ...DEFAULT_REMINDERS.weeklyMeasurement, enabled: false } }, DEFAULT_ROUTINE, done, [], [], en)).toHaveLength(0);
  });
  it("is an extra one when all are done", () => expect(closestSlot(times, [0, 1], at(20, 0))).toBe(-1));
});

describe("reminders", () => {
  const on = { ...DEFAULT_REMINDERS, enabled: true, weeklyMeasurement: { ...DEFAULT_REMINDERS.weeklyMeasurement, enabled: false } };
  it("an appointment comes before a session due at the same moment", () => {
    const appt = { id: 1, date: addDays(todayISO(), 1), time: "18:00", clinician: "", kind: "", location: "", notes: "" };
    const due = computeDueReminders(at(18, 5), on, DEFAULT_ROUTINE, [], [], [appt], en);
    expect(due.map((d) => d.key.split(":")[0])).toEqual(["appt", todayISO()]);
  });
  it("the assessment is due every 28 days even with weekly measurements", () => {
    const weekly = [0, 1, 2, 3, 4, 5].map((w) => meas(addDays(todayISO(), -7 * w)));
    const due = (since: string) => computeDueReminders(at(10, 5), { ...on, assessment: { enabled: true, everyDays: 28, time: "10:00", since } }, { ...DEFAULT_ROUTINE, days: [] }, [], weekly, [], en).length;
    expect(due(addDays(todayISO(), -28))).toBe(1);
    expect(due(addDays(todayISO(), -27))).toBe(0);
  });
});

describe("stored data", () => {
  let db: HandRecoveryDB;
  let n = 0;
  const file = (title: string) => ({ category: "xray" as const, title, date: T, notes: "", fileName: `${title}.pdf`, mime: "", blob: new Blob([title]), createdAt: title });
  const texts = async () => Promise.all((await db.documents.toArray()).map(async (d) => [d.title, d.blob && (await d.blob.text())]));
  beforeEach(async () => {
    db = new HandRecoveryDB(`fixes-${n++}`);
    await ensureInitialised("fr", db);
    await db.media.add({ date: T, kind: "photo", view: "", mime: "", blob: new Blob(["photo"]), note: "" });
    await db.documents.add(file("a"));
  });
  it("restoring a backup without files keeps the photos and files of this phone", async () => {
    const backup = JSON.parse(JSON.stringify(await exportBackup(false, db)));
    await db.documents.add(file("b"));
    await importBackup(backup, db);
    expect(await db.media.count()).toBe(1);
    expect(await texts()).toEqual([["a", "a"], ["b", "b"]]);
  });
  it("restoring a backup with files replaces them", async () => {
    const backup = JSON.parse(JSON.stringify(await exportBackup(true, db)));
    await db.documents.add(file("b"));
    await db.media.clear();
    await importBackup(backup, db);
    expect(await db.media.count()).toBe(1);
    expect(await texts()).toEqual([["a", "a"]]);
  });
  it("made-up examples of older versions are removed once, real entries are kept", async () => {
    await db.symptoms.bulkAdd([day(T, { painBefore: 3 }), { ...day(addDays(T, 1)), sample: true } as SymptomLog]);
    await db.sessions.add({ ...ses(T, 1, 1), sample: true } as SessionLog);
    await db.kv.put({ key: "meta", value: { ...(await getKV("meta", db)), schema: 2 } });
    await ensureInitialised("fr", db);
    expect((await db.symptoms.toArray()).map((s) => s.date)).toEqual([T]);
    expect(await db.sessions.count()).toBe(0);
    expect((await getKV("meta", db)).schema).toBe(3);
  });
});
