"use client";
import { useEffect, useMemo, useState } from "react";
import { Activity, CalendarDays, History, LifeBuoy, Save, Trash2 } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useAlerts, useSymptoms } from "@/lib/hooks";
import { getDB, upsertSymptom } from "@/lib/db";
import { addDays, formatDate, startOfWeek, todayISO } from "@/lib/dates";
import { FLARE_ADVICE, INFECTION_ADVICE, SEEK_ADVICE, TENDON_ADVICE } from "@/lib/alerts";
import { mean, round1 } from "@/lib/stats";
import type { Level, SymptomLog } from "@/lib/types";
import { AlertsPanel } from "@/components/shared";
import { Disclaimer } from "@/components/Disclaimer";
import { BarsChart, TrendChart } from "@/components/charts";
import { Button, Card, CardTitle, Field, Input, LevelPicker, levelLabel, Modal, PageHeader, PainScale, SampleBadge, Segmented, Switch, Tabs, Textarea, useToast } from "@/components/ui";

const EMPTY = (date: string): SymptomLog => ({
  date,
  painBefore: null,
  painAfter: null,
  painMorning: null,
  swelling: null,
  fingerStiffness: null,
  wristStiffness: null,
  touchSensitivity: null,
  colourChange: false,
  temperatureChange: false,
  numbness: false,
  weakness: false,
  tendonSigns: false,
  infectionSigns: false,
  tolerance: null,
  comments: "",
});

