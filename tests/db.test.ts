import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { HandRecoveryDB, ensureInitialised, getKV, setKV, upsertSymptom, clearSampleData, startProfile } from "@/lib/db";
import { loadSampleData } from "@/lib/sample";
import { exportBackup, importBackup, symptomsCSV } from "@/lib/backup";

let db: HandRecoveryDB;
let n = 0;
beforeEach(async () => {
  db = new HandRecoveryDB(`test-${n++}`);
  await ensureInitialised("en", db);
});

describe("persistence", () => {
  it("starts empty: no one else's injury, nothing authorised, 9 starter questions", async () => {
    expect(await db.equipment.count()).toBe(0);
    const p = await getKV("profile", db);
    expect([p.accidentDate, p.surgeryDate, p.primaryInjury, p.hardware, p.diagnosis, p.secondaryInjury, p.notes].join("")).toBe("");
    expect(await db.questions.count()).toBe(9);
    const c = await getKV("clearance", db);
    expect(c.fractureHealingConfirmed).toBeNull();
    expect(c.resistanceApproved).toBe(false);
    expect(c.movementAuthorised).toBe(false);
  });
  it("records only what the person answered on the welcome screen", async () => {
    await startProfile({ hand: "right", movementAuthorised: true, movementAuthorisedBy: "Chirurgien" }, "fr", db);
    expect((await getKV("profile", db)).hand).toBe("right");
    expect((await db.questions.toArray())[0].text).toMatch(/consolidée/);
    const c = await getKV("clearance", db);
    expect(c.movementAuthorisedBy).toBe("Chirurgien");
    expect(c.resistanceApproved).toBe(false);
    expect(c.fractureHealingConfirmed).toBeNull();
  });
  it("initialisation is idempotent", async () => {
    await setKV("clearance", { ...(await getKV("clearance", db)), restrictions: "kept" }, db);
    await ensureInitialised("en", db);
    expect((await getKV("clearance", db)).restrictions).toBe("kept");
    expect(await db.questions.count()).toBe(9);
  });
  it("upserts one symptom log per day", async () => {
    await upsertSymptom("2026-12-01", { painBefore: 4 }, db);
    await upsertSymptom("2026-12-01", { painAfter: 5 }, db);
    const all = await db.symptoms.toArray();
    expect(all.length).toBe(1);
    expect(all[0].painBefore).toBe(4);
    expect(all[0].painAfter).toBe(5);
  });
  it("sample data is flagged and can be cleared without touching real data", async () => {
    await upsertSymptom("2030-01-01", { painBefore: 2 }, db);
    await loadSampleData("2026-12-21", db);
    expect((await db.symptoms.toArray()).filter((s) => s.sample).length).toBeGreaterThan(20);
    expect((await db.measurements.toArray()).every((m) => m.sample)).toBe(true);
    await clearSampleData(db);
    expect(await db.symptoms.count()).toBe(1);
    expect(await db.measurements.count()).toBe(0);
    expect(await db.sessions.count()).toBe(0);
    expect((await getKV("meta", db)).sampleLoaded).toBe(false);
  });
  it("a real entry on a sample day becomes a real record", async () => {
    await loadSampleData("2026-12-21", db);
    const d = (await db.symptoms.toArray())[0].date;
    await upsertSymptom(d, { painBefore: 7 }, db);
    const rec = await db.symptoms.where("date").equals(d).first();
    expect(rec?.sample).toBeUndefined();
  });
  it("JSON backup round-trips, including files", async () => {
    await upsertSymptom("2026-12-02", { painBefore: 3, comments: "hello, \"quoted\"" }, db);
    await setKV("clearance", { ...(await getKV("clearance", db)), restrictions: "No lifting" }, db);
    await db.documents.add({ category: "xray", title: "X-ray", date: "2026-11-01", notes: "", fileName: "a.txt", mime: "text/plain", blob: new Blob(["abc"], { type: "text/plain" }), createdAt: "" });
    const backup = JSON.parse(JSON.stringify(await exportBackup(true, db)));
    const db2 = new HandRecoveryDB(`test-restore-${n++}`);
    await importBackup(backup, db2);
    expect((await db2.symptoms.toArray())[0].comments).toBe('hello, "quoted"');
    expect((await getKV("clearance", db2)).restrictions).toBe("No lifting");
    const doc = (await db2.documents.toArray())[0];
    expect(doc.blob).toBeTruthy();
    expect(await (doc.blob as Blob).text()).toBe("abc");
  });
  it("CSV escapes commas and quotes", async () => {
    const csv = symptomsCSV([{ ...(await db.symptoms.toArray())[0] ?? {}, date: "2026-12-02", painBefore: 3, painAfter: null, painMorning: null, swelling: 0, fingerStiffness: null, wristStiffness: null, touchSensitivity: null, colourChange: false, temperatureChange: false, numbness: false, weakness: false, tolerance: null, comments: 'a, "b"' }]);
    expect(csv.split("\r\n")[1]).toContain('"a, ""b"""');
  });
});
