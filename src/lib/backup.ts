// JSON backup / restore and CSV export. Everything happens in the browser; files are
// downloaded to the user's device and never uploaded anywhere.

import { DATA_TABLES, getDB, getKV, setKV, type HandRecoveryDB, type KVRow, type Meta } from "./db";
import { addDays, localTime, todayISO, toISODate } from "./dates";
import type { Measurement, MedicalDocument, SessionLog, StrengthLog, SymptomLog } from "./types";
import { getExercise } from "./exercises";
import { thumbReachCount } from "./stats";

export const BACKUP_FORMAT = "handrecovery-backup";
export const BACKUP_VERSION = 1;

async function blobToDataURL(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return `data:${b.type || "application/octet-stream"};base64,${btoa(bin)}`;
}

function dataURLToBlob(url: string): Blob {
  const [head, data] = url.split(",");
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? "application/octet-stream";
  const bin = atob(data);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  includesFiles: boolean;
  kv: KVRow[];
  tables: Record<string, unknown[]>;
}

export async function exportBackup(includeFiles: boolean, db: HandRecoveryDB = getDB()): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {};
  for (const name of DATA_TABLES) {
    const rows = await db.table(name).toArray();
    if (name === "documents" || name === "media") {
      tables[name] = await Promise.all(
        rows.map(async (r: Record<string, unknown>) => {
          const blob = r.blob as Blob | null;
          if (includeFiles && blob) return { ...r, blob: await blobToDataURL(blob) };
          return { ...r, blob: null };
        }),
      );
      if (name === "media" && !includeFiles) tables[name] = []; // media rows are useless without their files
    } else {
      tables[name] = rows;
    }
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    includesFiles: includeFiles,
    kv: await db.kv.toArray(),
    tables,
  };
}

export function validateBackup(x: unknown): x is BackupFile {
  if (!x || typeof x !== "object") return false;
  const b = x as BackupFile;
  return b.format === BACKUP_FORMAT && typeof b.version === "number" && Array.isArray(b.kv) && !!b.tables && typeof b.tables === "object";
}

/**
 * Replace the local data with the backup content. Photos and files are replaced only when the backup holds some:
 * otherwise the ones on this phone exist nowhere else, so they stay.
 */
export async function importBackup(file: BackupFile, db: HandRecoveryDB = getDB()): Promise<void> {
  if (!validateBackup(file)) throw new Error("Not a HandRecovery backup file");
  if (file.version > BACKUP_VERSION) throw new Error("Backup was made by a newer version of HandRecovery");
  const tableObjs = [db.kv, ...DATA_TABLES.map((n) => db.table(n))];
  await db.transaction("rw", tableObjs, async () => {
    const files = file.includesFiles ? [] : ((await db.table("documents").toArray()) as MedicalDocument[]).filter((d) => d.blob);
    await db.kv.clear();
    await db.kv.bulkPut(file.kv);
    for (const name of DATA_TABLES) {
      if (name === "media" && !file.includesFiles) continue;
      const t = db.table(name);
      await t.clear();
      const rows = (file.tables[name] ?? []) as Record<string, unknown>[];
      const restored = rows
        .map((r) => {
          if ((name === "documents" || name === "media") && typeof r.blob === "string") return { ...r, blob: dataURLToBlob(r.blob) };
          return r;
        })
        .filter((r) => !(name === "media" && !r.blob) && !r.sample); // older versions could load made-up examples
      if (restored.length) await t.bulkPut(restored);
    }
    for (const d of files) {
      const same = (await db.documents.toArray()).find((x) => !x.blob && x.createdAt === d.createdAt && x.fileName === d.fileName && x.title === d.title);
      if (same) await db.documents.update(same.id!, { blob: d.blob });
      else {
        const { id: _, ...rest } = d;
        await db.documents.add(rest);
      }
    }
    await setKV("meta", { ...(await getKV("meta", db)), lastBackupAt: file.exportedAt ?? "", lastBackupHadFiles: !!file.includesFiles, backupSnoozedUntil: "" }, db);
  });
}

/** Makes the backup file, hands it to the browser, then remembers when. */
export async function downloadBackup(includeFiles: boolean): Promise<void> {
  const file = await exportBackup(includeFiles);
  downloadText(`handrecovery-backup-${todayISO()}.json`, JSON.stringify(file), "application/json");
  await setKV("meta", { ...(await getKV("meta")), lastBackupAt: file.exportedAt, lastBackupHadFiles: includeFiles, backupSnoozedUntil: "" });
}

