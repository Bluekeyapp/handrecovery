"use client";
import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, Dumbbell, Lock, Search } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import { getDB } from "@/lib/db";
import { CATEGORY_LABEL, CATEGORY_ORDER, EXERCISES } from "@/lib/exercises";
import { dumbbellStatus, exerciseLock, resistanceCleared } from "@/lib/safety";
import type { ExerciseCategory, ExerciseDef } from "@/lib/types";
import { HandIllustration } from "@/components/HandIllustration";
import { ExerciseDetail, difficultyLabel } from "@/components/ExerciseDetail";
import { Disclaimer } from "@/components/Disclaimer";
import { Badge, cn, Input, Notice, PageHeader, Tabs } from "@/components/ui";

export default function ExercisesPage() {
  const { t, tl } = usePrefs();
  const [clearance] = useKV("clearance");
  const [routine] = useKV("routine");
  const [cat, setCat] = useState<ExerciseCategory | "all">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<ExerciseDef | null>(null);
  const dumbbells = useLiveQuery(() => getDB().equipment.where("kind").equals("dumbbell").toArray(), []) ?? [];

  const list = EXERCISES.filter((e) => (cat === "all" || e.category === cat) && (!q || `${e.name.en} ${e.name.fr} ${e.area.en} ${e.area.fr}`.toLowerCase().includes(q.toLowerCase())));
  const cats = cat === "all" ? CATEGORY_ORDER : [cat];

  return (
    <div>
      <PageHeader title={t("My", "Mes")} accent={t("exercises", "exercices")} subtitle={t("Your personal exercise library. Tap an exercise for instructions, restrictions and to add it to your routine.", "Votre bibliothèque d'exercices. Touchez un exercice pour les consignes, restrictions et l'ajouter à votre routine.")} />
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search size={17} className="pointer-events-none absolute top-3.5 left-3 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search exercises", "Rechercher")} className="pl-9" aria-label={t("Search exercises", "Rechercher")} />
        </div>
      </div>
      <Tabs value={cat} onChange={setCat} tabs={[{ value: "all", label: t("All", "Tous") }, ...CATEGORY_ORDER.map((c) => ({ value: c, label: <span className="flex items-center gap-1.5">{c === "strength" && !resistanceCleared(clearance) && <Lock size={13} />}{tl(CATEGORY_LABEL[c])}</span> }))]} />
      <Disclaimer kind="exercises" className="mb-5" />

      {cats.map((c) => {
        const items = list.filter((e) => e.category === c);
        if (!items.length) return null;
        return (
          <section key={c} className="mb-8">
            <h2 className="mb-3 flex items-center gap-2 text-[1.2rem] font-bold">
              {tl(CATEGORY_LABEL[c])}
              {c === "strength" && !resistanceCleared(clearance) && (
                <Badge tone="warn">
                  <Lock size={12} /> {t("Locked", "Verrouillé")}
                </Badge>
              )}
            </h2>
            {c === "crps" && <Disclaimer kind="crps" className="mb-3" />}
            {c === "strength" && (
              <div className="mb-3 space-y-3">
                <Disclaimer kind="strength" />
                <Notice tone="neutral" icon={<Dumbbell size={18} className="text-muted" />} title={t("Your equipment", "Votre équipement")}>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {dumbbells.filter((d) => d.owned).map((d) => (
                      <Badge key={d.id}>
                        {d.weightKg} kg — {dumbbellStatus(d, clearance) === "permitted" ? t("permitted", "autorisé") : dumbbellStatus(d, clearance) === "above-limit" ? t("above approved load", "au-delà de la charge autorisée") : t("awaiting clearance", "en attente d'autorisation")}
                      </Badge>
                    ))}
                  </div>
                  <Link href="/strength/" className="mt-2 inline-block text-sm font-semibold text-accent-strong">
                    {t("Strength & equipment →", "Force et équipement →")}
                  </Link>
                </Notice>
              </div>
            )}
            <div className="grid grid-cols-1 gap-2.5">
              {items.map((e) => {
                const lock = exerciseLock(e, clearance);
                const inRoutine = routine.items.some((i) => i.exerciseId === e.id && i.enabled);
                return (
                  <button key={e.id} type="button" onClick={() => setOpen(e)} className={cn("card press group flex items-center gap-3.5 p-3 text-left", inRoutine && "border-[color-mix(in_srgb,var(--accent)_45%,var(--border))]", lock.locked && "opacity-75")}>
                    <div className="relative w-24 shrink-0 rounded-[var(--radius-sm)] bg-surface-2">
                      <HandIllustration kind={e.illustration} size="sm" still />
                      {lock.locked && (
                        <span className="absolute inset-0 flex items-center justify-center rounded-[var(--radius-sm)] bg-surface/50">
                          <Lock size={22} className="text-warn" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 py-0.5">
                      <div className="font-bold leading-snug">{tl(e.name)}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-muted">{tl(e.area)}</div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {lock.locked ? <Badge tone="warn">{t("Needs clearance", "Autorisation requise")}</Badge> : inRoutine ? (
                          <Badge tone="ok">
                            <CheckCircle2 size={12} /> {t("In routine", "Dans la routine")}
                          </Badge>
                        ) : null}
                        {e.therapistDiscussion && <Badge tone="info">{t("Therapist", "Thérapeute")}</Badge>}
                        <Badge>{difficultyLabel(e.difficulty, t)}</Badge>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      {open && <ExerciseDetail ex={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
