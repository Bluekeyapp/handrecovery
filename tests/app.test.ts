import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { backupDue, exportBackup, importBackup, measurementsCSV, sessionsCSV, validateBackup } from "@/lib/backup";
import { addDays, localTime, todayISO } from "@/lib/dates";
import { HandRecoveryDB, KV_DEFAULTS, ensureInitialised, getKV, startProfile } from "@/lib/db";
import { DEFAULT_REMINDERS, DEFAULT_ROUTINE, defaultRoutineItem } from "@/lib/defaults";
import { EXERCISES } from "@/lib/exercises";
import { buildICS, computeDueReminders, resizeSessionTimes, sessionReminders } from "@/lib/reminders";
import { closestSlot, deleteSession, saveSession, updateSession } from "@/lib/sessions";
import { forHand } from "@/lib/side";
import { compareMeasurements, thumbReachCount } from "@/lib/stats";
import type { Measurement, Reminders, SessionLog } from "@/lib/types";

const T = "2026-12-20";
const ses = (p: Partial<SessionLog> = {}): SessionLog => ({ date: T, startedAt: "", endedAt: "", slot: 0, items: [{ exerciseId: "tendon-gliding", plannedSets: 1, plannedReps: 3, setsDone: 1, repsDone: 3, skipped: false }], reducedLoad: false, stoppedEarly: false, notes: "", ...p });
const none = { index: false, middle: false, ring: false, little: false };
const meas = (date: string, p: Partial<Measurement> = {}): Measurement => ({ date, hand: "left", fist: null, tipToPalm: { index: null, middle: null, ring: null, little: null }, thumbOpposition: none, individualFingerMovement: null, fingerStiffness: null, wristFlexion: null, wristExtension: null, radialDeviation: null, ulnarDeviation: null, pronation: null, supination: null, method: "estimate", notes: "", ...p });
const at = (h: number, m: number) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };

describe("exercises", () => {
  it("are all there, complete, and none is locked or needs anyone's agreement", () => {
    const count = (c: string) => EXERCISES.filter((e) => e.category === c).length;
    expect([count("finger"), count("wrist"), count("crps"), count("strength")]).toEqual([8, 6, 6, 8]);
    for (const e of EXERCISES) {
      expect(e.steps.length, e.id).toBeGreaterThan(0);
      expect(e.mistakes.length, e.id).toBeGreaterThan(0);
      expect(defaultRoutineItem(e.id).reps).toBeGreaterThan(0);
      expect(JSON.stringify(e), e.id).not.toMatch(/autoris|chirurgien|clinicien|thérapeute|médecin|douleur|approuv/i);
    }
  });
  it("texts follow the hand, but left/right training keeps both sides", () => {
    expect(forHand("Cachez la main gauche derrière le miroir, bougez la main droite.", "right")).toBe("Cachez la main droite derrière le miroir, bougez la main gauche.");
    expect(forHand("Asseyez-vous droit, coude plié.", "right")).toBe("Asseyez-vous droit, coude plié.");
    expect(forHand("Touchez Gauche ou Droite", "right")).toBe("Touchez Gauche ou Droite");
    expect(forHand("main gauche", "left")).toBe("main gauche");
  });
  it("never uses 'droit(e)' for a straight hand, fist or finger position", () => {
    for (const e of EXERCISES.filter((x) => x.category === "finger")) expect(JSON.stringify([e.name, e.steps])).not.toMatch(/(main|poing|position) droite?/i);
  });
});

