"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, CalendarClock, CheckCircle2, Circle, Droplets, Hand, Minus, Play, Ruler, TrendingUp } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useAlerts, useKV, useMeasurements, useSessions, useSymptoms } from "@/lib/hooks";
import { addDays, daysBetween, formatDate, todayISO } from "@/lib/dates";
import { avgTipToPalm, nextSession, periodStats } from "@/lib/stats";
import { getExercise } from "@/lib/exercises";
import { AlertsPanel, PhaseCard, RestrictionsCard } from "@/components/shared";
import { Disclaimer } from "@/components/Disclaimer";
import { TrendChart } from "@/components/charts";
import { Badge, btnClass, Card, CardTitle, cn, levelLabel, painColor, SampleBadge } from "@/components/ui";

function Delta({ value, goodWhenDown, unit = "" }: { value: number | null; goodWhenDown?: boolean; unit?: string }) {
  if (value == null) return <span className="text-muted">—</span>;
  const r = Math.round(value * 10) / 10;
  if (Math.abs(r) < 0.05) return <span className="inline-flex items-center gap-0.5 text-muted"><Minus size={14} />0{unit}</span>;
  const good = goodWhenDown ? r < 0 : r > 0;
  const Icon = r > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("tabular inline-flex items-center gap-0.5 font-medium", good ? "text-ok" : "text-warn")}>
      <Icon size={14} />
      {r > 0 ? "+" : ""}
      {r}
      {unit}
    </span>
  );
}

