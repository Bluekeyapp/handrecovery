"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Activity, CalendarClock, ChevronRight, Play, ShieldAlert, Stethoscope } from "lucide-react";
import { BackupReminder } from "@/components/Backup";
import { TrendChart } from "@/components/charts";
import { AlertsPanel } from "@/components/shared";
import { btnClass, Card, CardTitle, Notice, painColor } from "@/components/ui";
import { addDays, formatDate, todayISO } from "@/lib/dates";
import { getDB } from "@/lib/db";
import { getExercise } from "@/lib/exercises";
import { useAlerts, useKV, useSessions, useSymptoms } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { exerciseLock } from "@/lib/safety";
import { readActive } from "@/lib/sessions";
import { nextSession } from "@/lib/stats";

/** Only what matters today: the session, warnings, pain, the next appointment. The rest has its own screen. */
export default function Home() {
  const { t, lang } = usePrefs();
  const [profile] = useKV("profile");
  const [routine] = useKV("routine");
  const [clearance] = useKV("clearance");
  const symptoms = useSymptoms() ?? [];
  const sessions = useSessions() ?? [];
  const alerts = useAlerts();
  const today = todayISO();
  const appointment = useLiveQuery(async () => (await getDB().appointments.where("date").aboveOrEqual(today).toArray()).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0], [today]);
  const [unfinished, setUnfinished] = useState(false);
  useEffect(() => setUnfinished(!!readActive()), []);

  const locale = lang === "fr" ? "fr-FR" : "en-GB";
  const now = new Date();
  const doneToday = sessions.filter((s) => s.date === today && s.items.some((i) => !i.skipped));
  const planned = routine.days.includes(now.getDay()) ? routine.sessionsPerDay : 0;
  const available = routine.items.filter((i) => {
    const ex = getExercise(i.exerciseId);
    return i.enabled && ex && !exerciseLock(ex, clearance).locked;
  }).length;
  const next = nextSession(routine, now, sessions.filter((s) => s.date === today).map((s) => s.slot));
  const nextText = next && `${next.date.toDateString() === now.toDateString() ? t("today", "aujourd'hui") : next.date.toLocaleDateString(locale, { weekday: "long" })} ${t("at", "à")} ${next.date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;

  const log = symptoms.find((s) => s.date === today);
  const from = addDays(today, -13);
  const pain = useMemo(() => symptoms.filter((s) => s.date >= from).map((s) => ({ date: s.date, before: s.painBefore, after: s.painAfter })), [symptoms, from]);
  const value = (v: number | null | undefined) => <strong className="tabular text-[1.45rem]" style={{ color: v != null ? painColor(v) : undefined }}>{v ?? "—"}</strong>;

  return (
    <div className="space-y-3">
      <section className="hero animate-rise px-[22px] pt-6 pb-[22px]" aria-labelledby="hero-title">
        <p className="inline-block rounded-full bg-white/15 px-3 py-1.5 text-[0.76rem] font-semibold">
          {formatDate(today, lang, { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <h1 id="hero-title" className="mt-3.5 mb-2 text-[clamp(1.8rem,8vw,2.4rem)] leading-[1.02] font-bold">
          {planned === 0
            ? t("Rest day", "Jour de repos")
            : doneToday.length >= planned
              ? t("Today's sessions done!", "Séances du jour terminées !")
              : profile.displayName
                ? `${t("Hello", "Bonjour")} ${profile.displayName}`
                : t("Today's session", "Séance du jour")}
        </h1>
        <p className="text-white/80">
          {planned > 0 && `${doneToday.length}/${planned} ${t("sessions", "séances")} • `}
          {available} {t("exercises", "exercices")}
        </p>
        {nextText && (
          <p className="mt-1 text-sm text-white/80">
            <CalendarClock size={14} className="mr-1 inline -translate-y-px" />
            {t("Next:", "Prochaine :")} {nextText}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/session/" className={btnClass("light", "md")}>
            <Play size={17} fill="currentColor" /> {unfinished ? t("Resume session", "Reprendre la séance") : doneToday.length ? t("New session", "Nouvelle séance") : t("Start", "Commencer")}
          </Link>
          <Link href="/routine/" className={btnClass("ghost", "md", "bg-white/12 text-white hover:bg-white/20")}>
            {t("My routine", "Ma routine")}
          </Link>
        </div>
      </section>

      <AlertsPanel alerts={alerts} />
      {clearance.restrictions.trim() && (
        <Notice tone="neutral" icon={<ShieldAlert size={18} className="text-muted" />} title={t("Restrictions from your clinicians", "Restrictions de vos soignants")}>
          <span className="whitespace-pre-wrap">{clearance.restrictions}</span>
        </Notice>
      )}
      <BackupReminder />

      <Card>
        <CardTitle icon={<Activity size={18} />} action={<Link href="/symptoms/" className={btnClass("secondary", "sm")}>{t("Log", "Noter")}</Link>}>
          {t("Pain", "Douleur")}
        </CardTitle>
        <div className="mb-3 grid grid-cols-3 gap-2 text-center">
          {(
            [
              [t("This morning", "Ce matin"), log?.painMorning],
              [t("Before exercise", "Avant exercice"), log?.painBefore],
              [t("After exercise", "Après exercice"), log?.painAfter],
            ] as const
          ).map(([label, v]) => (
            <div key={label} className="rounded-[var(--radius-sm)] bg-surface-2 py-2">
              {value(v)}
              <div className="text-[0.72rem] text-muted">{label}</div>
            </div>
          ))}
        </div>
        {pain.length > 1 && <TrendChart data={pain} series={[{ key: "before", label: t("Before exercise", "Avant exercice") }, { key: "after", label: t("After exercise", "Après exercice") }]} yDomain={[0, 10]} height={170} />}
      </Card>

      <Link href="/records/?tab=appointments" className="card press flex items-center gap-3.5 p-4">
        <Stethoscope size={20} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">{t("Next appointment", "Prochain rendez-vous")}</span>
          <span className="block font-semibold">
            {appointment
              ? `${formatDate(appointment.date, lang, { weekday: "short", day: "numeric", month: "long" })}${appointment.time ? ` ${t("at", "à")} ${appointment.time}` : ""}`
              : t("None recorded — add one", "Aucun enregistré — en ajouter un")}
          </span>
          {appointment && (appointment.kind || appointment.clinician) && <span className="block text-sm text-muted">{[appointment.kind, appointment.clinician].filter(Boolean).join(" — ")}</span>}
        </span>
        <ChevronRight size={18} className="shrink-0 text-muted" />
      </Link>
    </div>
  );
}
