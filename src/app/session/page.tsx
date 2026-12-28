"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Hand, OctagonAlert, Pause, Play, Plus, RotateCcw, SkipForward, Square, X } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useAlerts, useKV, useSessions } from "@/lib/hooks";
import { getExercise } from "@/lib/exercises";
import { exerciseLock, reducedDose } from "@/lib/safety";
import { hasFlare } from "@/lib/alerts";
import { clearActive, closestSlot, readActive, saveSession as storeSession, writeActive, type ActiveSession } from "@/lib/sessions";
import { formatDate, todayISO } from "@/lib/dates";
import { exerciseSeconds } from "@/lib/pace";
import { closeSound, playCue, setSound, soundOn, unlockSound } from "@/lib/cues";
import { EMPTY, driveOf, reducer, stepsOf, type PlanItem, type S } from "@/lib/player";
import { HandIllustration } from "@/components/HandIllustration";
import { CountdownRing } from "@/components/CountdownRing";
import { AlertsPanel } from "@/components/shared";
import { Badge, btnClass, Button, Card, cn, Field, Notice, PainScale, Segmented, Switch, Textarea } from "@/components/ui";

const PACE_KEY = "hr-pace";
const readSlow = () => {
  try {
    return localStorage.getItem(PACE_KEY) === "slow";
  } catch {
    return false;
  }
};

