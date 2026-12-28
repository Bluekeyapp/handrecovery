import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { backupDue, exportBackup, importBackup, sessionsCSV, validateBackup } from "@/lib/backup";
import { addDays, localTime } from "@/lib/dates";
import { HandRecoveryDB, KV_DEFAULTS, ensureInitialised, getKV, startProfile } from "@/lib/db";
import { DEFAULT_REMINDERS, DEFAULT_ROUTINE, defaultRoutineItem } from "@/lib/defaults";
import { EXERCISES, SDRC_STEPS, getExercise } from "@/lib/exercises";
import { nextExercises, planMinutes } from "@/lib/plan";
import { buildSchedule } from "@/lib/push";
import { buildICS, resizeSessionTimes, sessionReminders } from "@/lib/reminders";
import { closestSlot, deleteSession, saveSession, updateSession } from "@/lib/sessions";
import { forHand } from "@/lib/side";
import type { Reminders, Routine, SessionLog } from "@/lib/types";

const T = "2026-12-20";
const ses = (p: Partial<SessionLog> = {}): SessionLog => ({ date: T, startedAt: "", endedAt: "", slot: 0, items: [{ exerciseId: "tendon-gliding", plannedSets: 1, plannedReps: 3, setsDone: 1, repsDone: 3, skipped: false }], reducedLoad: false, stoppedEarly: false, notes: "", ...p });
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
  const on: Reminders = { ...DEFAULT_REMINDERS, enabled: true };
  const now = new Date(2026, 11, 20, 12, 0);
  const plan = (sessions: SessionLog[], active: Date | null = null) => buildSchedule(on, routine, sessions, now, active, "America/Martinique");
  const start = (h: number, m: number) => new Date(2026, 11, 20, h, m).toISOString();
  it("the service gets the schedule and nothing else", () => {
    expect(plan([])).toEqual({ times: ["07:30", "13:00", "20:00"], enabled: [true, true, true], days: routine.days, tz: "America/Martinique", doneDate: T, doneSlots: [] });
  });
  it("a finished session needs no reminder, an extra one stands for those before it", () => {
    expect(plan([ses({ slot: 1 }), ses({ slot: 2, date: "2026-12-19" })]).doneSlots).toEqual([1]);
    expect(plan([ses({ slot: -1, startedAt: start(12, 30) })]).doneSlots).toEqual([0, 1]);
    expect(plan([ses({ slot: -1, startedAt: start(11, 30) })]).doneSlots).toEqual([0]);
  });
  it("neither does the one under way", () => {
    expect(plan([], new Date(2026, 11, 20, 12, 50)).doneSlots).toEqual([1]);
    expect(plan([], new Date(2026, 11, 19, 12, 50)).doneSlots).toEqual([]);
  });
  it("follows the sessions turned off", () => expect(buildSchedule({ ...on, sessions: [true, false, true] }, routine, [], now, null, "UTC").enabled).toEqual([true, false, true]));
  it("the calendar has every session at its time, on a chosen day", () => {
    const other = (new Date().getDay() + 3) % 7;
    const ics = buildICS(on, { ...routine, days: [other] });
    for (const h of ["T073000", "T130000", "T200000"]) expect(ics).toContain(h);
    const d = /UID:session-1@[\s\S]*?DTSTART:(\d{4})(\d\d)(\d\d)T/.exec(ics)!;
    expect(new Date(+d[1], +d[2] - 1, +d[3]).getDay()).toBe(other);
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

describe("what the next session holds", () => {
  const ids = (r: Routine, s: SessionLog[], today?: string) => nextExercises(r, s, today).map((i) => i.exerciseId);
  const did = (list: string[], n: number, reached = list.length): SessionLog => ses({ startedAt: `2026-12-10T${String(8 + n).padStart(2, "0")}:00:00.000Z`, date: "2026-12-10", items: list.map((exerciseId, k) => ({ exerciseId, plannedSets: 1, plannedReps: 3, setsDone: 0, repsDone: k < reached ? 3 : 0, skipped: false })) });
  const run = (r: Routine, times: number) => { const log: SessionLog[] = []; for (let n = 0; n < times; n++) log.push(did(ids(r, log), n)); return log; };
  const CORE = ["tendon-gliding", "thumb-opposition", "wrist-flexion", "wrist-extension", "pronation", "supination"];
  it("is short: the base, the SDRC step and one more", () => {
    expect(ids(DEFAULT_ROUTINE, []).slice(0, 7)).toEqual([...CORE, "laterality"]);
    expect(ids(DEFAULT_ROUTINE, [])).toHaveLength(8);
    expect(planMinutes(nextExercises(DEFAULT_ROUTINE, []))).toBeLessThanOrEqual(15);
  });
  it("the base is in every session, and all the others come in turn", () => {
    const log = run(DEFAULT_ROUTINE, 16);
    for (const s of log) expect(s.items.map((i) => i.exerciseId)).toEqual(expect.arrayContaining(CORE));
    const extras = log.map((s) => s.items.at(-1)!.exerciseId);
    const later = EXERCISES.filter((e) => e.category !== "strength" && !CORE.includes(e.id) && !SDRC_STEPS.includes(e.id)).map((e) => e.id);
    expect([...new Set(extras)].sort()).toEqual(later.sort());
    extras.slice(1).forEach((x, n) => expect(x).not.toBe(extras[n]));
  });
  it("motor imagery follows its steps and never mixes them", () => {
    ([1, 2, 3] as const).forEach((sdrcStep) => {
      for (const extras of [1, -1]) {
        const seen = new Set(run({ ...DEFAULT_ROUTINE, sdrcStep, extras }, 6).flatMap((s) => s.items.map((i) => i.exerciseId)));
        expect(SDRC_STEPS.filter((x) => seen.has(x))).toEqual([SDRC_STEPS[sdrcStep - 1]]);
      }
    });
  });
  it("starts with what the last session did not reach", () => {
    const first = ids(DEFAULT_ROUTINE, []);
    expect(ids(DEFAULT_ROUTINE, [did(first, 0, 2)]).slice(0, 4)).toEqual(CORE.slice(2));
  });
  it("strength comes last, and every other day", () => {
    const r = { ...DEFAULT_ROUTINE, extras: 4, items: [...DEFAULT_ROUTINE.items, defaultRoutineItem("str-grip")] };
    const first = ids(r, [], "2026-12-10");
    expect(first.at(-1)).toBe("str-grip");
    const log = [did(first, 0)];
    expect(ids(r, log, "2026-12-11")).not.toContain("str-grip");
    expect(ids(r, log, "2026-12-12")).toContain("str-grip");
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

describe("exports", () => {
  it("are in French, with the phone's time and safe commas", () => {
    const nine = new Date(2026, 11, 20, 9, 0).toISOString();
    expect(localTime(nine)).toBe("09:00");
    const [head, row] = sessionsCSV([ses({ startedAt: nine, notes: 'dit "aïe", puis repos' })]).split("\r\n");
    expect(head).toContain("répétitions faites");
    expect(row).toContain("2026-12-20,09:00");
    expect(row).toContain("Glissement des tendons");
    expect(row).toContain('"dit ""aïe"", puis repos"');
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
  const file = (title: string) => ({ category: "xray", title, date: T, notes: "", fileName: `${title}.pdf`, mime: "", blob: new Blob([title]), createdAt: title });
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
  it("what older versions stored (pain, questions, appointments, measurements, clearance, profile) stays, and is in the backups", async () => {
    await db.symptoms.add({ date: T, painBefore: 3 });
    await db.questions.add({ text: "?", order: 0 });
    await db.appointments.add({ date: T, time: "10:00" });
    await db.measurements.add({ date: T, wristFlexion: 40 });
    await db.kv.put({ key: "clearance", value: { restrictions: "r" } });
    await db.kv.put({ key: "profile", value: { hand: "left", displayName: "A", diagnosis: "d" } });
    await startProfile("left", db);
    await ensureInitialised(db);
    const backup = await copy(false);
    const other = new HandRecoveryDB(`app-other-${n}`);
    await importBackup(backup, other);
    expect(await other.symptoms.toArray()).toMatchObject([{ painBefore: 3 }]);
    expect(await other.questions.count()).toBe(1);
    expect(await other.appointments.count()).toBe(1);
    expect(await other.measurements.toArray()).toMatchObject([{ wristFlexion: 40 }]);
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
  it("an older routine gets the missing exercises once, but no strength, and keeps its doses", async () => {
    const old = { ...DEFAULT_ROUTINE, perSession: 8, sessionsPerDay: 2, sessionTimes: ["09:00", "18:00"], items: [{ ...defaultRoutineItem("wrist-flexion"), reps: 12 }, defaultRoutineItem("pronation", false)] };
    await db.kv.put({ key: "routine", value: old });
    await db.kv.put({ key: "meta", value: { ...(await getKV("meta", db)), schema: 3 } });
    await ensureInitialised(db);
    const r = await getKV("routine", db);
    expect(r.items).toHaveLength(20);
    expect(r.items[0]).toMatchObject({ exerciseId: "wrist-flexion", reps: 12 });
    expect(r.items.every((i) => i.enabled && getExercise(i.exerciseId)!.category !== "strength")).toBe(true);
    expect(r).toMatchObject({ extras: 1, sdrcStep: 1, sessionsPerDay: 3, sessionTimes: ["09:00", "14:00", "18:00"] });
    expect(r).not.toHaveProperty("perSession");
    expect(r.items.filter((i) => i.core)).toHaveLength(6);
    await db.kv.put({ key: "routine", value: { ...r, items: r.items.slice(0, 2) } });
    await ensureInitialised(db);
    expect((await getKV("routine", db)).items).toHaveLength(2);
  });
  it("rejects a file that is not a backup", () => expect(validateBackup({ format: "handrecovery-backup", version: 1, kv: [], tables: null })).toBe(false));
});