describe("reminders", () => {
  const routine = { ...DEFAULT_ROUTINE, sessionsPerDay: 3, sessionTimes: ["07:30", "13:00", "20:00"] };
  const on: Reminders = { ...DEFAULT_REMINDERS, enabled: true, weeklyMeasurement: { ...DEFAULT_REMINDERS.weeklyMeasurement, enabled: false } };
  it("fire at the session time, unless that session is done", () => {
    expect(computeDueReminders(at(7, 35), on, routine, [], [], [])).toHaveLength(1);
    expect(computeDueReminders(at(9, 5), on, routine, [], [], [])).toHaveLength(0);
    const done = [ses({ startedAt: at(12, 30).toISOString() })];
    expect(computeDueReminders(at(7, 35), on, routine, done, [], [])).toHaveLength(0);
    expect(computeDueReminders(at(13, 5), on, routine, done, [], [])).toHaveLength(1);
  });
  it("an appointment comes before a session due at the same moment", () => {
    const appt = { id: 1, date: addDays(todayISO(), 1), time: "18:00", clinician: "", kind: "", location: "", notes: "" };
    expect(computeDueReminders(at(18, 5), on, DEFAULT_ROUTINE, [], [], [appt]).map((d) => d.key.split(":")[0])).toEqual(["appt", todayISO()]);
  });
  it("the calendar has every session at its time, on a chosen day, and warns before appointments", () => {
    const other = (new Date().getDay() + 3) % 7;
    const ics = buildICS(on, { ...routine, days: [other] }, [{ id: 1, date: "2099-01-05", time: "10:00", clinician: "X", kind: "", location: "", notes: "" }]);
    for (const h of ["T073000", "T130000", "T200000"]) expect(ics).toContain(h);
    const d = /UID:session-1@[\s\S]*?DTSTART:(\d{4})(\d\d)(\d\d)T/.exec(ics)!;
    expect(new Date(+d[1], +d[2] - 1, +d[3]).getDay()).toBe(other);
    expect(ics).toContain("TRIGGER:-PT24H");
  });
  it("an added session never shares another one's time, up to six a day", () => {
    expect(resizeSessionTimes(["07:30", "18:00"], 3)).toEqual(["07:30", "09:00", "18:00"]);
    expect(new Set(resizeSessionTimes(["09:00"], 6)).size).toBe(6);
    expect(resizeSessionTimes(["07:30", "18:00"], 1)).toEqual(["07:30"]);
  });
  it("keeps a reminder that was turned off in an older version", () => {
    const old: Reminders = { ...on, morning: { enabled: true, time: "09:00" }, evening: { enabled: false, time: "18:00" } };
    expect(sessionReminders(old, routine).map((s) => s.enabled)).toEqual([true, true, false]);
  });
});

describe("which session was it", () => {
  const times = ["09:00", "18:00"];
  it("the closest one not done yet, or an extra one", () => {
    expect(closestSlot(times, [], at(17, 40))).toBe(1);
    expect(closestSlot(times, [1], at(17, 40))).toBe(0);
    expect(closestSlot(times, [0, 1], at(20, 0))).toBe(-1);
  });
});

describe("measurements", () => {
  const change = (key: string, ...l: Measurement[]) => compareMeasurements(l).find((c) => c.metric.key === key)!;
  const flex = (date: string, wristFlexion: number, method: Measurement["method"], hand: Measurement["hand"] = "left") => meas(date, { wristFlexion, method, hand });
  it("are compared only when taken the same way, on the same hand", () => {
    expect(change("wristFlexion", flex("2026-12-01", 30, "estimate"), flex("2026-12-08", 60, "goniometer"))).toMatchObject({ direction: null, notComparable: true });
    expect(change("wristFlexion", flex("2026-12-01", 30, "estimate"), flex("2026-12-02", 40, "goniometer"), flex("2026-12-08", 50, "goniometer"))).toMatchObject({ first: 40, delta: 10, direction: "better" });
    expect(change("wristFlexion", flex("2026-12-01", 30, "goniometer", "right"), flex("2026-12-08", 60, "goniometer")).direction).toBeNull();
  });
  it("need a bigger change for an estimate", () => {
    expect(change("wristFlexion", flex("2026-12-01", 30, "estimate"), flex("2026-12-08", 38, "estimate")).direction).toBe("same");
    expect(change("wristFlexion", flex("2026-12-01", 30, "goniometer"), flex("2026-12-08", 38, "goniometer")).direction).toBe("better");
  });
  it("a thumb reach left blank is not a decline, a checked one can be", () => {
    const three = meas("2026-12-01", { thumbOpposition: { ...none, index: true, middle: true, ring: true } });
    expect(change("thumbReach", three, meas("2026-12-08", { fist: "partial" }))).toMatchObject({ latest: 3, direction: null });
    expect(thumbReachCount(meas(T, { thumbChecked: true }))).toBe(0);
    expect(change("thumbReach", three, meas("2026-12-08", { thumbChecked: true }))).toMatchObject({ latest: 0, direction: "worse" });
  });
});

describe("exports", () => {
  it("are in French, with the phone's time and safe commas", () => {
    const nine = new Date(2026, 11, 20, 9, 0).toISOString();
    expect(localTime(nine)).toBe("09:00");
    const [head, row] = sessionsCSV([ses({ startedAt: nine, notes: 'dit "aïe", puis repos' })]).split("\r\n");
    expect(head).toContain("répétitions faites");
    expect(row).toContain("2026-12-20,09:00");
    expect(row).toContain("Glissement des tendons");
    expect(row).toContain('"dit ""aïe"", puis repos"');
    expect(measurementsCSV([meas(T, { fist: "partial" })])).toContain("2026-12-20,gauche,partiel");
  });
});

