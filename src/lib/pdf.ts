// PDF report generated entirely in the browser (jsPDF). Nothing is uploaded.

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { Report } from "./report";
import { clearanceSummary, fistLabel } from "./report";
import { formatDate, listDays } from "./dates";
import { getExercise } from "./exercises";

const ACCENT: [number, number, number] = [23, 89, 58]; // dark green #17593A
const MUTED: [number, number, number] = [107, 96, 96];
const TEXT: [number, number, number] = [27, 21, 21];

/** jsPDF's built-in fonts only cover Latin-1/WinAnsi: map the few symbols we use. */
function clean(s: string | null | undefined): string {
  return String(s ?? "")
    .replace(/→/g, "->")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/…/g, "...")
    .replace(/±/g, "+/-")
    .replace(/[^\x09\x0A\x0D\x20-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u0152\u0153\u20AC]/g, "");
}

export function generateReportPDF(r: Report): jsPDF {
  const { lang, from, to, profile, clearance, phase } = r.input;
  const T = (en: string, fr: string) => clean(lang === "fr" ? fr : en);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 16;
  let y = 18;

  const ensure = (h: number) => {
    if (y + h > 280) {
      doc.addPage();
      y = 18;
    }
  };
  const h2 = (s: string) => {
    ensure(14);
    y += 4;
    doc.setFont("helvetica", "bold").setFontSize(12.5).setTextColor(...ACCENT).text(clean(s), M, y);
    y += 2;
    doc.setDrawColor(220, 227, 230).line(M, y, W - M, y);
    y += 5;
    doc.setTextColor(...TEXT);
  };
  const para = (s: string, size = 9.5, color: [number, number, number] = TEXT) => {
    doc.setFont("helvetica", "normal").setFontSize(size).setTextColor(...color);
    const lines = doc.splitTextToSize(clean(s), W - 2 * M);
    for (const ln of lines) {
      ensure(5);
      doc.text(ln, M, y);
      y += size * 0.45;
    }
    y += 1;
  };
  const bullet = (s: string) => {
    doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(...TEXT);
    const lines = doc.splitTextToSize(clean(s), W - 2 * M - 5);
    lines.forEach((ln: string, i: number) => {
      ensure(5);
      if (i === 0) doc.text("•", M + 1, y);
      doc.text(ln, M + 5, y);
      y += 4.3;
    });
  };
  const table = (head: string[], body: (string | number | null)[][], widths?: number[]) => {
    autoTable(doc, {
      startY: y,
      head: [head.map(clean)],
      body: body.map((row) => row.map((c) => clean(c == null ? "–" : String(c)))),
      margin: { left: M, right: M },
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: 1.6, textColor: TEXT, lineColor: [236, 227, 224], lineWidth: 0.1 },
      headStyles: { fillColor: [245, 239, 237], textColor: TEXT, fontStyle: "bold" },
      columnStyles: widths ? Object.fromEntries(widths.map((w, i) => [i, { cellWidth: w }])) : undefined,
      theme: "grid",
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  };

  // ---------- Header
  doc.setFillColor(...ACCENT).rect(0, 0, W, 4, "F");
  doc.setFont("helvetica", "bold").setFontSize(18).setTextColor(...TEXT).text(T("Hand rehabilitation report", "Rapport de rééducation de la main"), M, y + 2);
  y += 9;
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...MUTED);
  doc.text(clean(`${profile.displayName ? profile.displayName + " · " : ""}${profile.hand === "right" ? T("Right hand & wrist", "Main et poignet droits") : T("Left hand & wrist", "Main et poignet gauches")} · ${T("Period", "Période")}: ${formatDate(from, lang)} – ${formatDate(to, lang)}`), M, y);
  y += 5;
  doc.text(clean(`${T("Generated", "Généré le")} ${formatDate(new Date().toISOString().slice(0, 10), lang)} ${T("with HandRecovery (patient self-tracking app)", "avec HandRecovery (application d'auto-suivi)")}`), M, y);
  y += 6;
  if (r.containsSample) {
    doc.setFillColor(251, 240, 220).roundedRect(M, y, W - 2 * M, 10, 2, 2, "F");
    doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(154, 91, 0).text(T("CONTAINS SAMPLE DATA – NOT REAL PATIENT MEASUREMENTS", "CONTIENT DES DONNÉES D'EXEMPLE – PAS DE VRAIES MESURES"), M + 4, y + 6.5);
    y += 14;
  }
  para(T("This report summarises data recorded by the patient. It contains no diagnosis and is intended to support discussion with the clinical team.", "Ce rapport résume des données saisies par le patient. Il ne contient aucun diagnostic et vise à faciliter l'échange avec l'équipe soignante."), 8.5, MUTED);

  // ---------- Background
  h2(T("Clinical background (as reported by the patient)", "Contexte clinique (déclaré par le patient)"));
  for (const s of [
    (profile.accidentDate || profile.surgeryDate) && `${T("Accident / surgery", "Accident / opération")}: ${profile.accidentDate || "–"} / ${profile.surgeryDate || "–"}`,
    `${T("Primary injury", "Blessure principale")}: ${profile.primaryInjury || T("not recorded", "non renseigné")}`,
    profile.hardware && `${T("Hardware", "Matériel")}: ${profile.hardware}`,
    profile.diagnosis && `${T("Diagnosis", "Diagnostic")}: ${profile.diagnosis}`,
    profile.secondaryInjury && `${T("Secondary (separate) injury", "Blessure secondaire (distincte)")}: ${profile.secondaryInjury}`,
    profile.notes && `${T("Notes", "Notes")}: ${profile.notes}`,
  ].filter(Boolean) as string[])
    bullet(s);

  h2(T("Clearance, restrictions and phase", "Autorisations, restrictions et phase"));
  clearanceSummary(clearance, phase, lang).forEach(bullet);

  // ---------- Summary
  h2(T("Summary", "Synthèse"));
  const c = r.current;
  const p = r.previous;
  const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);
  table(
    [T("Measure", "Indicateur"), T("This period", "Cette période"), T("Previous period", "Période précédente")],
    [
      [T("Sessions completed / scheduled", "Séances réalisées / prévues"), `${c.sessionsDone} / ${c.sessionsPlanned}`, `${p.sessionsDone} / ${p.sessionsPlanned}`],
      [T("Consistency", "Régularité"), pct(c.consistency), pct(p.consistency)],
      [T("Exercises performed", "Exercices réalisés"), c.exercisesPerformed, p.exercisesPerformed],
      [T("Average pain (all ratings)", "Douleur moyenne (toutes saisies)"), c.avgPain, p.avgPain],
      [T("Average pain before / after exercise", "Douleur moyenne avant / après"), `${c.avgPainBefore ?? "–"} / ${c.avgPainAfter ?? "–"}`, `${p.avgPainBefore ?? "–"} / ${p.avgPainAfter ?? "–"}`],
      [T("Average next-morning pain", "Douleur moyenne au réveil"), c.avgPainMorning, p.avgPainMorning],
      [T("Days with swelling / days logged", "Jours avec gonflement / jours saisis"), `${c.swellingDays} / ${c.loggedDays}`, `${p.swellingDays} / ${p.loggedDays}`],
      [T("Average stiffness fingers / wrist (0–3)", "Raideur moyenne doigts / poignet (0–3)"), `${c.avgFingerStiffness ?? "–"} / ${c.avgWristStiffness ?? "–"}`, `${p.avgFingerStiffness ?? "–"} / ${p.avgWristStiffness ?? "–"}`],
    ],
    [80],
  );

  // ---------- Pain chart
  const days = listDays(from, to);
  const pts = days.map((d) => r.symptomsInPeriod.find((s) => s.date === d));
  if (pts.some((s) => s && (s.painBefore != null || s.painAfter != null))) {
    ensure(62);
    doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(...TEXT).text(T("Daily pain (0–10)", "Douleur quotidienne (0–10)"), M, y);
    y += 3;
    const x0 = M + 8;
    const w = W - 2 * M - 10;
    const h = 42;
    const top = y + 2;
    doc.setDrawColor(227, 233, 235).setLineWidth(0.2);
    doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(...MUTED);
    for (const v of [0, 5, 10]) {
      const yy = top + h - (v / 10) * h;
      doc.line(x0, yy, x0 + w, yy);
      doc.text(String(v), M + 2, yy + 1);
    }
    const series: ["painBefore" | "painAfter", [number, number, number]][] = [
      ["painBefore", [194, 29, 58]],
      ["painAfter", [58, 110, 165]],
    ];
    for (const [key, col] of series) {
      doc.setDrawColor(...col).setLineWidth(0.6).setFillColor(...col);
      let prev: [number, number] | null = null;
      pts.forEach((s, i) => {
        const v = s?.[key];
        if (v == null) return;
        const xx = x0 + (days.length === 1 ? w / 2 : (i / (days.length - 1)) * w);
        const yy = top + h - (v / 10) * h;
        if (prev) doc.line(prev[0], prev[1], xx, yy);
        doc.circle(xx, yy, 0.7, "F");
        prev = [xx, yy];
      });
    }
    doc.setFontSize(7).setTextColor(...MUTED);
    doc.text(clean(formatDate(from, lang, { day: "numeric", month: "short" })), x0, top + h + 4);
    doc.text(clean(formatDate(to, lang, { day: "numeric", month: "short" })), x0 + w, top + h + 4, { align: "right" });
    doc.setFillColor(0, 137, 163).rect(x0 + w / 2 - 40, top + h + 2, 3, 2, "F");
    doc.text(T("Before exercise", "Avant exercice"), x0 + w / 2 - 36, top + h + 3.7);
    doc.setFillColor(108, 95, 199).rect(x0 + w / 2 + 4, top + h + 2, 3, 2, "F");
    doc.text(T("After exercise", "Après exercice"), x0 + w / 2 + 8, top + h + 3.7);
    y = top + h + 9;
  }

  // ---------- Observations
  h2(T("General observations", "Observations générales"));
  r.observations.forEach(bullet);
  if (r.functional.length) {
    y += 1;
    doc.setFont("helvetica", "bold").setFontSize(9.5).text(T("Functional changes", "Évolution fonctionnelle"), M, y);
    y += 4.5;
    r.functional.forEach(bullet);
  }

  // ---------- Mobility
  h2(T("Finger and wrist mobility", "Mobilité des doigts et du poignet"));
  const fmtV = (v: number | null, unit: string) => (v == null ? "–" : unit === "/4" ? `${v}/4` : `${v}${unit === "°" ? "°" : " " + unit}`);
  table(
    [T("Measure", "Mesure"), T("First recorded", "Première mesure"), T("Latest", "Dernière"), T("Change", "Évolution")],
    r.mobilityOverall.map((m) => [
      m.metric.label[lang],
      m.first == null ? "–" : `${fmtV(m.first, m.metric.unit)} (${m.firstDate})`,
      m.latest == null ? "–" : `${fmtV(m.latest, m.metric.unit)} (${m.latestDate})`,
      m.notComparable ? T("not comparable (different methods)", "non comparable (méthodes différentes)") : m.direction == null ? "–" : m.direction === "same" ? T("stable (within error)", "stable (marge d'erreur)") : `${m.delta! > 0 ? "+" : ""}${m.delta} – ${m.direction === "better" ? T("more movement", "plus de mouvement") : T("less movement", "moins de mouvement")}`,
    ]),
  );
  para(T("Self-measurements are estimates unless marked 'clinician/goniometer'. For fingertip-to-palm distance, lower values mean the fingers close further.", "Les auto-mesures sont des estimations sauf mention « clinicien/goniomètre ». Pour la distance pulpe-paume, une valeur plus basse signifie une fermeture plus complète."), 8, MUTED);
  if (r.measurementsInPeriod.length) {
    table(
      [T("Date", "Date"), T("By / method", "Par / méthode"), T("Fist", "Poing"), T("Tip–palm I/M/R/L (cm)", "Pulpe–paume I/M/A/A (cm)"), "Flex/Ext", "Rad/Uln", "Pro/Sup"],
      r.measurementsInPeriod.map((m) => [m.date + (m.sample ? " *" : ""), `${m.measuredBy === "clinician" ? T("clinician", "clinicien") : T("self", "moi")} / ${m.method === "goniometer" ? T("goniometer", "goniomètre") : m.method === "photo" ? "photo" : T("estimate", "estimation")}`, fistLabel(m.fist, r.input.lang), [m.tipToPalm.index, m.tipToPalm.middle, m.tipToPalm.ring, m.tipToPalm.little].map((v) => v ?? "–").join("/"), `${m.wristFlexion ?? "–"}/${m.wristExtension ?? "–"}`, `${m.radialDeviation ?? "–"}/${m.ulnarDeviation ?? "–"}`, `${m.pronation ?? "–"}/${m.supination ?? "–"}`]),
    );
  }

  // ---------- Discomfort
  h2(T("Exercises that triggered discomfort", "Exercices ayant déclenché une gêne"));
  if (r.discomfort.length) table([T("Exercise", "Exercice"), T("Sessions with discomfort", "Séances avec gêne")], r.discomfort.map((d) => [d.name, `${d.count} / ${d.total}`]));
  else para(T("No discomfort flagged in this period.", "Aucune gêne signalée sur cette période."));

  if (r.redFlagDays.length) {
    h2(T("Changes recorded for medical attention", "Changements notés à signaler"));
    table([T("Date", "Date"), T("Recorded change", "Changement noté")], r.redFlagDays.map((d) => [d.date, d.flags.join(", ")]), [30]);
  }

  if (r.strengthInPeriod.length) {
    h2(T("Resistance work", "Renforcement"));
    table([T("Date", "Date"), T("Exercise", "Exercice"), T("Load", "Charge"), T("Sets × reps", "Séries × rép."), T("Pain after", "Douleur après")], r.strengthInPeriod.map((s) => [s.date, getExercise(s.exerciseId)?.name[lang] ?? s.exerciseId, `${s.loadKg} kg`, `${s.sets} × ${s.reps}`, s.painAfter]));
  }

  const answered = r.input.questions.filter((q) => q.answered || q.answer);
  const open = r.input.questions.filter((q) => !q.answered);
  if (r.input.questions.length) {
    h2(T("Questions for the clinical team", "Questions pour l'équipe soignante"));
    if (open.length) {
      doc.setFont("helvetica", "bold").setFontSize(9.5).text(T("Open questions", "Questions en attente"), M, y);
      y += 4.5;
      open.forEach((q) => bullet(q.text));
    }
    if (answered.length) {
      y += 1;
      table([T("Question", "Question"), T("Response", "Réponse"), T("By / date", "Par / date")], answered.map((q) => [q.text, q.answer, `${q.answeredBy} ${q.answeredDate}`.trim()]), [60, 80]);
    }
  }

  // ---------- Appendix
  doc.addPage();
  y = 18;
  h2(T("Appendix A – Symptom history", "Annexe A – Historique des symptômes"));
  table(
    [T("Date", "Date"), T("Before", "Avant"), T("After", "Après"), T("Morning", "Matin"), T("Swelling", "Gonfl."), T("Stiff. F/W", "Raid. D/P"), T("Touch", "Toucher"), T("Tolerance", "Tolérance"), T("Flags / comments", "Signes / commentaires")],
    r.symptomsInPeriod.map((s) => [
      s.date + (s.sample ? " *" : ""),
      s.painBefore,
      s.painAfter,
      s.painMorning,
      s.swelling,
      `${s.fingerStiffness ?? "–"}/${s.wristStiffness ?? "–"}`,
      s.touchSensitivity,
      s.tolerance,
      [s.colourChange && T("colour", "couleur"), s.temperatureChange && T("temp.", "temp."), s.numbness && T("numbness", "engourd."), s.weakness && T("weakness", "faiblesse"), s.comments].filter(Boolean).join("; "),
    ]),
  );
  h2(T("Appendix B – Exercise history", "Annexe B – Historique des exercices"));
  table(
    [T("Date", "Date"), T("Start", "Début"), T("Exercise", "Exercice"), T("Done", "Fait"), T("Discomfort", "Gêne"), T("Notes", "Notes")],
    r.sessionsInPeriod.flatMap((s) =>
      s.items.map((i, k) => [
        k === 0 ? s.date + (s.sample ? " *" : "") : "",
        k === 0 ? s.startedAt.slice(11, 16) : "",
        getExercise(i.exerciseId)?.name[lang] ?? i.exerciseId,
        i.skipped ? T("skipped", "passé") : i.minutesDone != null ? `${i.minutesDone} min` : `${i.setsDone}×${Math.round(i.repsDone / Math.max(1, i.setsDone))} (${i.plannedSets}×${i.plannedReps})`,
        i.discomfort ? T("yes", "oui") : "",
        k === 0 ? [s.reducedLoad && T("reduced load", "charge allégée"), s.stoppedEarly && `${T("stopped", "arrêtée")}${s.stopReason ? ": " + s.stopReason : ""}`, s.notes].filter(Boolean).join("; ") : "",
      ]),
    ),
  );
  if (r.containsSample) para(T("* sample (illustrative) record", "* donnée d'exemple (illustrative)"), 8, MUTED);

  // ---------- Footer on every page
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...MUTED);
    doc.text(T("Patient-recorded data. Not a diagnosis. HandRecovery does not replace medical advice.", "Données saisies par le patient. Pas un diagnostic. HandRecovery ne remplace pas un avis médical."), M, 290);
    doc.text(`${i} / ${n}`, W - M, 290, { align: "right" });
  }
  return doc;
}
