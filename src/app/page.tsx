"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { readActive } from "@/lib/sessions";
import { ProfileCheck } from "@/components/ProfileSetup";
import { BackupReminder } from "@/components/Backup";
import { Activity, ArrowDownRight, ArrowUpRight, CalendarClock, CheckCircle2, Circle, Droplets, Hand, Minus, Play, Ruler, TrendingUp } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useAlerts, useKV, useMeasurements, useSessions, useSymptoms } from "@/lib/hooks";
import { addDays, daysBetween, formatDate, todayISO } from "@/lib/dates";
import { avgTipToPalm, nextSession, periodStats } from "@/lib/stats";
import { getExercise } from "@/lib/exercises";
import { PHASES } from "@/lib/safety";
import { AlertsPanel, PhaseCard, RestrictionsCard } from "@/components/shared";
import { Disclaimer } from "@/components/Disclaimer";
import { TrendChart } from "@/components/charts";
import { Badge, btnClass, Card, CardTitle, cn, levelLabel, painColor, SampleBadge, SectionTitle } from "@/components/ui";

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
  const [phase] = useKV("phase");
  const symptoms = useSymptoms() ?? [];
  const sessions = useSessions() ?? [];
  const measurements = useMeasurements() ?? [];
  const alerts = useAlerts();
  const today = todayISO();
  const [unfinished, setUnfinished] = useState(false);
  useEffect(() => setUnfinished(!!readActive()), []);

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

  const weeksSinceSurgery = profile.surgeryDate ? Math.floor(daysBetween(profile.surgeryDate, today) / 7) : null;
  const tip = latestM ? avgTipToPalm(latestM) : null;

  const phaseDef = PHASES.find((p) => p.phase === phase.current)!;
  const plannedToday = isRoutineDay ? routine.sessionsPerDay : 0;
  const allDoneToday = plannedToday > 0 && todaySessions.length >= plannedToday;
  const dayName = new Date().toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { weekday: "short" }).replace(".", "");

  return (
    <div className="space-y-3">
      {/* Today's session — dark green hero card, as on the Elo Fitness home screen */}
      <section className="hero animate-rise px-[22px] pt-6 pb-[22px]" aria-labelledby="hero-title">
        <p className="inline-block rounded-full bg-white/15 px-3 py-1.5 text-[0.76rem] font-semibold">
          {t("Phase", "Phase")} {phase.current} • {tl(phaseDef.name)}
        </p>
        <h1 id="hero-title" className="mt-3.5 mb-2 text-[clamp(1.8rem,8vw,2.4rem)] leading-[1.02] font-bold">
          {!isRoutineDay
            ? t("Rest day", "Jour de repos")
            : allDoneToday
              ? t("Today's sessions done!", "Séances du jour terminées !")
              : profile.displayName
                ? `${t("Hello", "Bonjour")} ${profile.displayName}`
                : t("Today's session", "Séance du jour")}
        </h1>
        <p className="text-white/80">
          {dayName} • {enabledItems.length} {t("exercises", "exercices")} • {doneToday.size ? `${doneToday.size}/${enabledItems.length} ${t("done", "faits")}` : t("not started yet", "pas encore commencée")}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/session/" className={btnClass("light", "md")}>
            <Play size={17} fill="currentColor" /> {unfinished ? t("Resume session", "Reprendre la séance") : todaySessions.length ? t("New session", "Nouvelle séance") : t("Start", "Commencer")}
          </Link>
          <Link href="/symptoms/" className={btnClass("ghost", "md", "bg-white/12 text-white hover:bg-white/20")}>
            <Activity size={17} /> {t("Log symptoms", "Noter mes symptômes")}
          </Link>
        </div>
      </section>

      <AlertsPanel alerts={alerts} />
      <ProfileCheck />
      <BackupReminder />

      {/* Stat trio */}
      <div className="grid grid-cols-3 gap-2">
        <Link href="/history/" className="card press rounded-[var(--radius-sm)] px-3.5 py-3">
          <strong className="tabular block text-[1.45rem] tracking-[-0.03em]">
            {todaySessions.length}
            <small className="text-[0.8rem] font-semibold text-muted">/{plannedToday}</small>
          </strong>
          <span className="text-[0.78rem] text-muted">{t("Sessions today", "Séances du jour")}</span>
        </Link>
        <div className="card rounded-[var(--radius-sm)] px-3.5 py-3">
          <strong className="tabular block text-[1.45rem] tracking-[-0.03em]">
            {doneToday.size}
            <small className="text-[0.8rem] font-semibold text-muted">/{enabledItems.length}</small>
          </strong>
          <span className="text-[0.78rem] text-muted">{t("Exercises", "Exercices")}</span>
        </div>
        <Link href="/symptoms/" className="card press rounded-[var(--radius-sm)] px-3.5 py-3">
          <strong className="tabular block text-[1.45rem] tracking-[-0.03em]">
            {todayLog && (todayLog.painBefore != null || todayLog.painAfter != null) ? (
              <>
                <span style={{ color: todayLog.painBefore != null ? painColor(todayLog.painBefore) : undefined }}>{todayLog.painBefore ?? "—"}</span>
                <span className="text-muted">→</span>
                <span style={{ color: todayLog.painAfter != null ? painColor(todayLog.painAfter) : undefined }}>{todayLog.painAfter ?? "—"}</span>
              </>
            ) : (
              "—"
            )}
            <small className="text-[0.8rem] font-semibold text-muted">/10</small>
          </strong>
          <span className="text-[0.78rem] text-muted">{t("Pain today", "Douleur du jour")}</span>
        </Link>
      </div>
      <p className="px-1 text-xs text-muted">
        <CalendarClock size={13} className="mr-1 inline -translate-y-px" />
        {t("Next session", "Prochaine séance")} :{" "}
        <strong className="text-text">
          {next
            ? `${next.date.toDateString() === new Date().toDateString() ? t("today", "aujourd'hui") : next.date.toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { weekday: "long" })} ${t("at", "à")} ${next.date.toLocaleTimeString(lang === "fr" ? "fr-FR" : "en-GB", { hour: "2-digit", minute: "2-digit" })}`
            : t("none scheduled", "aucune prévue")}
        </strong>
        {weeksSinceSurgery != null && weeksSinceSurgery >= 0 && (
          <>
            {" "}
            · {t("week", "semaine")} {weeksSinceSurgery} {t("since surgery", "depuis l'opération")} ({t("for reference only", "à titre indicatif")})
          </>
        )}
      </p>

      <section className="pt-5" aria-labelledby="phase-title">
        <SectionTitle note={`${phase.current}/4`}>
          <span id="phase-title">{t("Recovery phase", "Phase de récupération")}</span>
        </SectionTitle>
        <Card>
          <PhaseCard alerts={alerts} />
        </Card>
      </section>

      {/* Status tiles */}
      <section className="pt-5" aria-labelledby="status-title">
        <SectionTitle note={latestM ? `${t("last measured", "dernière mesure")} ${formatDate(latestM.date, lang, { day: "numeric", month: "short" })}` : undefined}>
          <span id="status-title">{t("Where you are", "Où vous en êtes")}</span>
        </SectionTitle>
        <div className="grid grid-cols-2 gap-2">
          <Card className="rounded-[var(--radius-sm)] p-3.5">
            <div className="flex items-center justify-between gap-1 text-[0.78rem] text-muted">
              <span className="flex items-center gap-1">
                <Hand size={13} /> {t("Fingers", "Doigts")}
              </span>
              {latestM?.sample && <SampleBadge />}
            </div>
            {latestM ? (
              <>
                <div className="tabular mt-1 text-[1.45rem] font-bold tracking-[-0.03em]">{tip != null ? `${tip} cm` : "—"}</div>
                <div className="text-xs text-muted">
                  {t("fingertip-to-palm", "pulpe-paume")} · {t("fist", "poing")} {latestM.fist === "full" ? t("full", "complet") : latestM.fist === "partial" ? t("partial", "partiel") : latestM.fist === "unable" ? t("not possible", "impossible") : "—"}
                </div>
              </>
            ) : (
              <Link href="/mobility/" className="mt-1 block text-sm font-semibold text-accent-strong">
                {t("Add a measurement →", "Ajouter une mesure →")}
              </Link>
            )}
          </Card>
          <Card className="rounded-[var(--radius-sm)] p-3.5">
            <div className="flex items-center justify-between gap-1 text-[0.78rem] text-muted">
              <span className="flex items-center gap-1">
                <Ruler size={13} /> {t("Wrist", "Poignet")}
              </span>
              {latestM?.sample && <SampleBadge />}
            </div>
            {latestM && (latestM.wristExtension != null || latestM.wristFlexion != null) ? (
              <>
                <div className="tabular mt-1 text-[1.45rem] font-bold tracking-[-0.03em]">
                  {latestM.wristExtension ?? "—"}° <span className="text-base font-normal text-muted">/</span> {latestM.wristFlexion ?? "—"}°
                </div>
                <div className="text-xs text-muted">{t("extension / flexion", "extension / flexion")}</div>
              </>
            ) : (
              <Link href="/mobility/" className="mt-1 block text-sm font-semibold text-accent-strong">
                {t("Add a measurement →", "Ajouter une mesure →")}
              </Link>
            )}
          </Card>
          <Card className="col-span-2 flex items-center justify-between gap-3 rounded-[var(--radius-sm)] p-3.5">
            <div>
              <div className="flex items-center gap-1 text-[0.78rem] text-muted">
                <Droplets size={13} /> {t("Swelling", "Gonflement")}
              </div>
              <div className="text-[1.2rem] font-bold tracking-[-0.03em]">{latestLog ? levelLabel(latestLog.swelling, t) : "—"}</div>
            </div>
            <div className="text-right text-xs text-muted">
              {latestLog?.sample && <SampleBadge />}
              <div>{latestLog ? `${t("last logged", "dernière saisie")} ${formatDate(latestLog.date, lang, { day: "numeric", month: "short" })}` : t("No log yet", "Pas de saisie")}</div>
            </div>
          </Card>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5">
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
