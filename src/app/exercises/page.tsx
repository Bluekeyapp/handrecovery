"use client";
import { useState } from "react";
import { CheckCircle2, Search } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import { CATEGORY_LABEL, CATEGORY_ORDER, EXERCISES } from "@/lib/exercises";
import type { ExerciseCategory, ExerciseDef } from "@/lib/types";
import { HandIllustration } from "@/components/HandIllustration";
import { ExerciseDetail, difficultyLabel } from "@/components/ExerciseDetail";
import { Badge, cn, Input, PageHeader, Tabs } from "@/components/ui";

export default function ExercisesPage() {
  const { tl } = usePrefs();
  const [routine] = useKV("routine");
  const [cat, setCat] = useState<ExerciseCategory | "all">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<ExerciseDef | null>(null);

  const list = EXERCISES.filter((e) => (cat === "all" || e.category === cat) && (!q || `${e.name} ${e.area}`.toLowerCase().includes(q.toLowerCase())));
  const cats = cat === "all" ? CATEGORY_ORDER : [cat];

  return (
    <div>
      <PageHeader title="Mes" accent="exercices" subtitle="Touchez un exercice pour voir le mouvement et l'ajouter à votre routine." />
      <div className="relative mb-3">
        <Search size={17} className="pointer-events-none absolute top-3.5 left-3 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher" className="pl-9" aria-label="Rechercher" />
      </div>
      <Tabs value={cat} onChange={setCat} tabs={[{ value: "all", label: "Tous" }, ...CATEGORY_ORDER.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))]} />

      {cats.map((c) => {
        const items = list.filter((e) => e.category === c);
        if (!items.length) return null;
        return (
          <section key={c} className="mb-8">
            <h2 className="mb-3 text-[1.2rem] font-bold">{CATEGORY_LABEL[c]}</h2>
            <div className="grid grid-cols-1 gap-2.5">
              {items.map((e) => {
                const inRoutine = routine.items.some((i) => i.exerciseId === e.id && i.enabled);
                return (
                  <button key={e.id} type="button" onClick={() => setOpen(e)} className={cn("card press group flex items-center gap-3.5 p-3 text-left", inRoutine && "border-[color-mix(in_srgb,var(--accent)_45%,var(--border))]")}>
                    <div className="w-24 shrink-0 rounded-[var(--radius-sm)] bg-surface-2">
                      <HandIllustration kind={e.illustration} size="sm" still />
                    </div>
                    <div className="min-w-0 flex-1 py-0.5">
                      <div className="font-bold leading-snug">{tl(e.name)}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-muted">{tl(e.area)}</div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {inRoutine && (
                          <Badge tone="ok">
                            <CheckCircle2 size={12} /> Dans la routine
                          </Badge>
                        )}
                        <Badge>{difficultyLabel(e.difficulty)}</Badge>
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
