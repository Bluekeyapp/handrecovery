"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, CalendarDays, Info, ListChecks, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { resizeSessionTimes } from "@/lib/reminders";
import { useKV, useSessions } from "@/lib/hooks";
import { EXERCISES, getExercise, CATEGORY_LABEL, CATEGORY_ORDER, SDRC_STEPS } from "@/lib/exercises";
import { formatDate, todayISO } from "@/lib/dates";
import { nextExercises, planMinutes } from "@/lib/plan";
import { defaultRoutineItem } from "@/lib/defaults";
import type { ExerciseCategory, Routine, RoutineItem } from "@/lib/types";
import { btnClass, Button, Card, CardTitle, cn, Field, Input, Modal, NumberInput, PageHeader, Switch, useToast } from "@/components/ui";

const DAYS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

export default function RoutinePage() {
  const { tl } = usePrefs();
  const [routine, setRoutine, loaded] = useKV("routine");
  const sessions = useSessions() ?? [];
  const toast = useToast();
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const save = (r: Partial<Routine>) => setRoutine({ ...routine, ...r, updatedAt: new Date().toISOString() });
  const updateItem = (id: string, patch: Partial<RoutineItem>) => save({ items: routine.items.map((i) => (i.exerciseId === id ? { ...i, ...patch } : i)) });
  const move = (idx: number, dir: -1 | 1) => {
    const items = [...routine.items];
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    [items[idx], items[j]] = [items[j], items[idx]];
    save({ items });
  };
  const setSessions = (n: number) => {
    save({ sessionsPerDay: n, sessionTimes: resizeSessionTimes(routine.sessionTimes, n) });
  };

  const available = EXERCISES.filter((e) => !routine.items.some((i) => i.exerciseId === e.id && i.enabled));
  const next = nextExercises(routine, sessions);
  const base = routine.items.filter((i) => i.enabled && i.core).length;
  const setStep = (sdrcStep: Routine["sdrcStep"]) => {
    // Choosing a step also puts its exercise back in the routine if it had been removed.
    const id = SDRC_STEPS[sdrcStep - 1];
    const items = routine.items.some((i) => i.exerciseId === id) ? routine.items.map((i) => (i.exerciseId === id ? { ...i, enabled: true } : i)) : [...routine.items, defaultRoutineItem(id)];
    save({ sdrcStep, sdrcStepSince: todayISO(), items });
  };
  const toggleCategory = (c: ExerciseCategory, on: boolean) => {
    const ids = EXERCISES.filter((e) => e.category === c).map((e) => e.id);
    const items = routine.items.map((i) => (ids.includes(i.exerciseId) ? { ...i, enabled: on } : i));
    if (on) for (const id of ids) if (!items.some((i) => i.exerciseId === id)) items.push(defaultRoutineItem(id));
    save({ items });
  };

  if (!loaded) return null;

  return (
    <div>
      <PageHeader
        title="Routine du" accent="jour"
        subtitle="Choisissez vos horaires, vos exercices et vos répétitions."
        action={
          <Link href="/session/" className={btnClass("primary", "lg")}>
            <Play size={18} /> Démarrer la séance · ≈ {planMinutes(next)} min
          </Link>
        }
      />
      <div className="grid grid-cols-1 gap-5">
        <Card>
          <CardTitle icon={<ListChecks size={18} />}>Mes séances</CardTitle>
          <p className="text-sm">
            <strong>{base} à chaque séance</strong>, les plus utiles plusieurs fois par jour. Les autres passent à tour de rôle.
          </p>
          <Field label="Exercices à tour de rôle, par séance" className="mt-4">
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 4, -1].map((n) => (
                <button key={n} type="button" onClick={() => save({ extras: n })} aria-pressed={routine.extras === n} className={cn("tabular h-11 rounded-[var(--radius-sm)] border font-semibold", routine.extras === n ? "border-accent bg-accent-fill text-accent-text" : "border-border")}>
                  {n < 0 ? "Tous" : n}
                </button>
              ))}
            </div>
          </Field>
          {routine.items.some((i) => i.enabled && SDRC_STEPS.includes(i.exerciseId)) && (
            <Field label="Étape SDRC, à chaque séance" className="mt-4">
              <div className="grid grid-cols-3 gap-1.5">
                {(["Gauche/droite", "Imagerie", "Miroir"] as const).map((label, k) => {
                  const step = (k + 1) as Routine["sdrcStep"];
                  const on = routine.sdrcStep === step;
                  return (
                    <button key={label} type="button" onClick={() => !on && setStep(step)} aria-pressed={on} className={cn("rounded-[var(--radius-sm)] border px-1 py-2 text-sm font-semibold", on ? "border-accent bg-accent-fill text-accent-text" : "border-border")}>
                      <span className="block text-xs font-normal opacity-80">Étape {step}</span>
                      {label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted">
                {routine.sdrcStepSince && `Commencée le ${formatDate(routine.sdrcStepSince)}. `}Dans les études, environ 2 semaines par étape, dans cet ordre. Passez à la suivante quand vous voulez.
              </p>
            </Field>
          )}
          <div className="mt-3 divide-y divide-border">
            {CATEGORY_ORDER.map((c) => {
              const ids = EXERCISES.filter((e) => e.category === c).map((e) => e.id);
              const n = routine.items.filter((i) => i.enabled && ids.includes(i.exerciseId)).length;
              return <Switch key={c} checked={n > 0} onChange={(v) => toggleCategory(c, v)} label={CATEGORY_LABEL[c]} description={`${n} sur ${ids.length} exercices${c === "strength" ? " · un jour sur deux" : ""}`} />;
            })}
            <Switch checked={routine.heat} onChange={(heat) => save({ heat })} label="Chaleur avant la séance" description="Rappelle de réchauffer la main 5 à 10 minutes." />
          </div>
        </Card>
        <Card className="h-fit">
          <CardTitle icon={<CalendarDays size={18} />}>Horaires</CardTitle>
          <Field label="Séances par jour">
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button key={n} type="button" onClick={() => setSessions(n)} aria-pressed={routine.sessionsPerDay === n} className={cn("tabular h-11 flex-1 rounded-[var(--radius-sm)] border font-semibold", routine.sessionsPerDay === n ? "border-accent bg-accent-fill text-accent-text" : "border-border")}>
                  {n}
                </button>
              ))}
            </div>
          </Field>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {routine.sessionTimes.slice(0, routine.sessionsPerDay).map((tm, i) => (
              <Field key={i} label={`Séance ${i + 1}`}>
                <Input type="time" value={tm} onChange={(e) => e.target.value && save({ sessionTimes: routine.sessionTimes.map((x, j) => (j === i ? e.target.value : x)) })} />
              </Field>
            ))}
          </div>
          <Field label="Jours de la semaine" className="mt-3">
            <div className="grid grid-cols-7 gap-1">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const on = routine.days.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => save({ days: on ? routine.days.filter((x) => x !== d) : [...routine.days, d].sort() })} className={cn("h-11 rounded-[var(--radius-sm)] border text-xs font-semibold", on ? "border-accent bg-accent-soft text-accent" : "border-border text-muted")}>
                    {DAYS[d]}
                  </button>
                );
              })}
            </div>
          </Field>
          <div className="mt-4 rounded-[var(--radius-sm)] bg-surface-2 p-3 text-xs text-muted">
            <Info size={14} className="mr-1 inline" />
            Les rappels suivent ces horaires (Réglages → Rappels). Si vous les avez ajoutés à votre agenda, ajoutez-les de nouveau après un changement.
          </div>
        </Card>

        <Card>
          <CardTitle
            action={
                <Button size="sm" variant="secondary" onClick={() => setPicker(true)}>
                  <Plus size={15} /> Ajouter
                </Button>
            }
          >
            Exercices
          </CardTitle>
          <ol className="space-y-2">
            {routine.items.map((item, idx) => {
              const ex = getExercise(item.exerciseId);
              if (!ex) return null;
              const isEditing = editing === item.exerciseId;
              return (
                <li key={item.exerciseId} className={cn("rounded-[var(--radius)] border border-border p-3", !item.enabled && "opacity-55")}>
                  <div className="flex items-center gap-2">
                    <div className="flex flex-col">
                      <button type="button" aria-label="Monter" onClick={() => move(idx, -1)} className="rounded p-0.5 text-muted hover:text-text disabled:opacity-30" disabled={idx === 0}>
                        <ArrowUp size={16} />
                      </button>
                      <button type="button" aria-label="Descendre" onClick={() => move(idx, 1)} className="rounded p-0.5 text-muted hover:text-text disabled:opacity-30" disabled={idx === routine.items.length - 1}>
                        <ArrowDown size={16} />
                      </button>
                    </div>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing(isEditing ? null : item.exerciseId)}>
                      <div className="font-medium">{tl(ex.name)}</div>
                      <div className="tabular text-xs text-muted">
                        {ex.mode === "timed" ? `${item.minutes ?? 2} min` : `${item.sets} × ${item.reps} ${ex.repUnit ? `${ex.repUnit}${item.reps > 1 ? "s" : ""}` : "rép."} · tenir ${item.holdSec} s · repos ${item.restSec} s`}
                      </div>
                      {item.enabled && (item.core || SDRC_STEPS.includes(item.exerciseId)) && <div className="mt-0.5 text-xs font-semibold text-accent">{SDRC_STEPS.includes(item.exerciseId) ? `Étape SDRC ${SDRC_STEPS.indexOf(item.exerciseId) + 1}` : "À chaque séance"}</div>}
                    </button>
                    <Switch checked={item.enabled} onChange={(v) => updateItem(item.exerciseId, { enabled: v })} label={<span className="sr-only">Activé</span>} />
                  </div>
                  {isEditing && (
                    <div className="mt-3 space-y-3 border-t border-border pt-3">
                      {ex.mode === "timed" ? (
                        <Field label="Minutes">
                          <NumberInput min={1} value={item.minutes ?? 2} onChange={(v) => updateItem(item.exerciseId, { minutes: Math.max(1, v ?? 1), doseSource: "user" })} />
                        </Field>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {(
                            [
                              ["sets", "Séries", 1],
                              ["reps", "Répétitions", 1],
                              ["holdSec", "Tenue (s)", 0],
                              ["restSec", "Repos (s)", 0],
                            ] as const
                          ).map(([k, label, min]) => (
                            <Field key={k} label={label}>
                              <NumberInput min={min} value={item[k]} onChange={(v) => updateItem(item.exerciseId, { [k]: Math.round(Math.max(min, v ?? min)), doseSource: "user" })} />
                            </Field>
                          ))}
                        </div>
                      )}
                      {!SDRC_STEPS.includes(item.exerciseId) && <Switch checked={!!item.core} onChange={(core) => updateItem(item.exerciseId, { core })} label="À chaque séance" description="Sinon, il passe à tour de rôle." />}
                      <Button size="sm" variant="ghost" className="text-danger" onClick={() => save({ items: routine.items.filter((i) => i.exerciseId !== item.exerciseId) })}>
                        <Trash2 size={15} /> Retirer de la liste
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-xs text-muted">Touchez un exercice pour modifier son dosage. Utilisez les flèches pour changer l'ordre.</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => { save({ items: routine.items.map((i) => ({ ...defaultRoutineItem(i.exerciseId, i.enabled), core: i.core })) }); toast("Dosages de départ restaurés"); }}>
            <RotateCcw size={15} /> Remettre les dosages de départ
          </Button>
        </Card>
      </div>

      <Modal open={picker} onClose={() => setPicker(false)} title="Ajouter un exercice">
        <ul className="space-y-1.5">
          {available.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => {
                  const exists = routine.items.some((i) => i.exerciseId === e.id);
                  save({ items: exists ? routine.items.map((i) => (i.exerciseId === e.id ? { ...i, enabled: true } : i)) : [...routine.items, defaultRoutineItem(e.id)] });
                  setPicker(false);
                  toast("Ajouté à votre routine");
                }}
                className="w-full rounded-[var(--radius-sm)] border border-border p-3 text-left hover:bg-surface-2"
              >
                <span className="block font-medium">{tl(e.name)}</span>
                <span className="text-xs text-muted">{CATEGORY_LABEL[e.category]}</span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