describe("backup reminder", () => {
  const meta = KV_DEFAULTS.meta;
  const noon = (d: string) => new Date(`${d}T12:00:00`).toISOString();
  it("waits for entries, respects a pause, and comes back after 14 days if something was added", () => {
    expect(backupDue(meta, [], T)).toBe(false);
    expect(backupDue(meta, [T], T)).toBe(false);
    expect(backupDue(meta, [addDays(T, -3), T], T)).toBe(true);
    expect(backupDue({ ...meta, backupSnoozedUntil: addDays(T, 1) }, [addDays(T, -9)], T)).toBe(false);
    const old = { ...meta, lastBackupAt: noon(addDays(T, -14)) };
    expect(backupDue(old, [addDays(T, -2)], T)).toBe(true);
    expect(backupDue(old, [addDays(T, -30)], T)).toBe(false);
  });
});

describe("stored data", () => {
  let db: HandRecoveryDB;
  let n = 0;
  const file = (title: string) => ({ category: "xray" as const, title, date: T, notes: "", fileName: `${title}.pdf`, mime: "", blob: new Blob([title]), createdAt: title });
  const texts = async () => Promise.all((await db.documents.toArray()).map(async (d) => [d.title, d.blob && (await d.blob.text())]));
  const copy = async (files: boolean) => JSON.parse(JSON.stringify(await exportBackup(files, db)));
  beforeEach(async () => {
    db = new HandRecoveryDB(`app-${n++}`);
    await ensureInitialised(db);
    await db.media.add({ date: T, kind: "photo", view: "", mime: "", blob: new Blob(["photo"]), note: "" });
    await db.documents.add(file("a"));
  });
  it("starting asks only for the hand, and starting twice changes nothing", async () => {
    await startProfile("right", db);
    await ensureInitialised(db);
    expect(await getKV("profile", db)).toMatchObject({ hand: "right" });
    expect((await getKV("meta", db)).disclaimerAcceptedAt).toBeTruthy();
  });
  it("sessions can be saved, corrected and deleted", async () => {
    await saveSession(ses(), db);
    const [s] = await db.sessions.toArray();
    await updateSession({ ...s, notes: "x" }, db);
    expect((await db.sessions.toArray())[0].notes).toBe("x");
    await deleteSession(s, db);
    expect(await db.sessions.count()).toBe(0);
  });
  it("what older versions stored (pain, questions, clearance, profile) stays, and is in the backups", async () => {
    await db.symptoms.add({ date: T, painBefore: 3 });
    await db.questions.add({ text: "?", order: 0 });
    await db.kv.put({ key: "clearance", value: { restrictions: "r" } });
    await db.kv.put({ key: "profile", value: { hand: "left", displayName: "A", diagnosis: "d" } });
    await startProfile("left", db);
    await ensureInitialised(db);
    const backup = await copy(false);
    const other = new HandRecoveryDB(`app-other-${n}`);
    await importBackup(backup, other);
    expect(await other.symptoms.toArray()).toMatchObject([{ painBefore: 3 }]);
    expect(await other.questions.count()).toBe(1);
    expect((await other.kv.get("clearance"))?.value).toEqual({ restrictions: "r" });
    expect(await getKV("profile", other)).toMatchObject({ displayName: "A", diagnosis: "d" });
  });
  it("restoring a backup without files keeps the photos and files of this phone", async () => {
    const backup = await copy(false);
    await db.documents.add(file("b"));
    await importBackup(backup, db);
    expect(await db.media.count()).toBe(1);
    expect(await texts()).toEqual([["a", "a"], ["b", "b"]]);
  });
  it("restoring a backup with files replaces them", async () => {
    const backup = await copy(true);
    await db.documents.add(file("b"));
    await db.media.clear();
    await importBackup(backup, db);
    expect(await db.media.count()).toBe(1);
    expect(await texts()).toEqual([["a", "a"]]);
  });
  it("made-up examples of older versions are removed once, real entries are kept", async () => {
    await db.symptoms.bulkAdd([{ date: T }, { date: addDays(T, 1), sample: true }]);
    await db.sessions.add({ ...ses(), sample: true } as SessionLog);
    await db.kv.put({ key: "meta", value: { ...(await getKV("meta", db)), schema: 2 } });
    await ensureInitialised(db);
    expect((await db.symptoms.toArray()).map((s) => s.date)).toEqual([T]);
    expect(await db.sessions.count()).toBe(0);
  });
  it("rejects a file that is not a backup", () => expect(validateBackup({ format: "handrecovery-backup", version: 1, kv: [], tables: null })).toBe(false));
});