export default function SymptomsPage() {
  const { t, tl, lang } = usePrefs();
  const symptoms = useSymptoms();
  const alerts = useAlerts();
  const toast = useToast();
  const [date, setDate] = useState(todayISO());
  const [form, setForm] = useState<SymptomLog>(EMPTY(todayISO()));
  const [tab, setTab] = useState<"log" | "charts" | "history">("log");
  const [range, setRange] = useState<30 | 90 | 365>(30);
  const [confirmDel, setConfirmDel] = useState<SymptomLog | null>(null);

  useEffect(() => {
    if (!symptoms) return;
    const existing = symptoms.find((s) => s.date === date);
    setForm(existing ? { ...existing } : EMPTY(date));
  }, [date, symptoms]);

  const set = <K extends keyof SymptomLog>(k: K, v: SymptomLog[K]) => setForm((f) => ({ ...f, [k]: v }));
  const save = async () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, sample, ...rest } = form;
    await upsertSymptom(date, rest);
    toast(t("Symptoms saved", "Symptômes enregistrés"));
  };

  const today = todayISO();
  const from = addDays(today, -(range - 1));
  const daily = useMemo(() => (symptoms ?? []).filter((s) => s.date >= from).map((s) => ({ date: s.date, before: s.painBefore, after: s.painAfter, morning: s.painMorning, finger: s.fingerStiffness, wrist: s.wristStiffness })), [symptoms, from]);
  const weekly = useMemo(() => {
    const map = new Map<string, SymptomLog[]>();
    for (const s of symptoms ?? []) {
      if (s.date < from) continue;
      const w = startOfWeek(s.date);
      map.set(w, [...(map.get(w) ?? []), s]);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([w, list]) => ({
        week: w,
        avgPain: round1(mean(list.flatMap((s) => [s.painBefore, s.painAfter, s.painMorning]))),
        swellingDays: list.filter((s) => (s.swelling ?? 0) > 0).length,
      }));
  }, [symptoms, from]);

  const redFlag = form.numbness || form.weakness || form.colourChange || form.temperatureChange || (form.painAfter ?? 0) >= 9 || (form.painBefore ?? 0) >= 9 || (form.painMorning ?? 0) >= 9 || form.swelling === 3;

  return (
    <div>
      <PageHeader title={t("Pain &", "Douleur et")} accent={t("symptoms", "symptômes")} subtitle={t("Record how your left hand feels each day. Alerts highlight changes so you can reduce load or contact your clinician.", "Notez chaque jour l'état de votre main gauche. Les alertes signalent les changements pour alléger la charge ou contacter votre clinicien.")} />
      <AlertsPanel alerts={alerts} />
      <div className="mt-4">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: "log", label: t("Daily log", "Saisie du jour") }, { value: "charts", label: t("Charts", "Graphiques") }, { value: "history", label: t("History", "Historique") }]} />
      </div>

      {tab === "log" && (
        <div className="grid grid-cols-1 gap-5">
          <div className="space-y-4">
            <Card>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <Field label={t("Date", "Date")}>
                  <Input type="date" value={date} max={today} onChange={(e) => e.target.value && e.target.value <= today && setDate(e.target.value)} className="w-48" />
                </Field>
                {form.sample && <SampleBadge />}
              </div>
            </Card>
            <Card>
              <CardTitle icon={<Activity size={18} />}>{t("Pain (0–10)", "Douleur (0–10)")}</CardTitle>
              <div className="space-y-4">
                <Field label={t("Before exercises", "Avant les exercices")}>
                  <PainScale value={form.painBefore} onChange={(v) => set("painBefore", v)} label={t("Before exercises", "Avant les exercices")} />
                </Field>
                <Field label={t("After exercises", "Après les exercices")}>
                  <PainScale value={form.painAfter} onChange={(v) => set("painAfter", v)} label={t("After exercises", "Après les exercices")} />
                </Field>
                <Field label={t("This morning (the morning after exercising)", "Ce matin (le lendemain des exercices)")}>
                  <PainScale value={form.painMorning} onChange={(v) => set("painMorning", v)} label={t("Morning", "Matin")} />
                </Field>
              </div>
            </Card>
            <Card>
              <CardTitle>{t("Swelling, stiffness & sensitivity", "Gonflement, raideur et sensibilité")}</CardTitle>
              <div className="space-y-4">
                {(
                  [
                    ["swelling", t("Swelling", "Gonflement")],
                    ["fingerStiffness", t("Finger stiffness", "Raideur des doigts")],
                    ["wristStiffness", t("Wrist stiffness", "Raideur du poignet")],
                    ["touchSensitivity", t("Sensitivity to touch", "Sensibilité au toucher")],
                  ] as const
                ).map(([k, label]) => (
                  <Field key={k} label={label}>
                    <LevelPicker value={form[k]} onChange={(v) => set(k, v as Level | null)} ariaLabel={label} />
                  </Field>
                ))}
              </div>
            </Card>
            <Card>
              <CardTitle>{t("Changes noticed today", "Changements remarqués aujourd'hui")}</CardTitle>
              <div className="divide-y divide-border">
                <Switch checked={form.colourChange} onChange={(v) => set("colourChange", v)} label={t("Hand colour change", "Changement de couleur de la main")} description={t("e.g. redder, paler, bluish or blotchy compared with usual", "ex. plus rouge, pâle, bleutée ou marbrée que d'habitude")} />
                <Switch checked={form.temperatureChange} onChange={(v) => set("temperatureChange", v)} label={t("Hand temperature change", "Changement de température de la main")} description={t("noticeably warmer or colder than the other hand", "nettement plus chaude ou plus froide que l'autre main")} />
                <Switch checked={form.numbness} onChange={(v) => set("numbness", v)} label={t("New numbness or tingling", "Nouvel engourdissement ou fourmillement")} />
                <Switch checked={form.weakness} onChange={(v) => set("weakness", v)} label={t("New weakness", "Nouvelle faiblesse")} />
                <Switch checked={!!form.tendonSigns} onChange={(v) => set("tendonSigns", v)} label={t("New thumb or finger problem", "Nouveau problème au pouce ou à un doigt")} description={t("new pain or crackling when it moves, or it suddenly will not bend or straighten", "nouvelle douleur ou craquements quand il bouge, ou il ne peut soudainement plus se plier ou se tendre")} />
                <Switch checked={!!form.infectionSigns} onChange={(v) => set("infectionSigns", v)} label={t("Possible sign of infection", "Signe possible d'infection")} description={t("fever, spreading redness or heat, or a scar that leaks or reopens", "fièvre, rougeur ou chaleur qui s'étend, ou cicatrice qui coule ou se rouvre")} />
              </div>
              {form.tendonSigns && <div className="mt-3 rounded-[var(--radius-sm)] bg-danger-soft p-3 text-sm">{tl(TENDON_ADVICE)}</div>}
              {form.infectionSigns && <div className="mt-3 rounded-[var(--radius-sm)] bg-danger-soft p-3 text-sm">{tl(INFECTION_ADVICE)}</div>}
              {redFlag && (
                <div className="mt-3 rounded-[var(--radius-sm)] bg-danger-soft p-3 text-sm">
                  <strong className="text-danger">{t("Please consider a medical assessment.", "Envisagez une consultation médicale.")}</strong> {tl(SEEK_ADVICE)}
                </div>
              )}
            </Card>
            <Card>
              <Field label={t("Exercise tolerance", "Tolérance aux exercices")}>
                <Segmented
                  value={form.tolerance}
                  onChange={(v) => set("tolerance", v === form.tolerance ? null : v)}
                  options={[
                    { value: "good", label: t("Good", "Bonne") },
                    { value: "ok", label: t("Acceptable", "Acceptable") },
                    { value: "poor", label: t("Poor", "Mauvaise") },
                  ]}
                />
              </Field>
              <Field label={t("Additional comments", "Commentaires")} className="mt-4">
                <Textarea value={form.comments} onChange={(e) => set("comments", e.target.value)} />
              </Field>
            </Card>
            <Button size="lg" className="sticky bottom-[calc(var(--tabbar-h)+var(--tabbar-bottom)+10px)] w-full" onClick={save}>
              <Save size={18} /> {t("Save", "Enregistrer")} — {formatDate(date, lang)}
            </Button>
          </div>
          <div className="space-y-4">
            <Card>
              <CardTitle icon={<LifeBuoy size={18} />}>{t("If symptoms flare", "En cas de poussée")}</CardTitle>
              <p className="text-sm">{tl(FLARE_ADVICE)}</p>
              <p className="mt-3 text-sm font-medium text-danger">{tl(SEEK_ADVICE)}</p>
              <p className="mt-3 text-xs text-muted">{t("The app never increases exercise intensity because of a lack of improvement.", "L'application n'augmente jamais l'intensité des exercices en cas d'absence d'amélioration.")}</p>
            </Card>
            <Disclaimer kind="symptoms" />
          </div>
        </div>
      )}

      {tab === "charts" && (
        <div className="space-y-5">
          <Segmented size="sm" value={range} onChange={setRange} options={[{ value: 30, label: t("30 days", "30 jours") }, { value: 90, label: t("90 days", "90 jours") }, { value: 365, label: t("1 year", "1 an") }]} />
          <Card>
            <CardTitle>{t("Daily pain evolution", "Évolution quotidienne de la douleur")}</CardTitle>
            <TrendChart
              data={daily}
              yDomain={[0, 10]}
              series={[
                { key: "before", label: t("Before", "Avant") },
                { key: "after", label: t("After", "Après") },
                { key: "morning", label: t("Next morning", "Lendemain matin"), dashed: true },
              ]}
            />
          </Card>
          <div className="grid grid-cols-1 gap-5">
            <Card>
              <CardTitle>{t("Weekly average pain", "Douleur moyenne par semaine")}</CardTitle>
              <BarsChart data={weekly} xKey="week" xFormatter={(v) => formatDate(v, lang, { day: "numeric", month: "short" })} yDomain={[0, 10]} series={[{ key: "avgPain", label: t("Average pain", "Douleur moyenne") }]} />
            </Card>
            <Card>
              <CardTitle>{t("Swelling frequency (days per week)", "Fréquence du gonflement (jours/semaine)")}</CardTitle>
              <BarsChart data={weekly} xKey="week" xFormatter={(v) => formatDate(v, lang, { day: "numeric", month: "short" })} yDomain={[0, 7]} series={[{ key: "swellingDays", label: t("Days with swelling", "Jours avec gonflement") }]} />
            </Card>
          </div>
          <Card>
            <CardTitle>{t("Stiffness (0 none – 3 severe)", "Raideur (0 aucune – 3 sévère)")}</CardTitle>
            <TrendChart data={daily} yDomain={[0, 3]} series={[{ key: "finger", label: t("Fingers", "Doigts") }, { key: "wrist", label: t("Wrist", "Poignet") }]} />
          </Card>
        </div>
      )}

      {tab === "history" && (
        <Card>
          <CardTitle icon={<History size={18} />}>{t("Symptom history", "Historique des symptômes")}</CardTitle>
          <div className="overflow-x-auto">
            <table className="tabular w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr className="border-b border-border">
                  <th className="py-2 pr-2 font-medium">{t("Date", "Date")}</th>
                  <th className="px-2 font-medium">{t("Before", "Avant")}</th>
                  <th className="px-2 font-medium">{t("After", "Après")}</th>
                  <th className="px-2 font-medium">{t("Morning", "Matin")}</th>
                  <th className="px-2 font-medium">{t("Swelling", "Gonflement")}</th>
                  <th className="px-2 font-medium">{t("Stiffness F/W", "Raideur D/P")}</th>
                  <th className="px-2 font-medium">{t("Flags", "Signes")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...(symptoms ?? [])].reverse().map((s) => (
                  <tr key={s.id} className="border-b border-border/60">
                    <td className="py-2 pr-2">
                      <button className="font-medium text-accent" onClick={() => { setDate(s.date); setTab("log"); }}>
                        {formatDate(s.date, lang)}
                      </button>{" "}
                      {s.sample && <SampleBadge />}
                    </td>
                    <td className="px-2">{s.painBefore ?? "—"}</td>
                    <td className="px-2">{s.painAfter ?? "—"}</td>
                    <td className="px-2">{s.painMorning ?? "—"}</td>
                    <td className="px-2">{levelLabel(s.swelling, t)}</td>
                    <td className="px-2">
                      {s.fingerStiffness ?? "—"}/{s.wristStiffness ?? "—"}
                    </td>
                    <td className="px-2 text-xs text-danger">{[s.colourChange && t("colour", "couleur"), s.temperatureChange && t("temp.", "temp."), s.numbness && t("numbness", "engourdissement"), s.weakness && t("weakness", "faiblesse"), s.tendonSigns && t("tendon?", "tendon ?"), s.infectionSigns && t("infection?", "infection ?")].filter(Boolean).join(", ")}</td>
                    <td className="text-right">
                      <Button size="icon" variant="ghost" aria-label={t("Delete", "Supprimer")} onClick={() => setConfirmDel(s)}>
                        <Trash2 size={16} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!symptoms?.length && (
              <p className="py-6 text-center text-sm text-muted">
                <CalendarDays className="mx-auto mb-2" />
                {t("No entries yet.", "Aucune saisie pour l'instant.")}
              </p>
            )}
          </div>
        </Card>
      )}

      <Modal
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        title={t("Delete this entry?", "Supprimer cette saisie ?")}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmDel(null)}>
              {t("Cancel", "Annuler")}
            </Button>
            <Button variant="danger" onClick={async () => { await getDB().symptoms.delete(confirmDel!.id!); setConfirmDel(null); }}>
              {t("Delete permanently", "Supprimer définitivement")}
            </Button>
          </>
        }
      >
        <p className="text-sm">{confirmDel && `${formatDate(confirmDel.date, lang)} — ${t("this cannot be undone.", "cette action est irréversible.")}`}</p>
      </Modal>
    </div>
  );
}
