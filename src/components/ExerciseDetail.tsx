"use client";
import { useState } from "react";
import { CheckCircle2, Clock, Gauge, Play, Plus, Repeat, Target, Wrench } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import type { ExerciseDef } from "@/lib/types";
import { CATEGORY_LABEL } from "@/lib/exercises";
import { repMs } from "@/lib/pace";
import { defaultRoutineItem } from "@/lib/defaults";
import { HandIllustration } from "./HandIllustration";
import { Badge, Button, Modal, useToast } from "./ui";
import { LateralityTrainer } from "./LateralityTrainer";

export function difficultyLabel(d: number) {
  return ["Très doux", "Doux", "Modéré"][d - 1] ?? "";
}

export function ExerciseDetail({ ex, onClose }: { ex: ExerciseDef; onClose: () => void }) {
  const { tl } = usePrefs();
  const [routine, setRoutine] = useKV("routine");
  const toast = useToast();
  const [trainer, setTrainer] = useState(false);
  const item = routine.items.find((i) => i.exerciseId === ex.id);
  const inRoutine = !!item?.enabled;

  const toggle = async () => {
    const items = item ? routine.items.map((i) => (i.exerciseId === ex.id ? { ...i, enabled: !inRoutine } : i)) : [...routine.items, defaultRoutineItem(ex.id)];
    await setRoutine({ ...routine, items, updatedAt: new Date().toISOString() });
    toast(inRoutine ? "Retiré de votre routine" : "Ajouté à votre routine");
  };
  const dose = item ?? defaultRoutineItem(ex.id);
  const timed = ex.mode === "timed";
  const facts = [
    [Target, "Zone ciblée", tl(ex.area)],
    [Gauge, "Objectif", tl(ex.objective)],
    [Clock, "Durée du mouvement", timed ? "Pratique chronométrée" : `≈ ${Math.round(repMs(ex.illustration, dose.holdSec) / 1000)} s par ${ex.repUnit ?? "répétition"}`],
    [Repeat, inRoutine ? "Dans votre routine" : "Pour commencer", timed ? `${dose.minutes ?? 2} min` : `${dose.sets} × ${dose.reps}${dose.holdSec ? ` · tenir ${dose.holdSec} s` : ""}`],
    [Wrench, "Équipement", tl(ex.equipment)],
  ] as const;

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={tl(ex.name)}
      footer={
        <>
          {ex.id === "laterality" && (
            <Button variant="secondary" onClick={() => setTrainer(true)}>
              <Play size={16} /> Ouvrir l&apos;entraînement
            </Button>
          )}
          <Button variant={inRoutine ? "outline" : "primary"} onClick={toggle}>
            {inRoutine ? <CheckCircle2 size={16} className="text-ok" /> : <Plus size={16} />} {inRoutine ? "Dans la routine — retirer" : "Ajouter à la routine"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="rounded-[var(--radius)] bg-surface-2 p-3">
          <HandIllustration kind={ex.illustration} size="lg" controls holdSec={timed ? 1 : dose.holdSec} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="accent">{CATEGORY_LABEL[ex.category]}</Badge>
          <Badge>{difficultyLabel(ex.difficulty)}</Badge>
        </div>
        <dl className="space-y-2.5 text-sm">
          {facts.map(([Icon, k, v]) => (
            <div key={k} className="flex gap-2.5">
              <Icon size={16} className="mt-0.5 shrink-0 text-accent" />
              <div>
                <dt className="text-xs text-muted">{k}</dt>
                <dd>{v}</dd>
              </div>
            </div>
          ))}
        </dl>
        <section>
          <h3 className="mb-2 text-sm font-semibold">Avant de commencer</h3>
          <p className="text-sm">{tl(ex.start)}</p>
        </section>
        <section>
          <h3 className="mb-2 text-sm font-semibold">Étape par étape</h3>
          <ol className="space-y-2">
            {ex.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{i + 1}</span>
                <span className="pt-0.5">{tl(s)}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h3 className="mb-2 text-sm font-semibold">Pour un bon geste, évitez de…</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {ex.mistakes.map((m) => (
              <li key={m}>{tl(m)}</li>
            ))}
          </ul>
        </section>
      </div>
      {trainer && <LateralityTrainer onClose={() => setTrainer(false)} />}
    </Modal>
  );
}
