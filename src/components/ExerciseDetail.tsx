"use client";
import { useState } from "react";
import { Ban, CheckCircle2, Clock, Gauge, Lock, MessageCircleWarning, Play, Plus, Target, Wrench } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import type { ExerciseDef } from "@/lib/types";
import { exerciseLock } from "@/lib/safety";
import { CATEGORY_LABEL, NO_DOSE_TEXT } from "@/lib/exercises";
import { repMs } from "@/lib/pace";
import { defaultRoutineItem } from "@/lib/defaults";
import { HandIllustration } from "./HandIllustration";
import { Badge, Button, Modal, Notice, useToast } from "./ui";
import { LateralityTrainer } from "./LateralityTrainer";

export function difficultyLabel(d: number, t: (en: string, fr: string) => string) {
  return [t("Very gentle", "Très doux"), t("Gentle", "Doux"), t("Moderate", "Modéré")][d - 1] ?? "";
}

export function ExerciseDetail({ ex, onClose }: { ex: ExerciseDef | null; onClose: () => void }) {
  const { t, tl } = usePrefs();
  const [clearance] = useKV("clearance");
  const [routine, setRoutine] = useKV("routine");
  const toast = useToast();
  const [crpsConfirm, setCrpsConfirm] = useState(false);
  const [trainer, setTrainer] = useState(false);
  if (!ex) return null;
  const lock = exerciseLock(ex, clearance);
  const item = routine.items.find((i) => i.exerciseId === ex.id);
  const inRoutine = !!item?.enabled;

  const add = async () => {
    const items = item ? routine.items.map((i) => (i.exerciseId === ex.id ? { ...i, enabled: true } : i)) : [...routine.items, defaultRoutineItem(ex.id)];
    await setRoutine({ ...routine, items, updatedAt: new Date().toISOString() });
    toast(t("Added to your routine", "Ajouté à votre routine"));
    setCrpsConfirm(false);
  };
  const remove = async () => {
    await setRoutine({ ...routine, items: routine.items.map((i) => (i.exerciseId === ex.id ? { ...i, enabled: false } : i)), updatedAt: new Date().toISOString() });
    toast(t("Removed from your routine", "Retiré de votre routine"));
  };
  const hold = item?.holdSec ?? ex.reference?.holdSec ?? 3;
  const dur = ex.mode === "timed" ? t("Timed practice (minutes)", "Pratique chronométrée (minutes)") : `≈ ${Math.round(repMs(ex.illustration, hold) / 1000)} s / ${ex.repUnit ? tl(ex.repUnit) : t("repetition", "répétition")}`;

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={tl(ex.name)}
      footer={
        <>
          {ex.id === "laterality" && !lock.locked && (
            <Button variant="secondary" onClick={() => setTrainer(true)}>
              <Play size={16} /> {t("Open recognition trainer", "Ouvrir l'entraînement")}
            </Button>
          )}
          {lock.locked ? (
            <Button disabled>
              <Lock size={16} /> {t("Locked", "Verrouillé")}
            </Button>
          ) : inRoutine ? (
            <Button variant="outline" onClick={remove}>
              <CheckCircle2 size={16} className="text-ok" /> {t("In routine — remove", "Dans la routine — retirer")}
            </Button>
          ) : (
            <Button onClick={() => (ex.therapistDiscussion ? setCrpsConfirm(true) : add())}>
              <Plus size={16} /> {t("Add to routine", "Ajouter à la routine")}
            </Button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_1.1fr]">
        <div>
          <div className={`relative rounded-[var(--radius)] bg-surface-2 p-3 ${lock.locked ? "opacity-70" : ""}`}>
            <HandIllustration kind={ex.illustration} size="lg" controls holdSec={ex.mode === "timed" ? 1 : hold} />
            {lock.locked && (
              <div className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">
                <Lock size={13} /> {t("Locked", "Verrouillé")}
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge tone="accent">{tl(CATEGORY_LABEL[ex.category])}</Badge>
            <Badge>{difficultyLabel(ex.difficulty, t)}</Badge>
            <Badge>
              {t("Phase", "Phase")} {ex.phase}
            </Badge>
            {ex.therapistDiscussion && <Badge tone="info">{t("Discuss with therapist", "À discuter avec le thérapeute")}</Badge>}
          </div>
          <dl className="mt-4 space-y-2.5 text-sm">
            {[
              [Target, t("Target area", "Zone ciblée"), tl(ex.area)],
              [Gauge, t("Objective", "Objectif"), tl(ex.objective)],
              [Clock, t("Movement duration", "Durée du mouvement"), dur],
              [Wrench, t("Equipment", "Équipement"), tl(ex.equipment)],
            ].map(([Icon, k, v]) => {
              const I = Icon as typeof Target;
              return (
                <div key={k as string} className="flex gap-2.5">
                  <I size={16} className="mt-0.5 shrink-0 text-accent" />
                  <div>
                    <dt className="text-xs text-muted">{k as string}</dt>
                    <dd>{v as string}</dd>
                  </div>
                </div>
              );
            })}
          </dl>
          <div className="mt-4 rounded-[var(--radius)] border border-border p-3 text-sm">
            <div className="text-xs font-medium text-muted">{t("Dose", "Dosage")}</div>
            {ex.reference ? (
              <>
                <div className="mt-0.5">
                  {t("Reference starting value:", "Valeur de départ indicative :")} <strong>{tl(ex.reference.label)}</strong>
                </div>
                {item && (
                  <div className="mt-1">
                    {t("Your routine:", "Votre routine :")}{" "}
                    <strong>
                      {ex.mode === "timed" ? `${item.minutes ?? 2} min` : `${item.sets} × ${item.reps}${item.holdSec ? ` · ${t("hold", "tenir")} ${item.holdSec}s` : ""}`}
                    </strong>{" "}
                    <Badge tone={item.doseSource === "clinician" ? "ok" : "neutral"}>{item.doseSource === "clinician" ? t("clinician-approved", "validé par le clinicien") : item.doseSource === "user" ? t("adjusted by you", "ajusté par vous") : t("reference", "indicatif")}</Badge>
                  </div>
                )}
                <div className="mt-1 text-xs text-muted">{t("Not a prescription — your clinician's plan takes priority.", "Pas une prescription — le plan de votre clinicien est prioritaire.")}</div>
              </>
            ) : (
              <div className="mt-0.5">{tl(NO_DOSE_TEXT)}</div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {lock.locked && (
            <Notice tone="warn" icon={<Lock size={18} className="text-warn" />} title={t("Why this is locked", "Pourquoi c'est verrouillé")}>
              <ul className="list-disc space-y-1 pl-4">
                {lock.reasons.map((r) => (
                  <li key={r.en}>{tl(r)}</li>
                ))}
              </ul>
              <div className="mt-1 text-xs">{t("Unlocking never happens automatically with time. Record your surgeon's explicit clearance in Medical Records.", "Le déverrouillage n'est jamais automatique avec le temps. Enregistrez l'autorisation explicite de votre chirurgien dans le Dossier médical.")}</div>
            </Notice>
          )}
          <section>
            <h3 className="mb-2 text-sm font-semibold">{t("Before you start", "Avant de commencer")}</h3>
            <p className="text-sm">{tl(ex.start)}</p>
          </section>
          <section>
            <h3 className="mb-2 text-sm font-semibold">{t("Step by step", "Étape par étape")}</h3>
            <ol className="space-y-2">
              {ex.steps.map((s, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{i + 1}</span>
                  <span className="pt-0.5">{tl(s)}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-[var(--radius)] bg-danger-soft p-3">
            <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-danger">
              <Ban size={15} /> {t("When to stop", "Quand arrêter")}
            </h3>
            <p className="text-sm">{tl(ex.stop)}</p>
          </section>
          <section>
            <h3 className="mb-2 text-sm font-semibold">{t("Medical restrictions", "Restrictions médicales")}</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {ex.restrictions.map((r) => (
                <li key={r.en}>{tl(r)}</li>
              ))}
              {clearance.restrictions && <li className="font-medium">{t("From your clinicians:", "De vos soignants :")} {clearance.restrictions}</li>}
            </ul>
          </section>
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
              <MessageCircleWarning size={15} className="text-warn" /> {t("Common mistakes", "Erreurs fréquentes")}
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {ex.mistakes.map((r) => (
                <li key={r.en}>{tl(r)}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <Modal
        open={crpsConfirm}
        onClose={() => setCrpsConfirm(false)}
        title={t("Discuss with your therapist first", "À discuter d'abord avec votre thérapeute")}
        footer={
          <>
            <Button variant="outline" onClick={() => setCrpsConfirm(false)}>
              {t("Not yet", "Pas encore")}
            </Button>
            <Button onClick={add}>{t("I've discussed it — add", "J'en ai discuté — ajouter")}</Button>
          </>
        }
      >
        <p className="text-sm">
          {t(
            "CRPS techniques should be chosen and paced with a CRPS-experienced therapist. Adding it here does not mean it is suitable for you — please confirm you have discussed it.",
            "Les techniques pour le SDRC doivent être choisies et dosées avec un thérapeute expérimenté. L'ajouter ici ne signifie pas qu'elle vous convient — confirmez que vous en avez discuté.",
          )}
        </p>
      </Modal>
      {trainer && <LateralityTrainer onClose={() => setTrainer(false)} />}
    </Modal>
  );
}