export default function Dashboard() {
  const { t, tl, lang } = usePrefs();
  const [profile] = useKV("profile");
  const [routine] = useKV("routine");
  const symptoms = useSymptoms() ?? [];
  const sessions = useSessions() ?? [];
  const measurements = useMeasurements() ?? [];
  const alerts = useAlerts();
  const today = todayISO();

  const todaySessions = sessions.filter((s) => s.date === today);
  const todayLog = symptoms.find((s) => s.date === today);
  const latestLog = [...symptoms].reverse()[0];
  const latestM = [...measurements].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const enabledItems = routine.items.filter((i) => i.enabled);
  const doneToday = new Set(todaySessions.flatMap((s) => s.items.filter((i) => !i.skipped && (i.repsDone > 0 || (i.minutesDone ?? 0) > 0)).map((i) => i.exerciseId)));
  const isRoutineDay = routine.days.includes(new Date().getDay());
  const next = nextSession(routine, new Date(), todaySessions.map((s) => s.slot));

  const week = useMemo(() => {
    // rolling windows: the last 7 days vs the 7 days before
    const cur = periodStats(addDays(today, -6), today, sessions, symptoms, routine);
    const prev = periodStats(addDays(today, -13), addDays(today, -7), sessions, symptoms, routine);
    return { cur, prev };
  }, [sessions, symptoms, routine, today]);

  const painData = useMemo(() => {
    const from = addDays(today, -13);
    return symptoms.filter((s) => s.date >= from).map((s) => ({ date: s.date, before: s.painBefore, after: s.painAfter }));
  }, [symptoms, today]);

  const weeksSinceSurgery = Math.floor(daysBetween(profile.surgeryDate, today) / 7);
  const tip = latestM ? avgTipToPalm(latestM) : null;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{formatDate(today, lang, { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
            {profile.displayName ? `${t("Hello", "Bonjour")} ${profile.displayName}` : t("Your recovery today", "Votre récupération aujourd'hui")}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t("Left hand & wrist", "Main et poignet gauches")} · {t("week", "semaine")} {weeksSinceSurgery} {t("since surgery", "depuis l'opération")}{" "}
            <span className="text-xs">({t("for reference only — never used to unlock exercises", "à titre indicatif — jamais utilisé pour déverrouiller des exercices")})</span>
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/symptoms/" className={btnClass("outline")}>
            <Activity size={18} /> {t("Log symptoms", "Noter mes symptômes")}
          </Link>
          <Link href="/session/" className={btnClass()}>
            <Play size={18} /> {t("Start session", "Démarrer la séance")}
          </Link>
        </div>
      </header>

      <AlertsPanel alerts={alerts} />

      {/* Recovery summary */}
      <section className="card overflow-hidden" aria-label={t("Recovery summary", "Résumé de récupération")}>
        <div className="grid lg:grid-cols-[1.2fr_1fr]">
          <div className="border-b border-border p-5 lg:border-r lg:border-b-0">
            <div className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase">{t("Current recovery phase", "Phase de récupération actuelle")}</div>
            <PhaseCard alerts={alerts} />
          </div>
          <div className="grid grid-cols-2 gap-4 bg-surface-2/50 p-5">
            <div>
              <div className="text-xs font-medium text-muted">{t("Today's sessions", "Séances du jour")}</div>
              <div className="tabular mt-0.5 text-2xl font-semibold">
                {todaySessions.length}
                <span className="text-base text-muted"> / {isRoutineDay ? routine.sessionsPerDay : 0}</span>
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted">{t("Exercises completed", "Exercices réalisés")}</div>
              <div className="tabular mt-0.5 text-2xl font-semibold">
                {doneToday.size}
                <span className="text-base text-muted"> / {enabledItems.length}</span>
              </div>
            </div>
            <div className="col-span-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <CalendarClock size={14} /> {t("Next scheduled session", "Prochaine séance prévue")}
              </div>
              <div className="mt-0.5 font-semibold">
                {next
                  ? `${next.date.toDateString() === new Date().toDateString() ? t("Today", "Aujourd'hui") : next.date.toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { weekday: "long" })} ${t("at", "à")} ${next.date.toLocaleTimeString(lang === "fr" ? "fr-FR" : "en-GB", { hour: "2-digit", minute: "2-digit" })}`
                  : t("No session scheduled", "Aucune séance prévue")}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Status tiles */}
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label={t("Status", "État")}>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            {t("Pain today", "Douleur aujourd'hui")} {todayLog?.sample && <SampleBadge />}
          </div>
          {todayLog && (todayLog.painBefore != null || todayLog.painAfter != null) ? (
            <div className="tabular mt-1 flex items-baseline gap-2 text-2xl font-semibold">
              <span style={{ color: todayLog.painBefore != null ? painColor(todayLog.painBefore) : undefined }}>{todayLog.painBefore ?? "—"}</span>
              <ArrowRight size={16} className="text-muted" />
              <span style={{ color: todayLog.painAfter != null ? painColor(todayLog.painAfter) : undefined }}>{todayLog.painAfter ?? "—"}</span>
              <span className="text-sm font-normal text-muted">/10</span>
            </div>
          ) : (
            <Link href="/symptoms/" className="mt-1 block text-sm font-medium text-accent">
              {t("Not logged yet →", "Pas encore noté →")}
            </Link>
          )}
          <div className="mt-0.5 text-xs text-muted">{t("before → after exercise", "avant → après exercice")}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span className="flex items-center gap-1">
              <Hand size={13} /> {t("Finger mobility", "Mobilité des doigts")}
            </span>
            {latestM?.sample && <SampleBadge />}
          </div>
          {latestM ? (
            <>
              <div className="tabular mt-1 text-2xl font-semibold">{tip != null ? `${tip} cm` : "—"}</div>
              <div className="text-xs text-muted">
                {t("fingertip-to-palm", "pulpe-paume")} · {t("fist", "poing")}: {latestM.fist === "full" ? t("full", "complet") : latestM.fist === "partial" ? t("partial", "partiel") : latestM.fist === "unable" ? t("not possible", "impossible") : "—"}
              </div>
            </>
          ) : (
            <Link href="/mobility/" className="mt-1 block text-sm font-medium text-accent">
              {t("Add a measurement →", "Ajouter une mesure →")}
            </Link>
          )}
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span className="flex items-center gap-1">
              <Ruler size={13} /> {t("Wrist mobility", "Mobilité du poignet")}
            </span>
            {latestM?.sample && <SampleBadge />}
          </div>
          {latestM && (latestM.wristExtension != null || latestM.wristFlexion != null) ? (
            <>
              <div className="tabular mt-1 text-2xl font-semibold">
                {latestM.wristExtension ?? "—"}° <span className="text-base font-normal text-muted">/</span> {latestM.wristFlexion ?? "—"}°
              </div>
              <div className="text-xs text-muted">{t("extension / flexion", "extension / flexion")}</div>
            </>
          ) : (
            <Link href="/mobility/" className="mt-1 block text-sm font-medium text-accent">
              {t("Add a measurement →", "Ajouter une mesure →")}
            </Link>
          )}
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span className="flex items-center gap-1">
              <Droplets size={13} /> {t("Swelling", "Gonflement")}
            </span>
            {latestLog?.sample && <SampleBadge />}
          </div>
          <div className="mt-1 text-2xl font-semibold">{latestLog ? levelLabel(latestLog.swelling, t) : "—"}</div>
          <div className="text-xs text-muted">{latestLog ? `${t("last logged", "dernière saisie")} ${formatDate(latestLog.date, lang, { day: "numeric", month: "short" })}` : t("No log yet", "Pas de saisie")}</div>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <Card>
            <CardTitle icon={<TrendingUp size={18} />}>{t("Last 7 days vs previous 7 days", "7 derniers jours vs 7 précédents")}</CardTitle>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <div className="text-xs text-muted">{t("Consistency", "Régularité")}</div>
                <div className="tabular text-xl font-semibold">{week.cur.consistency != null ? `${Math.round(week.cur.consistency * 100)}%` : "—"}</div>
                <div className="text-xs">
                  <Delta value={week.cur.consistency != null && week.prev.consistency != null ? Math.round((week.cur.consistency - week.prev.consistency) * 100) : null} unit=" pts" />
                </div>
              </div>
              <div>
                <div className="text-xs text-muted">{t("Sessions", "Séances")}</div>
                <div className="tabular text-xl font-semibold">
                  {week.cur.sessionsDone}
                  <span className="text-sm text-muted">/{week.cur.sessionsPlanned}</span>
                </div>
                <div className="text-xs text-muted">{t("done / scheduled", "faites / prévues")}</div>
              </div>
              <div>
                <div className="text-xs text-muted">{t("Avg pain", "Douleur moy.")}</div>
                <div className="tabular text-xl font-semibold">{week.cur.avgPain ?? "—"}</div>
                <div className="text-xs">
                  <Delta value={week.cur.avgPain != null && week.prev.avgPain != null ? week.cur.avgPain - week.prev.avgPain : null} goodWhenDown />
                </div>
              </div>
              <div>
                <div className="text-xs text-muted">{t("Days with swelling", "Jours avec gonflement")}</div>
                <div className="tabular text-xl font-semibold">
                  {week.cur.swellingDays}
                  <span className="text-sm text-muted">/{week.cur.loggedDays}</span>
                </div>
                <div className="text-xs">
                  <Delta value={week.cur.swellingDays - week.prev.swellingDays} goodWhenDown />
                </div>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted">{t("Today counts as part of the last 7 days, so consistency rises as you complete today’s sessions. Small changes are normal day-to-day variation.", "Aujourd’hui fait partie des 7 derniers jours : la régularité augmente au fil des séances du jour. De petites variations sont normales d’un jour à l’autre.")}</p>
          </Card>

          <Card>
            <CardTitle icon={<Activity size={18} />} action={<Link href="/symptoms/" className="text-sm font-medium text-accent">{t("Details", "Détails")}</Link>}>
              {t("Pain — last 14 days", "Douleur — 14 derniers jours")}
            </CardTitle>
            <TrendChart data={painData} series={[{ key: "before", label: t("Before exercise", "Avant exercice") }, { key: "after", label: t("After exercise", "Après exercice") }]} yDomain={[0, 10]} height={200} />
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardTitle icon={<CheckCircle2 size={18} />} action={<Link href="/routine/" className="text-sm font-medium text-accent">{t("Edit", "Modifier")}</Link>}>
              {t("Today's routine", "Routine du jour")}
            </CardTitle>
            {!isRoutineDay && <p className="mb-2 text-sm text-muted">{t("Rest day in your schedule.", "Jour de repos dans votre planning.")}</p>}
            <ul className="divide-y divide-border">
              {enabledItems.map((i) => {
                const ex = getExercise(i.exerciseId);
                if (!ex) return null;
                const done = doneToday.has(i.exerciseId);
                return (
                  <li key={i.exerciseId} className="flex items-center gap-3 py-2.5">
                    {done ? <CheckCircle2 size={20} className="shrink-0 text-ok" /> : <Circle size={20} className="shrink-0 text-border" />}
                    <span className={cn("flex-1 text-sm", done && "text-muted")}>{tl(ex.name)}</span>
                    <span className="tabular text-xs text-muted">{ex.mode === "timed" ? `${i.minutes ?? 2} min` : `${i.sets}×${i.reps}`}</span>
                  </li>
                );
              })}
            </ul>
            <Link href="/session/" className={btnClass("primary", "lg", "mt-3 w-full")}>
              <Play size={18} /> {todaySessions.length ? t("Start another session", "Démarrer une autre séance") : t("Start today's session", "Démarrer la séance du jour")}
            </Link>
          </Card>
          <RestrictionsCard />
        </div>
      </div>

      <Disclaimer />
      {symptoms.length === 0 && measurements.length === 0 && (
        <p className="text-center text-sm text-muted">
          <Badge tone="info">{t("Tip", "Astuce")}</Badge> {t("Record a first measurement so future progress can be compared with it.", "Enregistrez une première mesure pour pouvoir comparer vos progrès.")}
        </p>
      )}
    </div>
  );
}
