import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { evaluateAlerts } from "@/lib/alerts";
import { addDays } from "@/lib/dates";
import { DEFAULT_CLEARANCE, DEFAULT_REMINDERS, DEFAULT_ROUTINE } from "@/lib/defaults";
import { HandRecoveryDB, KV_DEFAULTS, ensureInitialised, getKV, setKV, startProfile } from "@/lib/db";
import { backupDue, exportBackup, importBackup } from "@/lib/backup";
import { buildICS, computeDueReminders, resizeSessionTimes, sessionReminders } from "@/lib/reminders";
import { exerciseLock } from "@/lib/safety";
import { EXERCISES } from "@/lib/exercises";
import { deleteSession, saveSession, updateSession } from "@/lib/sessions";
import { forHand } from "@/lib/side";
import { compareMeasurements } from "@/lib/stats";
import type { Measurement, Reminders, SessionLog, SymptomLog } from "@/lib/types";

const T = "2026-12-20";
const day = (date: string, p: Partial<SymptomLog> = {}): SymptomLog => ({ date, painBefore: null, painAfter: null, painMorning: null, swelling: null, fingerStiffness: null, wristStiffness: null, touchSensitivity: null, colourChange: false, temperatureChange: false, numbness: false, weakness: false, tolerance: null, comments: "", ...p });
const ses = (painBefore: number | null, painAfter: number | null, p: Partial<SessionLog> = {}): SessionLog => ({ date: T, startedAt: `${T}T09:00:00.000Z`, endedAt: `${T}T09:20:00.000Z`, slot: 0, items: [], painBefore, painAfter, reducedLoad: false, stoppedEarly: false, stopReason: "", notes: "", ...p });
const week = Array.from({ length: 6 }, (_, i) => day(addDays(T, -8 + i), { painBefore: 3, painAfter: 3, swelling: 0 }));
const find = (id: string, logs: SymptomLog[], s: SessionLog[] = [], today = T) => evaluateAlerts(logs, today, s).find((a) => a.id === id);

describe("1. serious warnings stay", () => {
  it("severe pain and swelling survive the next day's calm entry, with their own date", () => {
    const logs = [...week, day(addDays(T, -1), { painAfter: 9, swelling: 3 }), day(T, { painBefore: 3, painAfter: 3 })];
    expect(find("severe-pain", logs)).toMatchObject({ level: "urgent", date: addDays(T, -1) });
    expect(find("rapid-swelling", logs)).toMatchObject({ level: "urgent", date: addDays(T, -1) });
  });
  it("sees severe pain before an evening session, which the daily entry does not hold", () => {
    expect(find("severe-pain", [...week, day(T, { painBefore: 2, painAfter: 4 })], [ses(2, 3), ses(9, 4)])).toBeTruthy();
  });
  it("does clear after 3 days", () => {
    expect(find("severe-pain", [...week, day(addDays(T, -3), { painAfter: 9 }), day(T, { painAfter: 3 })])).toBeUndefined();
  });
});

describe("2. pain rise is per session", () => {
  const merged = day(T, { painBefore: 2, painAfter: 5 });
  it("two calm sessions do not look like a jump", () => expect(find("pain-jump", [...week, merged], [ses(2, 3), ses(5, 5)])).toBeUndefined());
  it("a real jump in one session is still reported", () => expect(find("pain-jump", [...week, day(T, { painBefore: 5, painAfter: 6 })], [ses(5, 5), ses(2, 6)])?.title.en).toContain("4 points"));
  it("a higher value typed by hand still counts", () => expect(find("pain-jump", [...week, day(T, { painBefore: 2, painAfter: 8 })], [ses(2, 3)])).toBeTruthy());
});

describe("3. blank start", () => {
  it("every exercise is locked until movement is authorised", () => {
    expect(EXERCISES.every((e) => exerciseLock(e, DEFAULT_CLEARANCE).locked)).toBe(true);
  });
  it("texts follow the hand, but left/right training keeps both sides", () => {
    expect(forHand("Cachez la main gauche derrière le miroir, bougez la main droite.", "right")).toBe("Cachez la main droite derrière le miroir, bougez la main gauche.");
    expect(forHand("Asseyez-vous droit, coude plié. Sit upright.", "right")).toBe("Asseyez-vous droit, coude plié. Sit upright.");
    expect(forHand("Touchez Gauche ou Droite", "right")).toBe("Touchez Gauche ou Droite");
    expect(forHand("main gauche", "left")).toBe("main gauche");
  });
  it("no exercise text for a right hand still mixes up the sides", () => {
    for (const e of EXERCISES.filter((x) => x.id === "mirror-therapy")) {
      const fr = forHand(e.objective.fr, "right");
      expect(fr).toMatch(/reflet de la main gauche/);
    }
  });
});

