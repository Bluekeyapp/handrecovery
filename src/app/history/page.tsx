"use client";
import Link from "next/link";
import { useState } from "react";
import { ListChecks, Pencil, Trash2 } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV, useSessions } from "@/lib/hooks";
import { getExercise } from "@/lib/exercises";
import { deleteSession, updateSession } from "@/lib/sessions";
import { formatDate } from "@/lib/dates";
import type { SessionItemLog, SessionLog } from "@/lib/types";
import { Badge, btnClass, Button, Card, Empty, Field, Modal, NumberInput, PageHeader, Segmented, Textarea, useToast } from "@/components/ui";

const wasDone = (i: SessionItemLog) => !i.skipped && (i.repsDone > 0 || (i.minutesDone ?? 0) > 0);

export default function HistoryPage() {
  const { tl } = usePrefs();
  const sessions = useSessions();
  const [routine] = useKV("routine");
  const [editing, setEditing] = useState<SessionLog | null>(null);
  const [removing, setRemoving] = useState<SessionLog | null>(null);
  const [shown, setShown] = useState(30);
  const toast = useToast();
  const time = (iso: string) => (iso ? new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "");
  const list = [...(sessions ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt));

  const setItem = (k: number, patch: Partial<SessionItemLog>) => editing && setEditing({ ...editing, items: editing.items.map((x, j) => (j === k ? { ...x, ...patch } : x)) });
  const setAmount = (k: number, v: number | null) => {
    if (!editing) return;
    const it = editing.items[k];
    const n = Math.max(0, v ?? 0);
    if (it.minutesDone != null) setItem(k, { minutesDone: n, skipped: n === 0 });
    else setItem(k, { repsDone: Math.round(n), setsDone: Math.min(it.plannedSets, Math.floor(Math.round(n) / Math.max(1, it.plannedReps))), skipped: Math.round(n) === 0 });
  };

  if (!sessions) return null;
  return (
    <div>
      <PageHeader title="Mes" accent="séances" subtitle="Vérifiez, corrigez ou supprimez une séance enregistrée." />
      {list.length === 0 ? (
        <Empty icon={<ListChecks size={28} />} title="Aucune séance" action={<Link href="/session/" className={btnClass()}>Démarrer une séance</Link>} />
      ) : (
        <div className="space-y-3">
          {list.slice(0, shown).map((s) => (
            <Card key={s.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold">{formatDate(s.date)}</div>
                  <div className="tabular text-sm text-muted">
                    {time(s.startedAt)} · {s.slot >= 0 ? `séance ${s.slot + 1}` : "séance supplémentaire"}
                  </div>
                </div>
                <div className="flex">
                  <Button size="icon" variant="ghost" aria-label="Corriger cette séance" onClick={() => setEditing(structuredClone(s))}>
                    <Pencil size={17} />
                  </Button>
                  <Button size="icon" variant="ghost" aria-label="Supprimer cette séance" onClick={() => setRemoving(s)}>
                    <Trash2 size={17} />
                  </Button>
                </div>
              </div>
              <p className="tabular mt-2 text-sm">
                {s.items.filter(wasDone).length}/{s.items.length} exercices
              </p>
              {(s.reducedLoad || s.stoppedEarly) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {s.reducedLoad && <Badge tone="info">Allégée</Badge>}
                  {s.stoppedEarly && <Badge tone="warn">Arrêtée avant la fin</Badge>}
                </div>
              )}
              {s.notes && <p className="mt-2 text-sm text-muted">{s.notes}</p>}
            </Card>
          ))}
          {list.length > shown && (
            <Button variant="outline" className="w-full" onClick={() => setShown(shown + 30)}>
              Voir les séances plus anciennes
            </Button>
          )}
        </div>
      )}

      {editing && (
        <Modal
          open
          wide
          onClose={() => setEditing(null)}
          title="Corriger la séance"
          footer={
            <>
              <Button variant="outline" onClick={() => setEditing(null)}>
                Annuler
              </Button>
              <Button
                onClick={async () => {
                  await updateSession(editing);
                  setEditing(null);
                  toast("Séance corrigée");
                }}
              >
                Enregistrer
              </Button>
            </>
          }
        >
          <div className="space-y-5">
            <Field label="Quelle séance est-ce ?">
              <Segmented
                size="sm"
                value={editing.slot}
                onChange={(slot) => setEditing({ ...editing, slot })}
                options={[...Array.from({ length: Math.max(routine.sessionsPerDay, editing.slot + 1) }, (_, i) => ({ value: i, label: `Séance ${i + 1}` })), { value: -1, label: "Supplémentaire" }]}
              />
            </Field>
            <div>
              <div className="mb-1 text-sm font-medium">Ce que vous avez fait</div>
              <ul className="divide-y divide-border">
                {editing.items.map((i, k) => {
                  const ex = getExercise(i.exerciseId);
                  const name = ex ? tl(ex.name) : i.exerciseId;
                  const timed = i.minutesDone != null;
                  return (
                    <li key={i.exerciseId} className="py-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 text-sm font-medium">{name}</span>
                        <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted">
                          <NumberInput className="w-20" min={0} step={timed ? 0.5 : 1} value={timed ? i.minutesDone! : i.repsDone} onChange={(v) => setAmount(k, v)} aria-label={`${name} — ${timed ? "min" : "répétitions"}`} />
                          {timed ? "min" : "rép."}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <Field label="Notes">
              <Textarea value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Supprimer cette séance ?"
        footer={
          <>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (removing) await deleteSession(removing);
                setRemoving(null);
                toast("Séance supprimée");
              }}
            >
              Supprimer
            </Button>
          </>
        }
      >
        {removing && (
          <p className="text-sm">
            {formatDate(removing.date)}, {time(removing.startedAt)}. C'est définitif.
          </p>
        )}
      </Modal>
    </div>
  );
}
