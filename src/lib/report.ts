// Builds a factual rehabilitation report from recorded data. Observations describe what was
// recorded and never interpret causes or make a diagnosis.

import type { Clearance, Measurement, Profile, Question, Routine, SessionLog, StrengthLog, SymptomLog } from "./types";
import { addDays, daysBetween } from "./dates";
import { compareMeasurements, discomfortByExercise, periodStats, thumbReachCount, type MetricChange, type PeriodStats } from "./stats";
import { getExercise } from "./exercises";
import { fractureStatus } from "./safety";

export interface ReportInput {
  from: string;
  to: string;
  lang: "en" | "fr";
  profile: Profile;
  clearance: Clearance;
  routine: Routine;
  symptoms: SymptomLog[];
  sessions: SessionLog[];
  measurements: Measurement[];
  strength: StrengthLog[];
  questions: Question[];
}

export interface Report {
  input: ReportInput;
  current: PeriodStats;
  previous: PeriodStats;
  mobilityInPeriod: MetricChange[];
  mobilityOverall: MetricChange[];
  discomfort: { name: string; count: number; total: number }[];
  redFlagDays: { date: string; flags: string[] }[];
  observations: string[];
  functional: string[];
  symptomsInPeriod: SymptomLog[];
  sessionsInPeriod: SessionLog[];
  measurementsInPeriod: Measurement[];
  strengthInPeriod: StrengthLog[];
}

/** Stored codes as words. */
export function toleranceLabel(v: SymptomLog["tolerance"], lang: "en" | "fr"): string {
  if (v == null) return "–";
  return { good: { en: "good", fr: "bonne" }, ok: { en: "acceptable", fr: "acceptable" }, poor: { en: "poor", fr: "mauvaise" } }[v][lang];
}
const STOP: Record<string, { en: string; fr: string }> = { pain: { en: "pain", fr: "douleur" }, swelling: { en: "swelling", fr: "gonflement" }, fatigue: { en: "fatigue", fr: "fatigue" }, other: { en: "other", fr: "autre" } };
export const stopReasonLabel = (v: string, lang: "en" | "fr") => STOP[v]?.[lang] ?? v;

export function fistLabel(f: Measurement["fist"], lang: "en" | "fr"): string {
  if (f == null) return "—";
  return { full: { en: "full", fr: "complet" }, partial: { en: "partial", fr: "partiel" }, unable: { en: "not possible", fr: "impossible" } }[f][lang];
}

