"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Flame, Hand, Pause, Play, Plus, RotateCcw, SkipForward, Square, X } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV, useSessions } from "@/lib/hooks";
import { getExercise } from "@/lib/exercises";
import { clearActive, closestSlot, readActive, saveSession as storeSession, writeActive, type ActiveSession } from "@/lib/sessions";
import { formatDate, todayISO } from "@/lib/dates";
import { exerciseSeconds, lighterDose } from "@/lib/pace";
import { nextExercises } from "@/lib/plan";
import { syncPush } from "@/lib/push";
import { closeSound, playCue, setSound, soundOn, unlockSound } from "@/lib/cues";
import { EMPTY, driveOf, reducer, stepsOf, type PlanItem, type S } from "@/lib/player";
import { HandIllustration } from "@/components/HandIllustration";
import { CountdownRing } from "@/components/CountdownRing";
import { LateralityTrainer } from "@/components/LateralityTrainer";
import { Badge, btnClass, Button, Card, cn, Field, Notice, Segmented, Switch } from "@/components/ui";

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
  const { tl } = usePrefs();
  const [routine, , loaded] = useKV("routine");
  const saved = useSessions();
  const sessions = useMemo(() => saved ?? [], [saved]);
  const today = todayISO();
  /** The day the session was started: it can be finished or saved after midnight. */
  const [sessionDate, setSessionDate] = useState(today);
  const doneSlots = sessions.filter((s) => s.date === sessionDate).map((s) => s.slot);

  const [stage, setStage] = useState<"pre" | "run" | "post" | "saved">("pre");
  const [reduceLoad, setReduce] = useState(false);
  const [slot, setSlot] = useState<number | null>(null);
  const [stoppedEarly, setStoppedEarly] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [trainer, setTrainer] = useState(false);
  const startedAt = useRef("");
  const awayMs = useRef(0);
  /** When the exercises ended, if the session is being saved later. */
  const endedAt = useRef("");
  const [pending, setPending] = useState<ActiveSession<S> | null>(null);
  useEffect(() => setPending(readActive<S>()), []);
  const [s, dispatch] = useReducer(reducer, EMPTY);

  const effSlot = slot ?? closestSlot(routine.sessionTimes.slice(0, routine.sessionsPerDay), doneSlots, startedAt.current ? new Date(startedAt.current) : new Date());

  const plan: PlanItem[] = useMemo(
    () =>
      nextExercises(routine, sessions).map((i) => {
          const ex = getExercise(i.exerciseId)!;
          const d = reduceLoad ? lighterDose(i.reps, i.sets, i.holdSec) : { reps: i.reps, sets: i.sets, holdSec: i.holdSec };
          const minutes = i.minutes ?? 2;
          return { exerciseId: i.exerciseId, ...d, restSec: i.restSec, minutes: reduceLoad ? Math.max(1, Math.floor(minutes / 2)) : minutes, mode: ex.mode };
        }),
    [routine, sessions, reduceLoad],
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
    writeActive<S>({ version: 1, date: sessionDate, startedAt: startedAt.current, savedAt: endedAt.current || new Date().toISOString(), awayMs: awayMs.current, stage, state: s, reducedLoad: reduceLoad, slot, stoppedEarly });
  }, [stage, sessionDate, s, reduceLoad, slot, stoppedEarly]);
  const storeNow = useRef(store);
  storeNow.current = store;
  // The countdown changes 10 times a second: write on real steps, and when the app is hidden or closed.
  useEffect(() => storeNow.current(), [stage, s.idx, s.phase, s.seg, s.setNo, s.rep, s.logs, s.paused, slot, stoppedEarly]);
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
    setSlot(p.slot);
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
    startedAt.current = new Date().toISOString();
    wakeSound();
    dispatch({ type: "init", plan, slow: readSlow() });
    setStage("run");
    // The session is under way: no reminder for it. A moment later, once it is written on the phone.
    setTimeout(() => syncPush().catch(() => {}), 1000);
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
    setStage("run");
  };
  const saving = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const saveSession = async () => {
    if (saving.current) return; // a double tap must not save the session twice
    saving.current = true;
    try {
      await storeSession({ date: sessionDate, startedAt: startedAt.current, endedAt: endedAt.current || new Date().toISOString(), slot: effSlot, items: s.logs, reducedLoad: reduceLoad, stoppedEarly, notes: "" });
    } catch {
      saving.current = false; // still kept as an unfinished session
      setSaveFailed(true);
      return;
    }
    setStage("saved");
    clearActive();
  };

  if (!loaded || !saved) return null;

  // ---------------- UNFINISHED ----------------
  if (stage === "pre" && pending) {
    const done = pending.state.logs.filter((l) => l.repsDone > 0 || (l.minutesDone ?? 0) > 0).length;
    const canContinue = pending.stage === "run" && pending.state.plan.every((p) => getExercise(p.exerciseId));
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-[2.1rem] leading-[1.05] font-bold">Séance <span className="serif">interrompue</span></h1>
          <Link href="/" className={btnClass("ghost", "icon")} aria-label="Fermer">
            <X size={22} />
          </Link>
        </div>
        <Card>
          <p className="text-sm">
            {pending.date === today ? "Commencée aujourd'hui à" : `Commencée le ${formatDate(pending.date)} à`}{" "}
            <strong className="tabular">{new Date(pending.startedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</strong>.
          </p>
          <p className="mt-1 text-sm text-muted">
            {done}/{pending.state.plan.length} exercices commencés ou faits. Rien n'a été perdu.
          </p>
          <div className="mt-4 grid gap-2">
            {canContinue && (
              <Button size="lg" onClick={() => restore(pending, "continue")}>
                <RotateCcw size={18} /> Reprendre où j'en étais
              </Button>
            )}
            <Button size="lg" variant={canContinue ? "outline" : "primary"} onClick={() => restore(pending, "save")}>
              Enregistrer ce que j'ai fait
            </Button>
            <Button
              variant="ghost"
              className="text-danger"
              onClick={() => {
                if (!confirm("Abandonner cette séance interrompue ? C'est définitif.")) return;
                clearActive();
                setPending(null);
              }}
            >
              L'abandonner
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
          <h1 className="text-[2.1rem] leading-[1.05] font-bold">Séance de <span className="serif">rééducation</span></h1>
          <Link href="/" className={btnClass("ghost", "icon")} aria-label="Fermer">
            <X size={22} />
          </Link>
        </div>
        {routine.heat && (
          <Notice tone="neutral" icon={<Flame size={18} className="text-accent" />} title="Réchauffez d'abord votre main">
            5 à 10 minutes, avec une serviette ou de l&apos;eau chaude, jamais brûlante. Passez si la chaleur vous gêne aujourd&apos;hui.
          </Notice>
        )}
        <Card>
          <div className="mb-2 text-sm font-semibold">
            Programme du jour · {plan.length} exercices{plan.length > 0 && ` · ≈ ${planMin} min`}
          </div>
          {plan.length === 0 ? (
            <p className="text-sm text-muted">Aucun exercice disponible dans votre routine. <Link className="text-accent" href="/routine/">Modifier la routine</Link></p>
          ) : (
            <ol className="divide-y divide-border">
              {plan.map((p, i) => (
                <li key={p.exerciseId} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>
                    <span className="tabular mr-2 text-muted">{i + 1}.</span>
                    {tl(getExercise(p.exerciseId)!.name)}
                  </span>
                  <span className="tabular shrink-0 text-muted">{p.mode === "timed" ? `${p.minutes} min` : `${p.sets}×${p.reps}`}</span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-1 border-t border-border pt-2">
            <Switch
              checked={reduceLoad}
              onChange={setReduce}
              label="Séance allégée"
              description="Moitié moins de répétitions."
            />
          </div>
        </Card>
        <Button size="lg" className="w-full" disabled={plan.length === 0} onClick={start}>
          <Play size={20} /> Commencer
        </Button>
      </div>
    );
  }

  // ---------------- RUN ----------------
  if (stage === "run") {
    const it = s.plan[s.idx];
    const ex = getExercise(it.exerciseId)!;
    const step = s.phase === "step" ? stepsOf(s)[s.seg] : null;
    const cue = s.paused
      ? "En pause"
      : s.phase === "prep"
        ? "Placez votre main"
        : s.phase === "manual"
          ? "Touchez après chaque répétition"
          : s.phase === "timed"
            ? "Pratiquez en douceur"
            : step?.kind === "hold"
              ? "Tenez — respirez"
              : step?.kind === "return"
                ? "Revenez lentement"
                : step?.kind === "relax"
                  ? "Relâchez la main"
                  : "Bougez lentement";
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
            <Square size={14} /> Arrêter
          </Button>
        </div>

        {trainer && (
          <LateralityTrainer
            onClose={() => {
              setTrainer(false);
              dispatch({ type: "skip" }); // the time spent is already counted: this only ends the exercise
            }}
          />
        )}
        <p className="text-[0.78rem] font-bold tracking-[0.08em] text-accent-strong uppercase">
          Exercice {s.idx + 1}/{s.plan.length}
        </p>
        <h1 className="text-[1.7rem] leading-tight font-bold">{tl(ex.name)}</h1>
        <p className="text-sm text-muted">{tl(ex.area)}</p>

        <div className="card my-3 p-2">
          <HandIllustration kind={ex.illustration} size={s.phase === "ready" ? "lg" : "md"} controls={s.phase !== "exdone"} playing={!s.paused} holdSec={it.mode === "timed" ? 1 : it.holdSec} slow={s.slow} drive={driveOf(s)} />
        </div>

        <button type="button" onClick={() => setShowSteps((x) => !x)} className="flex items-center gap-1 text-sm font-medium text-accent">
          <ChevronDown size={16} className={cn("transition-transform", showSteps && "rotate-180")} /> {showSteps ? "Masquer les étapes" : "Voir les étapes"}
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
              <div className="mt-1 font-semibold">Exercice terminé</div>
              <Button size="lg" className="mt-3 w-full" onClick={next}>
                {s.idx + 1 >= s.plan.length ? "Terminer la séance" : "Exercice suivant"}
              </Button>
            </Card>
          ) : s.phase === "ready" ? (
            <div className="space-y-3">
              <p className="text-center text-sm">{tl(ex.start)}</p>
              {it.mode === "reps" && (
                <div className="space-y-3">
                  <Switch checked={s.guided} onChange={(v) => dispatch({ type: "guided", v })} label="Rythme guidé" description="Compte et chronomètre chaque répétition" />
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
                      label="Mouvements plus lents"
                      description="6 secondes pour bouger au lieu de 4"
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
                label="Sons"
                description="Un par étape. Met la musique en pause."
              />
              {/* Always within thumb reach, above the home indicator */}
              <div className="sticky bottom-[calc(var(--safe-bottom)+8px)] z-10">
                <Button size="lg" className="w-full" onClick={() => { wakeSound(); dispatch({ type: "begin" }); if (it.exerciseId === "laterality") setTrainer(true); }}>
                  <Play size={20} /> Démarrer · {it.exerciseId === "laterality" ? "20 images" : it.mode === "timed" ? `${it.minutes} min` : `${it.sets}×${it.reps}`}
                </Button>
              </div>
              <Button variant="ghost" className="w-full" onClick={() => dispatch({ type: "skip" })}>
                <SkipForward size={16} /> Passer cet exercice
              </Button>
            </div>
          ) : (
            <div>
              {s.phase === "rest" ? (
                // Full-screen rest in the page colour, so the top matches every other screen.
                <div className="rest-screen fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 px-6 pt-[var(--top-strip)] pb-[calc(24px+var(--safe-bottom))] text-center">
                  <span className="rounded-full bg-accent-soft text-accent-strong px-3.5 py-1.5 text-[0.8rem] font-bold tracking-[0.08em] uppercase">{s.paused ? "En pause" : "Repos"}</span>
                  <CountdownRing fraction={it.restSec ? s.remaining / (it.restSec * 1000) : 0} size={230}>
                    <div className="tabular text-[3.6rem] leading-none font-bold tracking-[-0.04em]">{fmt(s.remaining)}</div>
                    <div className="mt-1 text-sm text-muted">secondes</div>
                  </CountdownRing>
                  <div>
                    <div className="text-muted">Ensuite</div>
                    <div className="text-xl font-bold">
                      {tl(ex.name)} · série {s.setNo}/{it.sets}
                    </div>
                  </div>
                  <div className="flex w-full max-w-sm gap-2">
                    <Button variant="outline" size="lg" className="flex-1" onClick={() => { wakeSound(); dispatch({ type: "pause", v: !s.paused }); }}>
                      {s.paused ? <Play size={19} /> : <Pause size={19} />} {s.paused ? "Reprendre" : "Pause"}
                    </Button>
                    <Button variant="primary" size="lg" className="flex-1" onClick={() => dispatch({ type: "skipRest" })}>
                      <SkipForward size={19} /> Passer
                    </Button>
                  </div>
                  <Button variant="ghost" size="sm" onClick={stop}>
                    <Square size={14} /> Arrêter la séance
                  </Button>
                </div>
              ) : (
                <div className="text-center">
                  <span aria-live="polite" className={cn("inline-block rounded-full px-3 py-1 text-[0.72rem] font-bold tracking-[0.06em] uppercase", step?.kind === "hold" && !s.paused ? "bg-accent-fill text-accent-text" : "bg-accent-soft text-accent-strong")}>{cue}</span>
                  {it.mode === "timed" ? (
                    <div className="mt-3">
                      <CountdownRing fraction={it.minutes ? s.remaining / (it.minutes * 60000) : 0} size={150}>
                        <div className="tabular text-[2.4rem] leading-none font-bold tracking-[-0.04em]">{fmt(s.remaining)}</div>
                        <div className="mt-1 text-sm text-muted">restant</div>
                      </CountdownRing>
                    </div>
                  ) : s.phase !== "manual" ? (
                    <div className="mt-3">
                      <CountdownRing fraction={s.total ? s.remaining / s.total : 0} size={120}>
                        <div className="tabular text-[2.4rem] leading-none font-bold tracking-[-0.04em]">{fmt(s.remaining)}</div>
                        <div className="mt-1 text-sm text-muted">
                          rép. {s.rep + 1}/{it.reps}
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
                      Série {s.setNo}/{it.sets}
                    </div>
                  )}
                </div>
              )}
              <div className="mt-3 grid grid-cols-[1fr_1.4fr_1fr] gap-2">
                <Button variant="outline" size="lg" className="px-3" onClick={() => { wakeSound(); dispatch({ type: "pause", v: !s.paused }); }}>
                  {s.paused ? <Play size={19} /> : <Pause size={19} />}
                  {s.paused ? "Reprendre" : "Pause"}
                </Button>
                {s.phase === "manual" ? (
                  <Button variant="accent" size="lg" onClick={() => dispatch({ type: "rep" })} aria-label="Compter une répétition">
                    <Plus size={22} /> Rép.
                  </Button>
                ) : (
                  <div />
                )}
                <Button variant="outline" size="lg" className="px-3" onClick={() => dispatch({ type: "skip" })} aria-label="Terminer cet exercice">
                  <SkipForward size={19} /> Suivant
                </Button>
              </div>
            </div>
          )}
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
        <h1 className="text-[1.9rem] leading-tight font-bold">{stoppedEarly ? "Séance arrêtée" : "Séance terminée"}</h1>
        {stoppedEarly && (
          <Button variant="outline" size="lg" className="w-full" onClick={unstop}>
            <RotateCcw size={18} /> Arrêtée par erreur ? Reprendre
          </Button>
        )}
        <Card>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <div className="tabular text-2xl font-semibold">{done.length}</div>
              <div className="text-xs text-muted">exercices faits</div>
            </div>
            <div>
              <div className="tabular text-2xl font-semibold">{s.logs.reduce((a, l) => a + l.repsDone, 0)}</div>
              <div className="text-xs text-muted">répétitions</div>
            </div>
            <div>
              <div className="tabular text-2xl font-semibold">{mins}</div>
              <div className="text-xs text-muted">min</div>
            </div>
          </div>
          {reduceLoad && <Badge tone="info" className="mt-3">Séance allégée</Badge>}
        </Card>
        {routine.sessionsPerDay > 1 && (
          <Card>
            <Field label="Quelle séance est-ce ?">
              <Segmented
                size="sm"
                value={effSlot}
                onChange={setSlot}
                options={[...routine.sessionTimes.slice(0, routine.sessionsPerDay).map((tm, i) => ({ value: i, label: `${i + 1} · ${tm}${doneSlots.includes(i) ? " ✓" : ""}` })), { value: -1, label: "Supplémentaire" }]}
              />
            </Field>
          </Card>
        )}
        {saveFailed && <Notice tone="danger">La séance n'a pas pu être enregistrée. Libérez de la place sur votre téléphone, puis réessayez.</Notice>}
        <Button size="lg" className="w-full" onClick={saveSession}>
          Enregistrer la séance
        </Button>
      </div>
    );
  }

  // ---------------- SAVED ----------------
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center">
      <Hand size={44} className="text-accent" />
      <h1 className="mt-3 text-[1.9rem] leading-tight font-bold">Enregistré</h1>
      <p className="mt-1 max-w-sm text-sm text-muted">Bravo d'avoir pris soin de votre main.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/" className={btnClass()}>
          Retour à l'accueil
        </Link>
      </div>
    </div>
  );
}