describe("4. reminders follow the routine", () => {
  const routine = { ...DEFAULT_ROUTINE, sessionsPerDay: 3, sessionTimes: ["07:30", "13:00", "20:00"] };
  const on: Reminders = { ...DEFAULT_REMINDERS, enabled: true, weeklyMeasurement: { ...DEFAULT_REMINDERS.weeklyMeasurement, enabled: false } };
  const at = (h: number, m: number) => new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate(), h, m);
  const t = (en: string) => en;
  it("fires at the session time and not at the old one", () => {
    expect(computeDueReminders(at(7, 35), on, routine, [], [], [], t)).toHaveLength(1);
    expect(computeDueReminders(at(9, 5), on, routine, [], [], [], t)).toHaveLength(0);
  });
  it("skips a session already done, but not the next one", () => {
    const done = [ses(1, 1, { slot: 0, startedAt: at(12, 30).toISOString() })];
    expect(computeDueReminders(at(7, 35), on, routine, done, [], [], t)).toHaveLength(0);
    expect(computeDueReminders(at(13, 5), on, routine, done, [], [], t)).toHaveLength(1);
  });
  it("the calendar has every session at its time", () => {
    const ics = buildICS(on, routine, [], t);
    for (const h of ["T073000", "T130000", "T200000"]) expect(ics).toContain(h);
    expect(ics).not.toContain("T090000");
  });
  it("an added session never shares another one's time", () => {
    expect(resizeSessionTimes(["07:30", "18:00"], 3)).toEqual(["07:30", "09:00", "18:00"]);
    expect(new Set(resizeSessionTimes(["09:00"], 4)).size).toBe(4);
    expect(resizeSessionTimes(["07:30", "18:00"], 1)).toEqual(["07:30"]);
  });
  it("keeps a reminder that was turned off in an older version", () => {
    const old: Reminders = { ...on, morning: { enabled: true, time: "09:00" }, afternoon: { enabled: false, time: "14:00" }, evening: { enabled: false, time: "18:00" } };
    expect(sessionReminders(old, routine).map((s) => s.enabled)).toEqual([true, true, false]);
  });
});

describe("5. like is compared with like", () => {
  const none = { index: null, middle: null, ring: null, little: null };
  const m = (date: string, wristFlexion: number, method: Measurement["method"], hand: Measurement["hand"] = "left"): Measurement => ({ date, hand, fist: null, tipToPalm: none, thumbOpposition: { index: false, middle: false, ring: false, little: false }, individualFingerMovement: null, fingerStiffness: null, wristFlexion, wristExtension: null, radialDeviation: null, ulnarDeviation: null, pronation: null, supination: null, measuredBy: "self", method, notes: "" });
  const flex = (...l: Measurement[]) => compareMeasurements(l).find((c) => c.metric.key === "wristFlexion")!;
  it("an estimate then a goniometer is not progress", () => expect(flex(m("2026-12-01", 30, "estimate"), m("2026-12-08", 60, "goniometer"))).toMatchObject({ direction: null, notComparable: true, latest: 60 }));
  it("compares with the first reading taken the same way", () => expect(flex(m("2026-12-01", 30, "estimate"), m("2026-12-02", 40, "goniometer"), m("2026-12-08", 50, "goniometer"))).toMatchObject({ first: 40, delta: 10, direction: "better" }));
  it("needs a bigger change for an estimate", () => {
    expect(flex(m("2026-12-01", 30, "estimate"), m("2026-12-08", 38, "estimate")).direction).toBe("same");
    expect(flex(m("2026-12-01", 30, "goniometer"), m("2026-12-08", 38, "goniometer")).direction).toBe("better");
  });
  it("never compares two different hands", () => expect(flex(m("2026-12-01", 30, "goniometer", "right"), m("2026-12-08", 60, "goniometer")).direction).toBeNull());
});