function fmt(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s}`;
}

export default function SessionPage() {
  const { t, tl, lang } = usePrefs();
  const [routine, , loaded] = useKV("routine");
  const [clearance, , clearanceLoaded] = useKV("clearance");
  const alerts = useAlerts();
  const flare = hasFlare(alerts);
  const urgent = alerts.some((a) => a.level === "urgent");
  const sessions = useSessions() ?? [];
  const today = todayISO();
  /** The day the session was started: it can be finished or saved after midnight. */
  const [sessionDate, setSessionDate] = useState(today);
  const doneSlots = sessions.filter((s) => s.date === sessionDate).map((s) => s.slot);

  const [stage, setStage] = useState<"pre" | "run" | "post" | "saved">("pre");
  const [painBefore, setPainBefore] = useState<number | null>(null);
  const [reduce, setReduce] = useState<boolean | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [painAfter, setPainAfter] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [stopReason, setStopReason] = useState("");
  const [stoppedEarly, setStoppedEarly] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const startedAt = useRef("");
  const awayMs = useRef(0);
  /** When the exercises ended, if the session is being saved later. */
  const endedAt = useRef("");
  const [pending, setPending] = useState<ActiveSession<S> | null>(null);
  useEffect(() => setPending(readActive<S>()), []);
  const [s, dispatch] = useReducer(reducer, EMPTY);

  const reduceLoad = reduce ?? flare;
  const effSlot = slot ?? closestSlot(routine.sessionTimes.slice(0, routine.sessionsPerDay), doneSlots, startedAt.current ? new Date(startedAt.current) : new Date());

  const plan: PlanItem[] = useMemo(
    () =>
      routine.items
        .filter((i) => i.enabled)
        .filter((i) => {
          const ex = getExercise(i.exerciseId);
          return ex && !exerciseLock(ex, clearance).locked; // locked exercises are never part of a session
        })
        .map((i) => {
          const ex = getExercise(i.exerciseId)!;
          const d = reduceLoad ? reducedDose(i.reps, i.sets, i.holdSec) : { reps: i.reps, sets: i.sets, holdSec: i.holdSec };
          const minutes = i.minutes ?? 2;
          return { exerciseId: i.exerciseId, ...d, restSec: i.restSec, minutes: reduceLoad ? Math.max(1, Math.floor(minutes / 2)) : minutes, mode: ex.mode };
        }),
    [routine, clearance, reduceLoad],
  );

  const planMin = Math.round(plan.reduce((n, p) => n + exerciseSeconds(getExercise(p.exerciseId)!.illustration, p), 0) / 60);

  // timer
  useEffect(() => {
    if (stage !== "run") return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      dispatch({ type: "tick", dt: now - last });
      last = now;
    }, 100);
    return () => clearInterval(id);
  }, [stage]);

  // keep the screen awake during a session
  useEffect(() => {
    if (stage !== "run") return;
    let lock: { release: () => Promise<void> } | null = null;
    let over = false;
    // The phone drops this whenever the app is left, so ask again on every return.
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock
        ?.request("screen")
        .then((l) => {
          if (over) l.release().catch(() => {});
          else lock = l;
        })
        .catch(() => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      lock?.release().catch(() => {});
    };
  }, [stage]);

  // One sound per step. The tap that starts or resumes also wakes the phone's sound.
  const [sound, setSoundOn] = useState(true);
  useEffect(() => setSoundOn(soundOn()), []);
  const wakeSound = () => {
    if (sound) unlockSound();
  };
  const cueNow = stage !== "run" || s.paused ? null : s.phase === "step" ? stepsOf(s)[s.seg].kind : s.phase === "exdone" ? "done" : null;
  useEffect(() => {
    if (sound && cueNow) playCue(cueNow);
  }, [sound, cueNow, s.idx, s.setNo, s.rep, s.seg]);
  useEffect(() => {
    if (stage !== "run") closeSound();
  }, [stage]);
  useEffect(() => closeSound, []);

  // Keep the unfinished session on the device, so a closed app or an empty battery loses nothing.
  const store = useCallback(() => {
    if (stage !== "run" && stage !== "post") return;
    writeActive<S>({ version: 1, date: sessionDate, startedAt: startedAt.current, savedAt: endedAt.current || new Date().toISOString(), awayMs: awayMs.current, stage, state: s, reducedLoad: reduceLoad, painBefore, painAfter, slot, notes, stopReason, stoppedEarly });
  }, [stage, sessionDate, s, reduceLoad, painBefore, painAfter, slot, notes, stopReason, stoppedEarly]);
  const storeNow = useRef(store);
  storeNow.current = store;
  // The countdown changes 10 times a second: write on real steps, and when the app is hidden or closed.
  useEffect(() => storeNow.current(), [stage, s.idx, s.phase, s.seg, s.setNo, s.rep, s.logs, s.paused, painBefore, painAfter, slot, notes, stopReason, stoppedEarly]);
  useEffect(() => {
    const fn = () => storeNow.current();
    document.addEventListener("visibilitychange", fn);
    window.addEventListener("pagehide", fn);
    return () => {
      document.removeEventListener("visibilitychange", fn);
      window.removeEventListener("pagehide", fn);
    };
  }, []);

  const restore = (p: ActiveSession<S>, how: "continue" | "save") => {
    startedAt.current = p.startedAt;
    setSessionDate(p.date);
    setReduce(p.reducedLoad);
    setPainBefore(p.painBefore);
    setPainAfter(p.painAfter);
    setSlot(p.slot);
    setNotes(p.notes);
    setStopReason(p.stopReason);
    const finished = p.stage === "post";
    setStoppedEarly(finished ? p.stoppedEarly : how === "save");
    if (how === "save" || finished) endedAt.current = p.savedAt;
    awayMs.current = p.awayMs + (how === "save" || finished ? 0 : Math.max(0, Date.now() - new Date(p.savedAt).getTime()));
    dispatch({ type: "restore", s: p.state });
    setPending(null);
    setStage(finished || how === "save" ? "post" : "run");
  };

  const start = () => {
    endedAt.current = "";
    awayMs.current = 0;
    setSessionDate(today);
    setReduce(reduceLoad); // an alert appearing later must not relabel a session already under way
    startedAt.current = new Date().toISOString();
    wakeSound();
    dispatch({ type: "init", plan, slow: readSlow() });
    setStage("run");
  };
  const next = () => {
    if (s.idx + 1 >= s.plan.length) {
      endedAt.current = new Date().toISOString();
      setStage("post");
    }
    else dispatch({ type: "next" });
  };
  const stop = () => {
    endedAt.current = new Date().toISOString();
    if (["prep", "step", "rest", "timed"].includes(s.phase)) dispatch({ type: "pause", v: true });
    setStoppedEarly(true);
    setStage("post");
  };
  /** Stop was pressed by mistake. The exercise waits, paused, exactly where it was. */
  const unstop = () => {
    awayMs.current += Math.max(0, Date.now() - new Date(endedAt.current).getTime());
    endedAt.current = "";
    setStoppedEarly(false);
    setStopReason("");
    setStage("run");
  };
  const saving = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const saveSession = async () => {
    if (saving.current) return; // a double tap must not save the session twice
    saving.current = true;
    try {
      await storeSession({ date: sessionDate, startedAt: startedAt.current, endedAt: endedAt.current || new Date().toISOString(), slot: effSlot, items: s.logs, painBefore, painAfter, reducedLoad: reduceLoad, stoppedEarly, stopReason, notes });
    } catch {
      saving.current = false; // still kept as an unfinished session
      setSaveFailed(true);
      return;
    }
    setStage("saved");
    clearActive();
  };

  if (!loaded || !clearanceLoaded) return null;

  // ---------------- UNFINISHED ----------------
  if (stage === "pre" && pending) {
    const done = pending.state.logs.filter((l) => l.repsDone > 0 || (l.minutesDone ?? 0) > 0).length;
    const allowed = pending.state.plan.every((p) => {
      const ex = getExercise(p.exerciseId);
      return ex && !exerciseLock(ex, clearance).locked;
    });
    const canContinue = pending.stage === "run" && pending.date === today && allowed && !urgent;
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-[2.1rem] leading-[1.05] font-bold">{t("Unfinished", "Séance")} <span className="serif">{t("session", "interrompue")}</span></h1>
          <Link href="/" className={btnClass("ghost", "icon")} aria-label={t("Close", "Fermer")}>
            <X size={22} />
          </Link>
        </div>
        <AlertsPanel alerts={alerts} compact />
        <Card>
          <p className="text-sm">
            {pending.date === today ? t("Started today at", "Commencée aujourd'hui à") : `${t("Started on", "Commencée le")} ${formatDate(pending.date, lang)} ${t("at", "à")}`}{" "}
            <strong className="tabular">{new Date(pending.startedAt).toLocaleTimeString(lang === "fr" ? "fr-FR" : "en-GB", { hour: "2-digit", minute: "2-digit" })}</strong>.
          </p>
          <p className="mt-1 text-sm text-muted">
            {done}/{pending.state.plan.length} {t("exercises started or done. Nothing was lost.", "exercices commencés ou faits. Rien n'a été perdu.")}
          </p>
          <div className="mt-4 grid gap-2">
            {canContinue && (
              <Button size="lg" onClick={() => restore(pending, "continue")}>
                <RotateCcw size={18} /> {t("Continue where I stopped", "Reprendre où j'en étais")}
              </Button>
            )}
            <Button size="lg" variant={canContinue ? "outline" : "primary"} onClick={() => restore(pending, "save")}>
              {t("Save what I did", "Enregistrer ce que j'ai fait")}
            </Button>
            <Button
              variant="ghost"
              className="text-danger"
              onClick={() => {
                if (!confirm(t("Discard this unfinished session? This cannot be undone.", "Abandonner cette séance interrompue ? C'est définitif."))) return;
                clearActive();
                setPending(null);
              }}
            >
              {t("Discard it", "L'abandonner")}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // ---------------- PRE ----------------
  if (stage === "pre") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-[2.1rem] leading-[1.05] font-bold">{t("Rehab", "Séance de")} <span className="serif">{t("session", "rééducation")}</span></h1>
          <Link href="/" className={btnClass("ghost", "icon")} aria-label={t("Close", "Fermer")}>
            <X size={22} />
          </Link>
        </div>
        <AlertsPanel alerts={alerts} compact />
        {urgent && (
          <Notice tone="danger" icon={<OctagonAlert size={18} className="text-danger" />} title={t("Consider pausing exercises", "Envisagez de suspendre les exercices")}>
            {t("You recorded a change that should be assessed by a clinician. It may be wiser not to exercise until you have spoken with them.", "Vous avez noté un changement qui doit être évalué par un clinicien. Il peut être plus prudent de ne pas faire d'exercices avant de lui avoir parlé.")}
          </Notice>
        )}
        <Card>
          <div className="mb-2 text-sm font-semibold">
            {t("Today's plan", "Programme du jour")} · {plan.length} {t("exercises", "exercices")}{plan.length > 0 && ` · ≈ ${planMin} min`}
          </div>
          {plan.length === 0 && !clearance.movementAuthorised ? (
            <p className="text-sm">
              {t("Exercises are locked until you record that a doctor or physiotherapist has allowed gentle movement.", "Les exercices sont verrouillés tant que vous n'avez pas enregistré qu'un médecin ou un kiné a autorisé le mouvement doux.")}{" "}
              <Link className="font-semibold text-accent" href="/records/?tab=clearance">{t("Record their answer", "Enregistrer leur réponse")}</Link>
            </p>
          ) : plan.length === 0 ? (
            <p className="text-sm text-muted">{t("No available exercises in your routine.", "Aucun exercice disponible dans votre routine.")} <Link className="text-accent" href="/routine/">{t("Edit routine", "Modifier la routine")}</Link></p>
          ) : (
            <ol className="divide-y divide-border">
              {plan.map((p, i) => (
                <li key={p.exerciseId} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    <span className="tabular mr-2 text-muted">{i + 1}.</span>
                    {tl(getExercise(p.exerciseId)!.name)}
                  </span>
                  <span className="tabular text-muted">{p.mode === "timed" ? `${p.minutes} min` : `${p.sets}×${p.reps}`}</span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-1 border-t border-border pt-2">
            <Switch
              checked={reduceLoad}
              onChange={setReduce}
              label={t("Lighter session", "Séance allégée")}
              description={t("Fewer repetitions, for a flare. Pain at 7/10 or more: choose this, or rest today.", "Moins de répétitions, en cas de poussée. Douleur à 7/10 ou plus : choisissez-la, ou reposez-vous.")}
            />
          </div>
        </Card>
        <Button size="lg" className="w-full" disabled={plan.length === 0} onClick={start}>
          <Play size={20} /> {t("Begin", "Commencer")}
        </Button>
        <p className="text-center text-xs text-muted">{t("Move within a comfortable range. Stop if you feel sharp or rising pain.", "Bougez dans une amplitude confortable. Arrêtez en cas de douleur vive ou croissante.")}</p>
      </div>
    );
  }

  // ---------------- RUN ----------------
  if (stage === "run") {
    const it = s.plan[s.idx];
    const ex = getExercise(it.exerciseId)!;
    const log = s.logs[s.idx];
    const step = s.phase === "step" ? stepsOf(s)[s.seg] : null;
    const cue = s.paused
      ? t("Paused", "En pause")
      : s.phase === "prep"
        ? t("Get your hand in place", "Placez votre main")
        : s.phase === "manual"
          ? t("Tap after each repetition", "Touchez après chaque répétition")
          : s.phase === "timed"
            ? t("Practise gently", "Pratiquez en douceur")
            : step?.kind === "hold"
              ? t("Hold — keep breathing", "Tenez — respirez")
              : step?.kind === "return"
                ? t("Return slowly", "Revenez lentement")
                : step?.kind === "relax"
                  ? t("Relax your hand", "Relâchez la main")
                  : t("Move slowly", "Bougez lentement");
        return (
      <div className="flex min-h-[calc(100dvh-var(--top-strip)-var(--safe-bottom)-22px)] flex-col">
        {/* Segmented progress, one segment per exercise (Elo Fitness player) */}
        <div className="mb-3 flex items-center gap-3">
          <div className="flex flex-1 gap-1" aria-label={`${s.idx + 1}/${s.plan.length}`} role="img">
            {s.plan.map((_, i) => (
              <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < s.idx || (i === s.idx && s.phase === "exdone") ? "bg-accent-fill" : i === s.idx ? "bg-[color-mix(in_srgb,var(--accent)_45%,var(--surface-2))]" : "bg-surface-2")} />
            ))}
          </div>
          <Button size="sm" variant="outline" className="text-danger" onClick={stop}>
            <Square size={14} /> {t("Stop", "Arrêter")}
          </Button>
        </div>

        <p className="text-[0.78rem] font-bold tracking-[0.08em] text-accent-strong uppercase">
          {t("Exercise", "Exercice")} {s.idx + 1}/{s.plan.length}
        </p>
        <h1 className="text-[1.7rem] leading-tight font-bold">{tl(ex.name)}</h1>
        <p className="text-sm text-muted">{tl(ex.area)}</p>

        <div className="card my-3 p-2">
          <HandIllustration kind={ex.illustration} size={s.phase === "ready" ? "lg" : "md"} controls={s.phase !== "exdone"} playing={!s.paused} holdSec={it.mode === "timed" ? 1 : it.holdSec} slow={s.slow} drive={driveOf(s)} />
        </div>

        <button type="button" onClick={() => setShowSteps((x) => !x)} className="flex items-center gap-1 text-sm font-medium text-accent">
          <ChevronDown size={16} className={cn("transition-transform", showSteps && "rotate-180")} /> {showSteps ? t("Hide steps", "Masquer les étapes") : t("Show steps", "Voir les étapes")}
        </button>
        {showSteps && (
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            {ex.steps.map((st, i) => (
              <li key={i}>{tl(st)}</li>
            ))}
          </ol>
        )}

        <div className="mt-auto pt-2 md:mt-2">
          {s.phase === "exdone" ? (
            <Card className="text-center">
              <CheckCircle2 size={36} className="mx-auto text-ok" />
              <div className="mt-1 font-semibold">{t("Exercise complete", "Exercice terminé")}</div>
              <div className="mx-auto mt-3 max-w-xs text-left">
                <Switch checked={log.discomfort} onChange={(v) => dispatch({ type: "discomfort", v })} label={t("This exercise caused discomfort", "Cet exercice a causé une gêne")} />
              </div>
              <Button size="lg" className="mt-3 w-full" onClick={next}>
                {s.idx + 1 >= s.plan.length ? t("Finish session", "Terminer la séance") : t("Next exercise", "Exercice suivant")}
              </Button>
            </Card>
          ) : s.phase === "ready" ? (
            <div className="space-y-3">
              <p className="text-center text-sm">{tl(ex.start)}</p>
              {it.mode === "reps" && (
                <div className="space-y-3">
                  <Switch checked={s.guided} onChange={(v) => dispatch({ type: "guided", v })} label={t("Guided pace", "Rythme guidé")} description={t("Counts and times each repetition for you", "Compte et chronomètre chaque répétition")} />
                  {s.guided && (
                    <Switch
                      checked={s.slow}
                      onChange={(v) => {
                        dispatch({ type: "slow", v });
                        try {
                          localStorage.setItem(PACE_KEY, v ? "slow" : "normal");
                        } catch {
                          /* the choice still applies to this session */
                        }
                      }}
                      label={t("Slower movements", "Mouvements plus lents")}
                      description={t("6 seconds to move instead of 4", "6 secondes pour bouger au lieu de 4")}
                    />
                  )}
                </div>
              )}
              <Switch
                checked={sound}
                onChange={(v) => {
                  setSoundOn(v);
                  setSound(v);
                  if (v) unlockSound();
                  else closeSound();
                }}
                label={t("Sounds", "Sons")}
                description={t("One per step. Pauses your music.", "Un par étape. Met la musique en pause.")}
              />
              {/* Always within thumb reach, above the home indicator */}
              <div className="sticky bottom-[calc(var(--safe-bottom)+8px)] z-10">
                <Button size="lg" className="w-full" onClick={() => { wakeSound(); dispatch({ type: "begin" }); }}>
                  <Play size={20} /> {t("Start", "Démarrer")} · {it.mode === "timed" ? `${it.minutes} min` : `${it.sets}×${it.reps}`}
                </Button>
              </div>
              <Button variant="ghost" className="w-full" onClick={() => dispatch({ type: "skip" })}>
                <SkipForward size={16} /> {t("Skip this exercise", "Passer cet exercice")}
              </Button>
            </div>
          ) : (
            <div>
              {s.phase === "rest" ? (
                // Full-screen rest in the page colour, so the top matches every other screen.
                <div className="rest-screen fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 px-6 pt-[var(--top-strip)] pb-[calc(24px+var(--safe-bottom))] text-center">
                  <span className="rounded-full bg-accent-soft text-accent-strong px-3.5 py-1.5 text-[0.8rem] font-bold tracking-[0.08em] uppercase">{s.paused ? t("Paused", "En pause") : t("Rest", "Repos")}</span>
                  <CountdownRing fraction={it.restSec ? s.remaining / (it.restSec * 1000) : 0} size={230}>
                    <div className="tabular text-[3.6rem] leading-none font-bold tracking-[-0.04em]">{fmt(s.remaining)}</div>
                    <div className="mt-1 text-sm text-muted">{t("seconds", "secondes")}</div>
                  </CountdownRing>
                  <div>
                    <div className="text-muted">{t("Next", "Ensuite")}</div>
                    <div className="text-xl font-bold">
                      {tl(ex.name)} · {t("set", "série")} {s.setNo}/{it.sets}
                    </div>
                  </div>
                  <div className="flex w-full max-w-sm gap-2">
                    <Button variant="outline" size="lg" className="flex-1" onClick={() => { wakeSound(); dispatch({ type: "pause", v: !s.paused }); }}>
                      {s.paused ? <Play size={19} /> : <Pause size={19} />} {s.paused ? t("Resume", "Reprendre") : t("Pause", "Pause")}
                    </Button>
                    <Button variant="primary" size="lg" className="flex-1" onClick={() => dispatch({ type: "skipRest" })}>
                      <SkipForward size={19} /> {t("Skip rest", "Passer")}
                    </Button>
                  </div>
                  <Button variant="ghost" size="sm" onClick={stop}>
                    <Square size={14} /> {t("Stop session", "Arrêter la séance")}
                  </Button>
                </div>
              ) : (
                <div className="text-center">
                  <span aria-live="polite" className={cn("inline-block rounded-full px-3 py-1 text-[0.72rem] font-bold tracking-[0.06em] uppercase", step?.kind === "hold" && !s.paused ? "bg-accent-fill text-accent-text" : "bg-accent-soft text-accent-strong")}>{cue}</span>
                  {it.mode === "timed" ? (
                    <div className="mt-3">
                      <CountdownRing fraction={it.minutes ? s.remaining / (it.minutes * 60000) : 0} size={150}>
                        <div className="tabular text-[2.4rem] leading-none font-bold tracking-[-0.04em]">{fmt(s.remaining)}</div>
                        <div className="mt-1 text-sm text-muted">{t("remaining", "restant")}</div>
                      </CountdownRing>
                    </div>
                  ) : s.phase !== "manual" ? (
                    <div className="mt-3">
                      <CountdownRing fraction={s.total ? s.remaining / s.total : 0} size={120}>
                        <div className="tabular text-[2.4rem] leading-none font-bold tracking-[-0.04em]">{fmt(s.remaining)}</div>
                        <div className="mt-1 text-sm text-muted">
                          {t("rep", "rép.")} {s.rep + 1}/{it.reps}
                        </div>
                      </CountdownRing>
                    </div>
                  ) : (
                    <div className="mt-1">
                      <div key={s.rep} className="animate-pop tabular text-[clamp(4.5rem,24vw,6.5rem)] leading-none font-black tracking-[-0.05em] text-accent">
                        {s.rep}
                        <span className="text-[0.4em] font-bold text-muted">/{it.reps}</span>
                      </div>
                    </div>
                  )}
                  {it.mode === "reps" && (
                    <div className="tabular mt-2 text-sm font-semibold text-muted">
                      {t("Set", "Série")} {s.setNo}/{it.sets}
                    </div>
                  )}
                </div>
              )}
              <div className="mt-3 grid grid-cols-[1fr_1.4fr_1fr] gap-2">
                <Button variant="outline" size="lg" className="px-3" onClick={() => { wakeSound(); dispatch({ type: "pause", v: !s.paused }); }}>
                  {s.paused ? <Play size={19} /> : <Pause size={19} />}
                  {s.paused ? t("Resume", "Reprendre") : t("Pause", "Pause")}
                </Button>
                {s.phase === "manual" ? (
                  <Button variant="accent" size="lg" onClick={() => dispatch({ type: "rep" })} aria-label={t("Count a repetition", "Compter une répétition")}>
                    <Plus size={22} /> {t("Rep", "Rép.")}
                  </Button>
                ) : (
                  <div />
                )}
                <Button variant="outline" size="lg" className="px-3" onClick={() => dispatch({ type: "skip" })} aria-label={t("End this exercise", "Terminer cet exercice")}>
                  <SkipForward size={19} /> {t("Next", "Suivant")}
                </Button>
              </div>
            </div>
          )}
          <p className="mt-3 text-center text-xs text-muted">{t("Sharp, shooting or rising pain? Press Stop.", "Douleur vive, lancinante ou croissante ? Appuyez sur Arrêter.")}</p>
        </div>
      </div>
    );
  }

  // ---------------- POST ----------------
  if (stage === "post") {
    const done = s.logs.filter((l) => !l.skipped && (l.repsDone > 0 || (l.minutesDone ?? 0) > 0));
    const mins = Math.max(1, Math.round(((endedAt.current ? new Date(endedAt.current).getTime() : Date.now()) - new Date(startedAt.current).getTime() - awayMs.current) / 60000));
    return (
      <div className="space-y-4">
        <h1 className="text-[1.9rem] leading-tight font-bold">{stoppedEarly ? t("Session stopped", "Séance arrêtée") : t("Session complete", "Séance terminée")}</h1>
        {stoppedEarly && sessionDate === today && !urgent && (
          <Button variant="outline" size="lg" className="w-full" onClick={unstop}>
            <RotateCcw size={18} /> {t("Stopped by mistake? Go back", "Arrêtée par erreur ? Reprendre")}
          </Button>
        )}
        <Card>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <div className="tabular text-2xl font-semibold">{done.length}</div>
              <div className="text-xs text-muted">{t("exercises done", "exercices faits")}</div>
            </div>
            <div>
              <div className="tabular text-2xl font-semibold">{s.logs.reduce((a, l) => a + l.repsDone, 0)}</div>
              <div className="text-xs text-muted">{t("repetitions", "répétitions")}</div>
            </div>
            <div>
              <div className="tabular text-2xl font-semibold">{mins}</div>
              <div className="text-xs text-muted">min</div>
            </div>
          </div>
          {reduceLoad && <Badge tone="info" className="mt-3">{t("Reduced load", "Charge allégée")}</Badge>}
        </Card>
        {stoppedEarly && (
          <Card>
            <Field label={t("Why did you stop?", "Pourquoi avez-vous arrêté ?")}>
              <Segmented size="sm" value={stopReason} onChange={setStopReason} options={[{ value: "pain", label: t("Pain", "Douleur") }, { value: "swelling", label: t("Swelling", "Gonflement") }, { value: "fatigue", label: t("Fatigue", "Fatigue") }, { value: "other", label: t("Other", "Autre") }]} />
            </Field>
          </Card>
        )}
        <Card>
          <Field label={t("Pain before you started (0–10)", "Douleur avant de commencer (0–10)")} className="mb-4">
            <PainScale value={painBefore} onChange={setPainBefore} label={t("Pain before", "Douleur avant")} />
          </Field>
          <Field label={t("Pain now, after exercise (0–10)", "Douleur maintenant, après l'exercice (0–10)")}>
            <PainScale value={painAfter} onChange={setPainAfter} />
          </Field>
          {painAfter != null && painBefore != null && painAfter - painBefore >= 3 && (
            <Notice tone="warn" className="mt-3">
              {t("Pain increased noticeably. Rest, and consider a lighter dose next time. If it does not settle, contact your physiotherapist or doctor.", "La douleur a nettement augmenté. Reposez-vous et envisagez un dosage plus léger la prochaine fois. Si elle ne se calme pas, contactez votre kiné ou votre médecin.")}
            </Notice>
          )}
          <div className="mt-4">
            <div className="mb-1.5 text-sm font-medium">{t("Exercises that caused discomfort", "Exercices ayant causé une gêne")}</div>
            <div className="flex flex-wrap gap-1.5">
              {s.logs.map((l, i) => (
                <button key={l.exerciseId} type="button" aria-pressed={l.discomfort} onClick={() => dispatch({ type: "toggleDiscomfort", i })} className={cn("rounded-full border px-3 py-1.5 text-sm", l.discomfort ? "border-warn bg-warn-soft text-warn" : "border-border")}>
                  {tl(getExercise(l.exerciseId)!.name)}
                </button>
              ))}
            </div>
          </div>
          <Field label={t("Notes (optional)", "Notes (facultatif)")} className="mt-4">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("How did your hand feel?", "Comment s'est sentie votre main ?")} />
          </Field>
        </Card>
        {routine.sessionsPerDay > 1 && (
          <Card>
            <Field label={t("Which session is this?", "Quelle séance est-ce ?")}>
              <Segmented
                size="sm"
                value={effSlot}
                onChange={setSlot}
                options={[...routine.sessionTimes.slice(0, routine.sessionsPerDay).map((tm, i) => ({ value: i, label: `${i + 1} · ${tm}${doneSlots.includes(i) ? " ✓" : ""}` })), { value: -1, label: t("Extra", "Supplémentaire") }]}
              />
            </Field>
          </Card>
        )}
        {saveFailed && <Notice tone="danger">{t("The session could not be saved. Free some space on your phone, then try again.", "La séance n'a pas pu être enregistrée. Libérez de la place sur votre téléphone, puis réessayez.")}</Notice>}
        <Button size="lg" className="w-full" onClick={saveSession}>
          {t("Save session", "Enregistrer la séance")}
        </Button>
      </div>
    );
  }

  // ---------------- SAVED ----------------
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center">
      <Hand size={44} className="text-accent" />
      <h1 className="mt-3 text-[1.9rem] leading-tight font-bold">{t("Saved", "Enregistré")}</h1>
      <p className="mt-1 max-w-sm text-sm text-muted">
        {stopReason === "pain" || stopReason === "swelling" || (painAfter ?? 0) >= 6
          ? t("Rest your hand now. If pain or swelling does not settle, or you notice anything unusual, contact your physiotherapist or doctor. Consider a lighter dose next time.", "Reposez votre main. Si la douleur ou le gonflement ne se calme pas, ou si vous remarquez quelque chose d'inhabituel, contactez votre kinésithérapeute ou votre médecin. Envisagez une dose plus légère la prochaine fois.")
          : t("Well done for looking after your hand. Remember to record how it feels tomorrow morning.", "Bravo d'avoir pris soin de votre main. Pensez à noter comment elle se sent demain matin.")}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/symptoms/" className={btnClass("outline")}>
          {t("Log other symptoms", "Noter d'autres symptômes")}
        </Link>
        <Link href="/" className={btnClass()}>
          {t("Back to dashboard", "Retour au tableau de bord")}
        </Link>
      </div>
    </div>
  );
}

