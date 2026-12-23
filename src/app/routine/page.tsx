"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, CalendarDays, Info, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { resizeSessionTimes } from "@/lib/reminders";
import { useAlerts, useKV } from "@/lib/hooks";
import { EXERCISES, getExercise, CATEGORY_LABEL } from "@/lib/exercises";
import { exerciseLock } from "@/lib/safety";
import { hasFlare } from "@/lib/alerts";
import { defaultRoutineItem } from "@/lib/defaults";
import type { DoseSource, Routine, RoutineItem } from "@/lib/types";
import { Disclaimer } from "@/components/Disclaimer";
import { AlertsPanel } from "@/components/shared";
import { Badge, btnClass, Button, Card, CardTitle, cn, Field, Input, Modal, NumberInput, PageHeader, Select, Switch, useToast } from "@/components/ui";

const DAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_FR = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

export default function RoutinePage() {
  const { t, tl, lang } = usePrefs();
  const [routine, setRoutine, loaded] = useKV("routine");
  const [clearance] = useKV("clearance");
  const alerts = useAlerts();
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
  const enabled = routine.items.filter((i) => i.enabled);
  const totalMin = Math.round(
    enabled.reduce((s, i) => {
      const ex = getExercise(i.exerciseId);
      if (!ex) return s;
      if (ex.mode === "timed") return s + (i.minutes ?? 2) * 60;
      return s + i.sets * i.reps * (ex.repDurationSec + i.holdSec) + Math.max(0, i.sets - 1) * i.restSec + 20;
    }, 0) / 60,
  );

  if (!loaded) return null;

  return (
    <div>
      <PageHeader
        title={t("Daily", "Routine du")} accent={t("routine", "jour")}
        subtitle={t("Configure your schedule and doses. Start with gentle, unweighted active mobility; a clinician-approved plan always takes priority.", "Configurez votre planning et vos dosages. Commencez par une mobilité active douce, sans charge ; un plan validé par un clinicien est toujours prioritaire.")}
        action={
          <Link href="/session/" className={btnClass("primary", "lg")}>
            <Play size={18} /> {t("Start session", "Démarrer la séance")} · ~{totalMin} min
          </Link>
        }
      />
      {hasFlare(alerts) && (
        <div className="mb-4">
          <AlertsPanel alerts={alerts} compact />
          <p className="mt-2 text-sm text-muted">{t("When you start a session you'll be offered a reduced-load version for today.", "Au démarrage de la séance, une version allégée vous sera proposée pour aujourd'hui.")}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5">
        <Card className="h-fit">
          <CardTitle icon={<CalendarDays size={18} />}>{t("Schedule", "Planning")}</CardTitle>
          <Field label={t("Sessions per day", "Séances par jour")}>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4].map((n) => (
                <button key={n} type="button" onClick={() => setSessions(n)} aria-pressed={routine.sessionsPerDay === n} className={cn("tabular h-11 flex-1 rounded-[var(--radius-sm)] border font-semibold", routine.sessionsPerDay === n ? "border-accent bg-accent-fill text-accent-text" : "border-border")}>
                  {n}
                </button>
              ))}
            </div>
          </Field>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {routine.sessionTimes.slice(0, routine.sessionsPerDay).map((tm, i) => (
              <Field key={i} label={`${t("Session", "Séance")} ${i + 1}`}>
                <Input type="time" value={tm} onChange={(e) => e.target.value && save({ sessionTimes: routine.sessionTimes.map((x, j) => (j === i ? e.target.value : x)) })} />
              </Field>
            ))}
          </div>
          <Field label={t("Days of the week", "Jours de la semaine")} className="mt-3">
            <div className="grid grid-cols-7 gap-1">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const on = routine.days.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => save({ days: on ? routine.days.filter((x) => x !== d) : [...routine.days, d].sort() })} className={cn("h-11 rounded-[var(--radius-sm)] border text-xs font-semibold", on ? "border-accent bg-accent-soft text-accent" : "border-border text-muted")}>
                    {(lang === "fr" ? DAYS_FR : DAYS_EN)[d]}
                  </button>
                );
              })}
            </div>
          </Field>
          <div className="mt-4 rounded-[var(--radius-sm)] bg-surface-2 p-3 text-xs text-muted">
            <Info size={14} className="mr-1 inline" />
            {t("Reminders follow these times (Settings → Reminders). If you added them to your calendar, add them again after a change.", "Les rappels suivent ces horaires (Réglages → Rappels). Si vous les avez ajoutés à votre agenda, ajoutez-les de nouveau après un changement.")}
          </div>
        </Card>

        <Card>
          <CardTitle
            action={
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => { save({ items: routine.items.map((i) => ({ ...defaultRoutineItem(i.exerciseId, i.enabled) })) }); toast(t("Reference doses restored", "Dosages indicatifs restaurés")); }}>
                  <RotateCcw size={15} /> {t("Reset doses", "Réinit. dosages")}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setPicker(true)}>
                  <Plus size={15} /> {t("Add", "Ajouter")}
                </Button>
              </div>
            }
          >
            {t("Exercises & order", "Exercices et ordre")}
          </CardTitle>
          <ol className="space-y-2">
            {routine.items.map((item, idx) => {
              const ex = getExercise(item.exerciseId);
              if (!ex) return null;
              const lock = exerciseLock(ex, clearance);
              const isEditing = editing === item.exerciseId;
              return (
                <li key={item.exerciseId} className={cn("rounded-[var(--radius)] border border-border p-3", !item.enabled && "opacity-55")}>
                  <div className="flex items-center gap-2">
                    <div className="flex flex-col">
                      <button type="button" aria-label={t("Move up", "Monter")} onClick={() => move(idx, -1)} className="rounded p-0.5 text-muted hover:text-text disabled:opacity-30" disabled={idx === 0}>
                        <ArrowUp size={16} />
                      </button>
                      <button type="button" aria-label={t("Move down", "Descendre")} onClick={() => move(idx, 1)} className="rounded p-0.5 text-muted hover:text-text disabled:opacity-30" disabled={idx === routine.items.length - 1}>
                        <ArrowDown size={16} />
                      </button>
                    </div>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing(isEditing ? null : item.exerciseId)}>
                      <div className="font-medium">{tl(ex.name)}</div>
                      <div className="tabular text-xs text-muted">
                        {ex.mode === "timed" ? `${item.minutes ?? 2} min` : `${item.sets} × ${item.reps} ${ex.repUnit ? tl(ex.repUnit) : t("reps", "rép.")} · ${t("hold", "tenir")} ${item.holdSec}s · ${t("rest", "repos")} ${item.restSec}s`}{" "}
                        <Badge tone={item.doseSource === "clinician" ? "ok" : "neutral"} className="ml-1">
                          {item.doseSource === "clinician" ? t("clinician", "clinicien") : item.doseSource === "user" ? t("custom", "perso") : t("reference", "indicatif")}
                        </Badge>
                        {lock.locked && <Badge tone="warn" className="ml-1">{t("locked — skipped", "verrouillé — ignoré")}</Badge>}
                      </div>
                    </button>
                    <Switch checked={item.enabled} onChange={(v) => updateItem(item.exerciseId, { enabled: v })} label={<span className="sr-only">{t("Enabled", "Activé")}</span>} />
                  </div>
                  {isEditing && (
                    <div className="mt-3 space-y-3 border-t border-border pt-3">
                      {ex.mode === "timed" ? (
                        <Field label={t("Minutes", "Minutes")}>
                          <NumberInput min={1} max={30} value={item.minutes ?? 2} onChange={(v) => updateItem(item.exerciseId, { minutes: Math.max(1, v ?? 1), doseSource: item.doseSource === "reference" ? "user" : item.doseSource })} />
                        </Field>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {(
                            [
                              ["sets", t("Sets", "Séries"), 1, 10],
                              ["reps", t("Repetitions", "Répétitions"), 1, 30],
                              ["holdSec", t("Hold (s)", "Tenue (s)"), 0, 60],
                              ["restSec", t("Rest (s)", "Repos (s)"), 0, 300],
                            ] as const
                          ).map(([k, label, min, max]) => (
                            <Field key={k} label={label}>
                              <NumberInput min={min} max={max} value={item[k]} onChange={(v) => updateItem(item.exerciseId, { [k]: Math.min(max, Math.max(min, v ?? min)), doseSource: item.doseSource === "reference" ? "user" : item.doseSource })} />
                            </Field>
                          ))}
                        </div>
                      )}
                      {ex.reference && (
                        <p className="text-xs text-muted">
                          {t("Reference starting value:", "Valeur de départ indicative :")} {tl(ex.reference.label)}.{" "}
                          {item.doseSource !== "clinician" && item.reps > Math.max(5, ex.reference.reps + 2) && <span className="font-medium text-warn">{t("This is above the reference range — please agree it with your clinician.", "C'est au-dessus de la plage indicative — validez-le avec votre clinicien.")}</span>}
                        </p>
                      )}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Field label={t("Dose source", "Origine du dosage")}>
                          <Select value={item.doseSource} onChange={(e) => updateItem(item.exerciseId, { doseSource: e.target.value as DoseSource })}>
                            <option value="reference">{t("Reference starting value", "Valeur indicative")}</option>
                            <option value="clinician">{t("Approved by my clinician", "Validé par mon clinicien")}</option>
                            <option value="user">{t("My own adjustment", "Mon ajustement")}</option>
                          </Select>
                        </Field>
                        <Field label={t("Clinician note", "Note du clinicien")}>
                          <Input value={item.clinicianNote ?? ""} onChange={(e) => updateItem(item.exerciseId, { clinicianNote: e.target.value })} placeholder={t("e.g. Physio, 3 Dec", "ex. Kiné, 3 déc.")} />
                        </Field>
                      </div>
                      <Button size="sm" variant="ghost" className="text-danger" onClick={() => save({ items: routine.items.filter((i) => i.exerciseId !== item.exerciseId) })}>
                        <Trash2 size={15} /> {t("Remove from list", "Retirer de la liste")}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-xs text-muted">{t("Tap an exercise to edit its dose. Use the arrows to change the order.", "Touchez un exercice pour modifier son dosage. Utilisez les flèches pour changer l'ordre.")}</p>
        </Card>
      </div>
      <Disclaimer kind="exercises" className="mt-5" />

      <Modal open={picker} onClose={() => setPicker(false)} title={t("Add an exercise", "Ajouter un exercice")}>
        <ul className="space-y-1.5">
          {available.map((e) => {
            const lock = exerciseLock(e, clearance);
            return (
              <li key={e.id}>
                <button
                  type="button"
                  disabled={lock.locked}
                  onClick={() => {
                    const exists = routine.items.some((i) => i.exerciseId === e.id);
                    save({ items: exists ? routine.items.map((i) => (i.exerciseId === e.id ? { ...i, enabled: true } : i)) : [...routine.items, defaultRoutineItem(e.id)] });
                    setPicker(false);
                    toast(e.therapistDiscussion ? t("Added — remember to agree CRPS techniques with your therapist", "Ajouté — validez les techniques SDRC avec votre thérapeute") : t("Added to your routine", "Ajouté à votre routine"));
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-border p-3 text-left hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>
                    <span className="block font-medium">{tl(e.name)}</span>
                    <span className="text-xs text-muted">{tl(CATEGORY_LABEL[e.category])}</span>
                  </span>
                  {lock.locked ? <Badge tone="warn">{t("Locked", "Verrouillé")}</Badge> : e.therapistDiscussion ? <Badge tone="info">{t("Discuss with therapist", "Avec thérapeute")}</Badge> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>
    </div>
  );
}
