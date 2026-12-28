"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarClock, CheckCircle2, ChevronRight, Circle, ListChecks, Play, Stethoscope } from "lucide-react";
import { BackupReminder } from "@/components/Backup";
import { btnClass, Card, CardTitle, cn } from "@/components/ui";
import { formatDate, todayISO } from "@/lib/dates";
import { getDB } from "@/lib/db";
import { getExercise } from "@/lib/exercises";
import { useKV, useSessions } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { readActive } from "@/lib/sessions";
import { nextSession } from "@/lib/stats";

/** Only what matters today: the session, its exercises, the next appointment. */
export default function Home() {
  const { tl } = usePrefs();
  const [profile] = useKV("profile");
  const [routine] = useKV("routine");
  const sessions = useSessions() ?? [];
  const today = todayISO();
  const appointment = useLiveQuery(async () => (await getDB().appointments.where("date").aboveOrEqual(today).toArray()).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0], [today]);
  const [unfinished, setUnfinished] = useState(false);
  useEffect(() => setUnfinished(!!readActive()), []);

  const now = new Date();
  const doneToday = sessions.filter((s) => s.date === today && s.items.some((i) => !i.skipped));
  const planned = routine.days.includes(now.getDay()) ? routine.sessionsPerDay : 0;
  const items = routine.items.filter((i) => i.enabled && getExercise(i.exerciseId));
  const done = new Set(doneToday.flatMap((s) => s.items.filter((i) => i.repsDone > 0 || (i.minutesDone ?? 0) > 0).map((i) => i.exerciseId)));
  const next = nextSession(routine, now, sessions.filter((s) => s.date === today).map((s) => s.slot));
  const nextText = next && `${next.date.toDateString() === now.toDateString() ? "aujourd'hui" : next.date.toLocaleDateString("fr-FR", { weekday: "long" })} à ${next.date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;

  return (
    <div className="space-y-3">
      <section className="hero animate-rise px-[22px] pt-6 pb-[22px]" aria-labelledby="hero-title">
        <p className="inline-block rounded-full bg-white/15 px-3 py-1.5 text-[0.76rem] font-semibold">{formatDate(today, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 id="hero-title" className="mt-3.5 mb-2 text-[clamp(1.8rem,8vw,2.4rem)] leading-[1.02] font-bold">
          {planned === 0 ? "Jour libre" : doneToday.length >= planned ? "Séances du jour terminées !" : profile.displayName ? `Bonjour ${profile.displayName}` : "Séance du jour"}
        </h1>
        <p className="text-white/80">
          {planned > 0 && `${doneToday.length}/${planned} séances • `}
          {items.length} exercices
        </p>
        {nextText && (
          <p className="mt-1 text-sm text-white/80">
            <CalendarClock size={14} className="mr-1 inline -translate-y-px" />
            Prochaine : {nextText}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/session/" className={btnClass("light", "md")}>
            <Play size={17} fill="currentColor" /> {unfinished ? "Reprendre la séance" : doneToday.length ? "Nouvelle séance" : "Commencer"}
          </Link>
        </div>
      </section>

      <BackupReminder />

      <Card>
        <CardTitle icon={<ListChecks size={18} />} action={<Link href="/routine/" className={btnClass("secondary", "sm")}>Modifier</Link>}>
          Ma routine
        </CardTitle>
        <ul className="divide-y divide-border">
          {items.map((i) => {
            const ex = getExercise(i.exerciseId)!;
            const ok = done.has(i.exerciseId);
            return (
              <li key={i.exerciseId} className="flex items-center gap-3 py-2">
                {ok ? <CheckCircle2 size={19} className="shrink-0 text-ok" /> : <Circle size={19} className="shrink-0 text-border" />}
                <span className={cn("flex-1 text-sm", ok && "text-muted")}>{tl(ex.name)}</span>
                <span className="tabular text-xs text-muted">{ex.mode === "timed" ? `${i.minutes ?? 2} min` : `${i.sets}×${i.reps}`}</span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Link href="/records/" className="card press flex items-center gap-3.5 p-4">
        <Stethoscope size={20} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">Prochain rendez-vous</span>
          <span className="block font-semibold">{appointment ? `${formatDate(appointment.date, { weekday: "short", day: "numeric", month: "long" })}${appointment.time ? ` à ${appointment.time}` : ""}` : "Aucun"}</span>
          {appointment && (appointment.kind || appointment.clinician) && <span className="block text-sm text-muted">{[appointment.kind, appointment.clinician].filter(Boolean).join(" — ")}</span>}
        </span>
        <ChevronRight size={18} className="shrink-0 text-muted" />
      </Link>
    </div>
  );
}
