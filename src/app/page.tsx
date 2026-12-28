"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarClock, ListChecks, Play } from "lucide-react";
import { BackupReminder } from "@/components/Backup";
import { btnClass, Card, CardTitle } from "@/components/ui";
import { formatDate, todayISO } from "@/lib/dates";
import { CATEGORY_LABEL, getExercise } from "@/lib/exercises";
import { useKV, useSessions } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { readActive } from "@/lib/sessions";
import { nextExercises, planMinutes } from "@/lib/plan";
import { nextSession } from "@/lib/stats";

/** Only what matters today: the session and its exercises. */
export default function Home() {
  const { tl } = usePrefs();
  const [profile] = useKV("profile");
  const [routine] = useKV("routine");
  const sessions = useSessions() ?? [];
  const today = todayISO();
  const [unfinished, setUnfinished] = useState(false);
  useEffect(() => setUnfinished(!!readActive()), []);

  const now = new Date();
  const doneToday = sessions.filter((s) => s.date === today && s.items.some((i) => !i.skipped));
  const planned = routine.days.includes(now.getDay()) ? routine.sessionsPerDay : 0;
  const items = nextExercises(routine, sessions);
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
          {items.length} exercices • ≈ {planMinutes(items)} min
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
          Prochaine séance
        </CardTitle>
        <ul className="divide-y divide-border">
          {items.map((i) => {
            const ex = getExercise(i.exerciseId)!;
            return (
              <li key={i.exerciseId} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">{tl(ex.name)}</span>
                  <span className="block text-xs text-muted">{CATEGORY_LABEL[ex.category]}</span>
                </span>
                <span className="tabular shrink-0 text-xs text-muted">{ex.mode === "timed" ? `${i.minutes ?? 2} min` : `${i.sets}×${i.reps}`}</span>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
