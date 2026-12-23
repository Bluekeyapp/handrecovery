"use client";
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { FileDown, FileSpreadsheet, Info, OctagonAlert } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV, useMeasurements, useSessions, useSymptoms } from "@/lib/hooks";
import { getDB } from "@/lib/db";
import { addDays, formatDate, todayISO } from "@/lib/dates";
import { buildReport } from "@/lib/report";
import { downloadText, measurementsCSV, sessionsCSV, strengthCSV, symptomsCSV } from "@/lib/backup";
import { Disclaimer } from "@/components/Disclaimer";
import { Badge, Button, Card, CardTitle, Field, Input, Notice, PageHeader, Segmented, Stat, Switch, useToast } from "@/components/ui";

type Preset = "week" | "month" | "custom";

export default function ReportsPage() {
  const { t, lang } = usePrefs();
  const toast = useToast();
  const [profile] = useKV("profile");
  const [clearance] = useKV("clearance");
  const [phase] = useKV("phase");
  const [routine] = useKV("routine");
  const [meta] = useKV("meta");
  const symptoms = useSymptoms() ?? [];
  const sessions = useSessions() ?? [];
  const measurements = useMeasurements() ?? [];
  const strength = useLiveQuery(() => getDB().strength.toArray(), []) ?? [];
  const questions = useLiveQuery(() => getDB().questions.orderBy("order").toArray(), []) ?? [];
  const today = todayISO();
  const [preset, setPreset] = useState<Preset>("week");
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const hasReal = symptoms.some((s) => !s.sample) || sessions.some((s) => !s.sample) || measurements.some((m) => !m.sample);
  const [includeSample, setIncludeSample] = useState(false);
  useEffect(() => setIncludeSample(meta.sampleLoaded && !hasReal), [meta.sampleLoaded, hasReal]);

  useEffect(() => {
    if (preset === "week") {
      setFrom(addDays(today, -6));
      setTo(today);
    } else if (preset === "month") {
      setFrom(addDays(today, -29));
      setTo(today);
    }
  }, [preset, today]);

  const report = useMemo(
    () => buildReport({ from, to, includeSample, lang, profile, clearance, phase, routine, symptoms, sessions, measurements, strength, questions }),
    [from, to, includeSample, lang, profile, clearance, phase, routine, symptoms, sessions, measurements, strength, questions],
  );
  const c = report.current;
  const p = report.previous;

  const exportPDF = async () => {
    const { generateReportPDF } = await import("@/lib/pdf");
    const doc = generateReportPDF(report);
    doc.save(`HandRecovery-report-${from}_${to}.pdf`);
    toast(t("PDF downloaded", "PDF téléchargé"));
  };
  const keep = <X extends { sample?: boolean }>(x: X) => includeSample || !x.sample;

  return (
    <div>
      <PageHeader
        title={t("Recovery", "Rapports de")} accent={t("reports", "récupération")}
        subtitle={t("Automatic weekly and monthly summaries to share with your surgeon, physiotherapist, occupational therapist or pain specialist.", "Synthèses hebdomadaires et mensuelles automatiques à partager avec votre chirurgien, kiné, ergothérapeute ou médecin de la douleur.")}
        action={
          <Button onClick={exportPDF}>
            <FileDown size={18} /> {t("Export PDF", "Exporter en PDF")}
          </Button>
        }
      />
      <Card className="mb-5">
        <div className="flex flex-wrap items-end gap-4">
          <Field label={t("Period", "Période")}>
            <Segmented size="sm" value={preset} onChange={setPreset} options={[{ value: "week", label: t("Last 7 days", "7 derniers jours") }, { value: "month", label: t("Last 30 days", "30 derniers jours") }, { value: "custom", label: t("Custom", "Personnalisée") }]} />
          </Field>
          {preset === "custom" && (
            <>
              <Field label={t("From", "Du")}>
                <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label={t("To", "Au")}>
                <Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} />
              </Field>
            </>
          )}
          {meta.sampleLoaded && (
            <div className="min-w-60">
              <Switch checked={includeSample} onChange={setIncludeSample} label={t("Include sample data", "Inclure les exemples")} description={t("Marked as sample in the PDF", "Signalé comme exemple dans le PDF")} />
            </div>
          )}
        </div>
      </Card>
      {report.containsSample && (
        <Notice tone="warn" className="mb-5">
          {t("This report includes sample data. It will be clearly marked “sample — not real measurements”.", "Ce rapport inclut des données d'exemple. Elles seront clairement marquées « exemple — pas de vraies mesures ».")}
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <Stat label={t("Sessions completed", "Séances réalisées")} value={`${c.sessionsDone}/${c.sessionsPlanned}`} sub={`${t("previous", "précédente")}: ${p.sessionsDone}/${p.sessionsPlanned}`} />
        </Card>
        <Card className="p-4">
          <Stat label={t("Exercises performed", "Exercices réalisés")} value={c.exercisesPerformed} sub={`${t("previous", "précédente")}: ${p.exercisesPerformed}`} />
        </Card>
        <Card className="p-4">
          <Stat label={t("Average pain", "Douleur moyenne")} value={c.avgPain ?? "—"} sub={`${t("previous", "précédente")}: ${p.avgPain ?? "—"}`} />
        </Card>
        <Card className="p-4">
          <Stat label={t("Days with swelling", "Jours avec gonflement")} value={`${c.swellingDays}/${c.loggedDays}`} sub={`${t("previous", "précédente")}: ${p.swellingDays}/${p.loggedDays}`} />
        </Card>
      </div>

      <div className="mt-5 grid gap-5">
        <Card>
          <CardTitle icon={<Info size={18} />}>{t("General observations", "Observations générales")}</CardTitle>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {report.observations.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
          {report.functional.length > 0 && (
            <>
              <div className="mt-4 mb-1.5 text-sm font-semibold">{t("Functional changes", "Évolution fonctionnelle")}</div>
              <ul className="list-disc space-y-1.5 pl-5 text-sm">
                {report.functional.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </>
          )}
        </Card>
        <div className="space-y-5">
          <Card>
            <CardTitle>{t("Mobility changes in this period", "Évolution de la mobilité sur la période")}</CardTitle>
            <ul className="divide-y divide-border text-sm">
              {report.mobilityInPeriod.map((m) => (
                <li key={m.metric.key} className="flex items-center justify-between gap-2 py-2">
                  <span>{m.metric.label[lang]}</span>
                  <span className="tabular text-right">
                    {m.first ?? "—"} → {m.latest ?? "—"} {m.notComparable && <Badge>{t("not comparable", "non comparable")}</Badge>}{m.direction && m.direction !== "same" ? <Badge tone={m.direction === "better" ? "ok" : "warn"}>{m.direction === "better" ? t("more movement", "plus de mouvement") : t("less movement", "moins de mouvement")}</Badge> : m.direction === "same" ? <Badge>{t("stable", "stable")}</Badge> : null}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardTitle>{t("Exercises that triggered discomfort", "Exercices ayant déclenché une gêne")}</CardTitle>
            {report.discomfort.length ? (
              <ul className="space-y-1.5 text-sm">
                {report.discomfort.map((d) => (
                  <li key={d.name} className="flex justify-between">
                    <span>{d.name}</span>
                    <span className="tabular text-muted">
                      {d.count}/{d.total} {t("sessions", "séances")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{t("None flagged.", "Aucune signalée.")}</p>
            )}
          </Card>
          {report.redFlagDays.length > 0 && (
            <Notice tone="danger" icon={<OctagonAlert size={18} className="text-danger" />} title={t("Changes recorded for medical attention", "Changements à signaler")}>
              <ul className="mt-1 space-y-0.5">
                {report.redFlagDays.map((d) => (
                  <li key={d.date}>
                    {formatDate(d.date, lang)}: {d.flags.join(", ")}
                  </li>
                ))}
              </ul>
            </Notice>
          )}
        </div>
      </div>

      <Card className="mt-5">
        <CardTitle icon={<FileSpreadsheet size={18} />}>{t("Export raw data (CSV)", "Exporter les données brutes (CSV)")}</CardTitle>
        <p className="mb-3 text-sm text-muted">{t("Complete history (all dates). Opens in Excel, Numbers or Google Sheets.", "Historique complet (toutes dates). S'ouvre dans Excel, Numbers ou Google Sheets.")}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => downloadText("handrecovery-symptoms.csv", symptomsCSV(symptoms.filter(keep)), "text/csv")}>
            {t("Symptoms", "Symptômes")}
          </Button>
          <Button variant="outline" onClick={() => downloadText("handrecovery-measurements.csv", measurementsCSV(measurements.filter(keep)), "text/csv")}>
            {t("Measurements", "Mesures")}
          </Button>
          <Button variant="outline" onClick={() => downloadText("handrecovery-sessions.csv", sessionsCSV(sessions.filter(keep)), "text/csv")}>
            {t("Exercise sessions", "Séances")}
          </Button>
          <Button variant="outline" onClick={() => downloadText("handrecovery-strength.csv", strengthCSV(strength.filter(keep)), "text/csv")}>
            {t("Strength", "Renforcement")}
          </Button>
        </div>
      </Card>
      <Disclaimer kind="reports" className="mt-5" />
    </div>
  );
}