export function buildReport(input: ReportInput): Report {
  const { from, to, lang, symptoms, sessions, measurements, strength } = input;
  const T = (en: string, fr: string) => (lang === "fr" ? fr : en);

  const len = daysBetween(from, to) + 1;
  const pFrom = addDays(from, -len);
  const pTo = addDays(from, -1);
  const current = periodStats(from, to, sessions, symptoms, input.routine);
  const previous = periodStats(pFrom, pTo, sessions, symptoms, input.routine);

  const symptomsInPeriod = symptoms.filter((s) => s.date >= from && s.date <= to);
  const sessionsInPeriod = sessions.filter((s) => s.date >= from && s.date <= to);
  const measurementsInPeriod = measurements.filter((m) => m.date >= from && m.date <= to);
  const strengthInPeriod = strength.filter((s) => s.date >= from && s.date <= to);
  // mobility within the period: compare the last measurement taken the same way before the period with the latest in it
  const before = [...new Map(measurements.filter((m) => m.date < from).sort((a, b) => a.date.localeCompare(b.date)).map((m) => [`${m.hand} ${m.method}`, m])).values()];
  const mobilityInPeriod = compareMeasurements([...before, ...measurementsInPeriod]);
  const mobilityOverall = compareMeasurements(measurements.filter((m) => m.date <= to));

  const discomfort = discomfortByExercise(sessionsInPeriod).map((d) => ({ name: getExercise(d.exerciseId)?.name[lang] ?? d.exerciseId, count: d.count, total: d.total }));

  const redFlagDays = symptomsInPeriod
    .map((s) => ({
      date: s.date,
      flags: [
        s.colourChange && T("colour change", "changement de couleur"),
        s.temperatureChange && T("temperature change", "changement de température"),
        s.numbness && T("numbness/tingling", "engourdissement/fourmillements"),
        s.weakness && T("weakness", "faiblesse"),
        s.tendonSigns && T("possible tendon sign (thumb/finger)", "signe possible d'un tendon (pouce/doigt)"),
        s.infectionSigns && T("possible sign of infection", "signe possible d'infection"),
        Math.max(s.painBefore ?? 0, s.painAfter ?? 0, s.painMorning ?? 0) >= 8 && T("pain 8/10 or more", "douleur 8/10 ou plus"),
        s.swelling === 3 && T("severe swelling", "gonflement sévère"),
      ].filter(Boolean) as string[],
    }))
    .filter((d) => d.flags.length);

  const obs: string[] = [];
  obs.push(
    T(
      `${current.sessionsDone} session(s) recorded out of ${current.sessionsPlanned} scheduled${current.consistency != null ? ` (${Math.round(current.consistency * 100)}% consistency)` : ""}.`,
      `${current.sessionsDone} séance(s) enregistrée(s) sur ${current.sessionsPlanned} prévue(s)${current.consistency != null ? ` (régularité ${Math.round(current.consistency * 100)} %)` : ""}.`,
    ),
  );
  if (current.avgPain != null && previous.avgPain != null) {
    const d = Math.round((current.avgPain - previous.avgPain) * 10) / 10;
    obs.push(
      Math.abs(d) < 0.5
        ? T(`Average recorded pain was similar to the previous period (${current.avgPain} vs ${previous.avgPain}).`, `La douleur moyenne notée est comparable à la période précédente (${current.avgPain} vs ${previous.avgPain}).`)
        : T(`Average recorded pain was ${d < 0 ? "lower" : "higher"} than the previous period (${current.avgPain} vs ${previous.avgPain}).`, `La douleur moyenne notée était ${d < 0 ? "plus basse" : "plus élevée"} que la période précédente (${current.avgPain} vs ${previous.avgPain}).`),
    );
  } else if (current.avgPain != null) {
    obs.push(T(`Average recorded pain: ${current.avgPain}/10.`, `Douleur moyenne notée : ${current.avgPain}/10.`));
  }
  if (current.avgPainBefore != null && current.avgPainAfter != null) {
    obs.push(T(`Pain averaged ${current.avgPainBefore} before and ${current.avgPainAfter} after exercise.`, `La douleur était en moyenne de ${current.avgPainBefore} avant et ${current.avgPainAfter} après l'exercice.`));
  }
  obs.push(T(`Swelling was recorded on ${current.swellingDays} of ${current.loggedDays} logged day(s) (previous period: ${previous.swellingDays} of ${previous.loggedDays}).`, `Un gonflement a été noté ${current.swellingDays} jour(s) sur ${current.loggedDays} (période précédente : ${previous.swellingDays} sur ${previous.loggedDays}).`));
  const moved = mobilityInPeriod.filter((m) => m.direction === "better" || m.direction === "worse");
  for (const m of moved) {
    obs.push(T(`${m.metric.label.en}: ${m.first}${m.metric.unit === "/4" ? "/4" : m.metric.unit} → ${m.latest}${m.metric.unit === "/4" ? "/4" : m.metric.unit} (${m.direction === "better" ? "more movement" : "less movement"} recorded).`, `${m.metric.label.fr} : ${m.first}${m.metric.unit === "/4" ? "/4" : m.metric.unit} → ${m.latest}${m.metric.unit === "/4" ? "/4" : m.metric.unit} (${m.direction === "better" ? "plus de mouvement" : "moins de mouvement"} noté).`));
  }
  if (!measurementsInPeriod.length) obs.push(T("No mobility measurement was recorded in this period.", "Aucune mesure de mobilité enregistrée sur cette période."));
  if (discomfort.length) obs.push(T(`Discomfort was most often flagged during: ${discomfort.slice(0, 3).map((d) => d.name).join(", ")}.`, `Une gêne a été le plus souvent signalée pendant : ${discomfort.slice(0, 3).map((d) => d.name).join(", ")}.`));
  const reduced = sessionsInPeriod.filter((s) => s.reducedLoad).length;
  const stopped = sessionsInPeriod.filter((s) => s.stoppedEarly).length;
  if (reduced) obs.push(T(`${reduced} session(s) were done with a reduced load.`, `${reduced} séance(s) faites avec une charge allégée.`));
  if (stopped) obs.push(T(`${stopped} session(s) were stopped early.`, `${stopped} séance(s) arrêtée(s) prématurément.`));
  if (redFlagDays.length) obs.push(T(`Changes flagged for medical attention were recorded on ${redFlagDays.length} day(s) — see below.`, `Des changements à signaler au médecin ont été notés ${redFlagDays.length} jour(s) — voir ci-dessous.`));

  const functional: string[] = [];
  // Each compared only between measurements where it was filled in.
  const ms = measurements.filter((m) => m.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const fists = ms.filter((m) => m.fist != null);
  const reach = ms.map(thumbReachCount).filter((n) => n != null);
  if (fists.length >= 2) {
    const a = fists[0];
    const z = fists[fists.length - 1];
    if (a.fist !== z.fist) functional.push(T(`Fist: ${fistLabel(a.fist, "en")} → ${fistLabel(z.fist, "en")}.`, `Poing : ${fistLabel(a.fist, "fr")} → ${fistLabel(z.fist, "fr")}.`));
  }
  if (reach.length >= 2) {
    const reachA = reach[0];
    const reachZ = reach[reach.length - 1];
    if (reachA !== reachZ) functional.push(T(`Thumb reaches ${reachZ}/4 fingertips (was ${reachA}/4).`, `Le pouce atteint ${reachZ}/4 doigts (contre ${reachA}/4).`));
  }
  const tolGood = symptomsInPeriod.filter((s) => s.tolerance === "good").length;
  if (symptomsInPeriod.length) functional.push(T(`Exercise tolerance rated "good" on ${tolGood} of ${symptomsInPeriod.length} logged day(s).`, `Tolérance aux exercices jugée « bonne » ${tolGood} jour(s) sur ${symptomsInPeriod.length}.`));

  return {
    input,
    current,
    previous,
    mobilityInPeriod,
    mobilityOverall,
    discomfort,
    redFlagDays,
    observations: obs,
    functional,
    symptomsInPeriod,
    sessionsInPeriod,
    measurementsInPeriod,
    strengthInPeriod,
  };
}

export function clearanceSummary(c: Clearance, lang: "en" | "fr"): string[] {
  const T = (en: string, fr: string) => (lang === "fr" ? fr : en);
  const fs = fractureStatus(c);
  return [
    `${T("Gentle movement", "Mouvement doux")}: ${c.movementAuthorised ? T("authorised", "autorisé") : T("not recorded", "non enregistré")}${c.movementAuthorisedBy ? ` (${c.movementAuthorisedBy})` : ""}`,
    `${T("Fracture healing", "Consolidation")}: ${fs === "confirmed" ? T("confirmed", "confirmée") + (c.fractureHealingConfirmedBy ? ` (${c.fractureHealingConfirmedBy}${c.fractureHealingDate ? ", " + c.fractureHealingDate : ""})` : "") : fs === "unknown" ? T("UNKNOWN – confirmation needed", "INCONNUE – à confirmer") : T("not yet healed", "non consolidée")}`,
    `${T("Latest X-ray", "Dernière radio")}: ${c.latestXrayDate || T("not recorded", "non renseignée")}${c.latestXrayNotes ? ` – ${c.latestXrayNotes}` : ""}`,
    `${T("Resistance training", "Renforcement")}: ${c.resistanceApproved ? T("approved", "autorisé") + (c.resistanceApprovedBy ? ` (${c.resistanceApprovedBy}${c.resistanceApprovedDate ? ", " + c.resistanceApprovedDate : ""})` : "") : T("NOT approved", "NON autorisé")}`,
    `${T("Maximum approved load", "Charge maximale autorisée")}: ${c.maxLoadKg != null ? `${c.maxLoadKg} kg` : T("none", "aucune")}`,
    `${T("Restrictions", "Restrictions")}: ${c.restrictions || T("none recorded", "aucune enregistrée")}`,
  ];
}