const BACKUP_EVERY_DAYS = 14;
const FIRST_BACKUP_AFTER_DAYS = 3;

/** `days`: dates of the person's own entries. */
export function backupDue(meta: Meta, days: string[], today: string): boolean {
  if (!days.length || (meta.backupSnoozedUntil && today < meta.backupSnoozedUntil)) return false;
  const sorted = [...days].sort();
  if (!meta.lastBackupAt) return sorted[0] <= addDays(today, -FIRST_BACKUP_AFTER_DAYS);
  const last = toISODate(new Date(meta.lastBackupAt));
  return last <= addDays(today, -BACKUP_EVERY_DAYS) && sorted[sorted.length - 1] >= last;
}

/** Asks the browser not to clear the app's data when the phone runs short of space. It may refuse. */
export async function protectStorage(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------
function csvCell(v: unknown): string {
  if (v == null) return "";
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCSV(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export function symptomsCSV(list: SymptomLog[]): string {
  return toCSV(
    ["date", "pain_before", "pain_after", "pain_next_morning", "swelling_0_3", "finger_stiffness_0_3", "wrist_stiffness_0_3", "touch_sensitivity_0_3", "colour_change", "temperature_change", "numbness", "weakness", "tendon_signs", "infection_signs", "tolerance", "comments"],
    [...list]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((s) => [s.date, s.painBefore, s.painAfter, s.painMorning, s.swelling, s.fingerStiffness, s.wristStiffness, s.touchSensitivity, s.colourChange, s.temperatureChange, s.numbness, s.weakness, s.tendonSigns ?? false, s.infectionSigns ?? false, s.tolerance, s.comments]),
  );
}

export function measurementsCSV(list: Measurement[]): string {
  return toCSV(
    ["date", "hand", "fist", "tip_palm_index_cm", "tip_palm_middle_cm", "tip_palm_ring_cm", "tip_palm_little_cm", "thumb_to_index", "thumb_to_middle", "thumb_to_ring", "thumb_to_little", "individual_finger_movement_0_3", "finger_stiffness_0_3", "wrist_flexion_deg", "wrist_extension_deg", "radial_dev_deg", "ulnar_dev_deg", "pronation_deg", "supination_deg", "measured_by", "method", "notes"],
    [...list]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((m) => [m.date, m.hand, m.fist, m.tipToPalm.index, m.tipToPalm.middle, m.tipToPalm.ring, m.tipToPalm.little, ...(["index", "middle", "ring", "little"] as const).map((f) => (thumbReachCount(m) == null ? null : m.thumbOpposition[f])), m.individualFingerMovement, m.fingerStiffness, m.wristFlexion, m.wristExtension, m.radialDeviation, m.ulnarDeviation, m.pronation, m.supination, m.measuredBy, m.method, m.notes]),
  );
}

export function sessionsCSV(list: SessionLog[]): string {
  const rows: unknown[][] = [];
  for (const s of [...list].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    for (const i of s.items) {
      rows.push([s.date, localTime(s.startedAt), localTime(s.endedAt), s.slot, i.exerciseId, getExercise(i.exerciseId)?.name.en ?? "", i.plannedSets, i.plannedReps, i.setsDone, i.repsDone, i.minutesDone ?? "", i.skipped, i.discomfort, s.reducedLoad, s.stoppedEarly, s.stopReason, s.painBefore, s.painAfter, s.notes]);
    }
  }
  return toCSV(["date", "started_at", "ended_at", "slot", "exercise_id", "exercise", "planned_sets", "planned_reps", "sets_done", "reps_done", "minutes_done", "skipped", "discomfort", "reduced_load", "stopped_early", "stop_reason", "pain_before", "pain_after", "notes"], rows);
}

export function strengthCSV(list: StrengthLog[]): string {
  return toCSV(
    ["date", "exercise_id", "exercise", "load_kg", "sets", "reps", "pain_after", "notes"],
    [...list].sort((a, b) => a.date.localeCompare(b.date)).map((s) => [s.date, s.exerciseId, getExercise(s.exerciseId)?.name.en ?? "", s.loadKg, s.sets, s.reps, s.painAfter, s.notes]),
  );
}

/** CSV files get a byte-order mark so Excel shows French accents correctly. */
export function downloadText(filename: string, text: string, mime = "text/plain") {
  downloadBlob(filename, new Blob([mime === "text/csv" ? "\uFEFF" + text : text], { type: `${mime};charset=utf-8` }));
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