describe("6. backup reminder", () => {
  const meta = KV_DEFAULTS.meta;
  const at = (d: string) => new Date(`${d}T12:00:00`).toISOString();
  it("waits for real entries, then reminds, and respects a pause", () => {
    expect(backupDue(meta, [], T)).toBe(false);
    expect(backupDue(meta, [T], T)).toBe(false);
    expect(backupDue(meta, [addDays(T, -3), T], T)).toBe(true);
    expect(backupDue({ ...meta, backupSnoozedUntil: addDays(T, 1) }, [addDays(T, -9)], T)).toBe(false);
  });
  it("comes back 14 days after a backup only if something was added", () => {
    const old = { ...meta, lastBackupAt: at(addDays(T, -14)) };
    expect(backupDue(old, [addDays(T, -30), addDays(T, -2)], T)).toBe(true);
    expect(backupDue(old, [addDays(T, -30)], T)).toBe(false);
    expect(backupDue({ ...meta, lastBackupAt: at(addDays(T, -5)) }, [T], T)).toBe(false);
  });
});

describe("with a database", () => {
  let db: HandRecoveryDB;
  let n = 0;
  beforeEach(async () => {
    db = new HandRecoveryDB(`seven-${n++}`);
    await ensureInitialised("fr", db);
  });
  const today = () => db.symptoms.where("date").equals(T).first();

  it("3. an existing profile, or an old backup, is restored untouched and still counts as the left hand", async () => {
    const file = await exportBackup(false, db);
    const kv = file.kv.map((r) => (r.key === "profile" ? { key: "profile", value: { displayName: "A", primaryInjury: "mine", surgeryDate: "2026-01-15" } } : r.key === "clearance" ? { key: "clearance", value: { ...DEFAULT_CLEARANCE, movementAuthorised: true } } : r.key === "meta" ? { key: "meta", value: { initialisedAt: "x", sampleLoaded: false, disclaimerAcceptedAt: "x", schema: 1 } } : r));
    await importBackup({ ...file, kv }, db);
    expect(await getKV("profile", db)).toMatchObject({ primaryInjury: "mine", surgeryDate: "2026-01-15", hand: "left" });
    expect((await getKV("clearance", db)).movementAuthorised).toBe(true);
    expect(await getKV("meta", db)).toMatchObject({ profileConfirmed: false, disclaimerAcceptedAt: "x", lastBackupAt: file.exportedAt });
  });
  it("3. replacing the profile keeps sessions and drops the borrowed permission", async () => {
    await setKV("clearance", { ...DEFAULT_CLEARANCE, movementAuthorised: true, resistanceApproved: true }, db);
    await saveSession(ses(2, 3), db);
    await startProfile({ hand: "right", movementAuthorised: false, movementAuthorisedBy: "x" }, "fr", db);
    expect(await getKV("clearance", db)).toMatchObject({ movementAuthorised: false, movementAuthorisedBy: "", resistanceApproved: false });
    expect(await db.sessions.count()).toBe(1);
  });
  it("7. correcting a session corrects the daily entry", async () => {
    await saveSession(ses(2, 8), db);
    await saveSession(ses(3, 4, { slot: 1, endedAt: `${T}T18:20:00.000Z` }), db);
    expect(await today()).toMatchObject({ painBefore: 2, painAfter: 8 });
    const first = (await db.sessions.toArray())[0];
    await updateSession({ ...first, painAfter: 3 }, db);
    expect(await today()).toMatchObject({ painBefore: 2, painAfter: 4 });
  });
  it("7. deleting the only session removes the entry it created, but never what was typed by hand", async () => {
    await saveSession(ses(2, 8), db);
    await deleteSession((await db.sessions.toArray())[0], db);
    expect(await db.sessions.count()).toBe(0);
    expect(await today()).toBeUndefined();

    await saveSession(ses(2, 5), db);
    await db.symptoms.update((await today())!.id!, { painAfter: 7, swelling: 2 });
    await deleteSession((await db.sessions.toArray())[0], db);
    expect(await today()).toMatchObject({ painBefore: null, painAfter: 7, swelling: 2 });
  });
});

