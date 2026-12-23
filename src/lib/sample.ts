// SAMPLE DATA — illustrative only. Every record created here carries `sample: true` and is
// shown with a "Sample" badge. It is NOT the user's real data and contains no medical
// documents, X-ray results, fracture-healing confirmation or surgeon approval.

import type { Measurement, SessionLog, SymptomLog, Level } from "./types";
import { addDays } from "./dates";
import { getDB, getKV, setKV, type HandRecoveryDB } from "./db";

function rng(seed: number) {
  // mulberry32
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function buildSampleData(today: string, days = 35, lang: "en" | "fr" = "fr") {
  const r = rng(4242);
  const start = addDays(today, -days);
  const symptoms: SymptomLog[] = [];
  const sessions: SessionLog[] = [];
  const measurements: Measurement[] = [];
  const routineIds = ["tendon-gliding", "finger-bending", "thumb-opposition", "wrist-flexion", "wrist-extension", "radial-deviation", "ulnar-deviation", "pronation", "supination"];

  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const progress = i / days; // 0 → 1 over the period
    // one mild flare around day 18–20
    const flare = i >= 18 && i <= 20 ? 1.5 : 0;
    if (r() < 0.9) {
      const before = Math.round(clamp(4.6 - progress * 0.8 + flare + (r() - 0.5), 1, 10));
      const after = Math.round(clamp(before + 0.6 + (r() - 0.4) + flare * 0.5, 1, 10));
      const morning = Math.round(clamp(before - 0.3 + (r() - 0.5), 0, 10));
      const swell = (flare ? 2 : r() < 0.35 ? 1 : 0) as Level;
      symptoms.push({
        date,
        painBefore: before,
        painAfter: after,
        painMorning: morning,
        swelling: swell,
        fingerStiffness: (progress < 0.5 ? 2 : r() < 0.5 ? 2 : 1) as Level,
        wristStiffness: 2 as Level,
        touchSensitivity: (r() < 0.6 ? 1 : 2) as Level,
        colourChange: false,
        temperatureChange: false,
        numbness: false,
        weakness: false,
        tendonSigns: false,
        infectionSigns: false,
        tolerance: flare ? "ok" : r() < 0.8 ? "good" : "ok",
        comments: flare ? (lang === "fr" ? "Exemple : un peu plus gonflé après une journée chargée." : "Sample: a bit more swollen after a busy day.") : "",
        sample: true,
      });
    }
    for (let slot = 0; slot < 2; slot++) {
      if (r() > 0.78) continue;
      const reduced = flare > 0;
      sessions.push({
        date,
        startedAt: `${date}T${slot === 0 ? "09:05" : "18:10"}:00`,
        endedAt: `${date}T${slot === 0 ? "09:22" : "18:28"}:00`,
        slot,
        items: routineIds.map((exerciseId) => {
          const reps = exerciseId.startsWith("p") || exerciseId === "supination" ? 5 : 3;
          return {
            exerciseId,
            plannedSets: 1,
            plannedReps: reps,
            setsDone: 1,
            repsDone: reduced ? Math.max(1, Math.floor(reps / 2)) : reps,
            skipped: false,
            discomfort: exerciseId === "wrist-extension" ? r() < 0.45 : exerciseId === "tendon-gliding" ? r() < 0.15 : false,
          };
        }),
        painBefore: null,
        painAfter: null,
        reducedLoad: reduced,
        stoppedEarly: false,
        stopReason: "",
        notes: "",
        sample: true,
      });
    }
  }

  for (let w = 0; w <= 4; w++) {
    const date = addDays(start, w * 7 + 1);
    const p = w / 4;
    measurements.push({
      date,
      hand: "left",
      fist: "partial",
      tipToPalm: {
        index: Math.round((3.2 - p * 0.6) * 10) / 10,
        middle: Math.round((2.8 - p * 0.5) * 10) / 10,
        ring: Math.round((2.6 - p * 0.5) * 10) / 10,
        little: Math.round((2.4 - p * 0.4) * 10) / 10,
      },
      thumbOpposition: { index: true, middle: true, ring: p > 0.4, little: false },
      individualFingerMovement: (p > 0.6 ? 1 : 2) as Level,
      fingerStiffness: 2 as Level,
      wristFlexion: Math.round(34 + p * 8),
      wristExtension: Math.round(22 + p * 9),
      radialDeviation: Math.round(10 + p * 3),
      ulnarDeviation: Math.round(18 + p * 4),
      pronation: Math.round(65 + p * 6),
      supination: Math.round(55 + p * 8),
      measuredBy: "self",
      method: "estimate",
      notes: lang === "fr" ? "Mesure d'exemple" : "Sample measurement",
      sample: true,
    });
  }
  return { symptoms, sessions, measurements };
}

export async function loadSampleData(today: string, db: HandRecoveryDB = getDB(), lang: "en" | "fr" = "fr"): Promise<void> {
  const { symptoms, sessions, measurements } = buildSampleData(today, 35, lang);
  const { hand } = await getKV("profile", db);
  for (const m of measurements) m.hand = hand;
  await db.transaction("rw", [db.symptoms, db.sessions, db.measurements, db.kv], async () => {
    const existingDates = new Set((await db.symptoms.toArray()).map((s) => s.date));
    await db.symptoms.bulkAdd(symptoms.filter((s) => !existingDates.has(s.date)));
    await db.sessions.bulkAdd(sessions);
    await db.measurements.bulkAdd(measurements);
    const meta = await getKV("meta", db);
    await setKV("meta", { ...meta, sampleLoaded: true }, db);
  });
}
