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
import { Badge, btnClass, Button, Card, cn, Empty, Field, Modal, NumberInput, PageHeader, PainScale, SampleBadge, Segmented, Textarea, useToast } from "@/components/ui";

const wasDone = (i: SessionItemLog) => !i.skipped && (i.repsDone > 0 || (i.minutesDone ?? 0) > 0);

export default function HistoryPage() {
  const { t, tl, lang } = usePrefs();
  const sessions = useSessions();
  const [routine] = useKV("routine");
  const [editing, setEditing] = useState<SessionLog | null>(null);
  const [removing, setRemoving] = useState<SessionLog | null>(null);
  const [shown, setShown] = useState(30);
  const toast = useToast();
  const time = (iso: string) => (iso ? new Date(iso).toLocaleTimeString(lang === "fr" ? "fr-FR" : "en-GB", { hour: "2-digit", minute: "2-digit" }) : "");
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
      <PageHeader title={t("My", "Mes")} accent={t("sessions", "séances")} subtitle={t("Check, correct or delete a saved session.", "Vérifiez, corrigez ou supprimez une séance enregistrée.")} />
      {list.length === 0 ? (
        <Empty icon={<ListChecks size={28} />} title={t("No sessions yet", "Aucune séance")} action={<Link href="/session/" className={btnClass()}>{t("Start a session", "Démarrer une séance")}</Link>} />
      ) : (
        <div className="space-y-3">
          {list.slice(0, shown).map((s) => (
            <Card key={s.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold">{formatDate(s.date, lang)}</div>
                  <div className="tabular text-sm text-muted">
                    {time(s.startedAt)} · {s.slot >= 0 ? `${t("session", "séance")} ${s.slot + 1}` : t("extra session", "séance supplémentaire")}
                  </div>
                </div>
                <div className="flex">
                  <Button size="icon" variant="ghost" aria-label={t("Correct this session", "Corriger cette séance")} onClick={() => setEditing(structuredClone(s))}>
                    <Pencil size={17} />
                  </Button>
                  <Button size="icon" variant="ghost" aria-label={t("Delete this session", "Supprimer cette séance")} onClick={() => setRemoving(s)}>
                    <Trash2 size={17} />
                  </Button>
                </div>
              </div>
              <p className="tabular mt-2 text-sm">
                {s.items.filter(wasDone).length}/{s.items.length} {t("exercises", "exercices")} · {t("pain", "douleur")} {s.painBefore ?? "—"} → {s.painAfter ?? "—"}
              </p>
              {(s.reducedLoad || s.stoppedEarly || s.sample) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {s.sample && <SampleBadge />}
                  {s.reducedLoad && <Badge tone="info">{t("Lighter", "Allégée")}</Badge>}
                  {s.stoppedEarly && <Badge tone="warn">{t("Stopped early", "Arrêtée avant la fin")}</Badge>}
                </div>
              )}
              {s.notes && <p className="mt-2 text-sm text-muted">{s.notes}</p>}
            </Card>
          ))}
          {list.length > shown && (
            <Button variant="outline" className="w-full" onClick={() => setShown(shown + 30)}>
              {t("Show older sessions", "Voir les séances plus anciennes")}
            </Button>
          )}
        </div>
      )}

      {editing && (
        <Modal
          open
          wide
          onClose={() => setEditing(null)}
          title={t("Correct the session", "Corriger la séance")}
          footer={
            <>
              <Button variant="outline" onClick={() => setEditing(null)}>
                {t("Cancel", "Annuler")}
              </Button>
              <Button
                onClick={async () => {
                  await updateSession(editing);
                  setEditing(null);
                  toast(t("Session corrected", "Séance corrigée"));
                }}
              >
                {t("Save", "Enregistrer")}
              </Button>
            </>
          }
        >
          <div className="space-y-5">
            <Field label={t("Pain before (0–10)", "Douleur avant (0–10)")}>
              <PainScale value={editing.painBefore} onChange={(painBefore) => setEditing({ ...editing, painBefore })} label={t("Pain before", "Douleur avant")} />
            </Field>
            <Field label={t("Pain after (0–10)", "Douleur après (0–10)")}>
              <PainScale value={editing.painAfter} onChange={(painAfter) => setEditing({ ...editing, painAfter })} label={t("Pain after", "Douleur après")} />
            </Field>
            <Field label={t("Which session is this?", "Quelle séance est-ce ?")}>
              <Segmented
                size="sm"
                value={editing.slot}
                onChange={(slot) => setEditing({ ...editing, slot })}
                options={[...Array.from({ length: Math.max(routine.sessionsPerDay, editing.slot + 1) }, (_, i) => ({ value: i, label: `${t("Session", "Séance")} ${i + 1}` })), { value: -1, label: t("Extra", "Supplémentaire") }]}
              />
            </Field>
            <div>
              <div className="mb-1 text-sm font-medium">{t("What you did", "Ce que vous avez fait")}</div>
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
                          <NumberInput className="w-20" min={0} max={timed ? 120 : 500} step={timed ? 0.5 : 1} value={timed ? i.minutesDone! : i.repsDone} onChange={(v) => setAmount(k, v)} aria-label={`${name} — ${timed ? "min" : t("repetitions", "répétitions")}`} />
                          {timed ? "min" : t("reps", "rép.")}
                        </span>
                      </div>
                      <button type="button" aria-pressed={i.discomfort} onClick={() => setItem(k, { discomfort: !i.discomfort })} className={cn("mt-2 rounded-full border px-3 py-1.5 text-sm", i.discomfort ? "border-warn bg-warn-soft text-warn" : "border-border")}>
                        {t("Caused discomfort", "A causé une gêne")}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <Field label={t("Notes", "Notes")}>
              <Textarea value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t("Delete this session?", "Supprimer cette séance ?")}
        footer={
          <>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              {t("Cancel", "Annuler")}
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (removing) await deleteSession(removing);
                setRemoving(null);
                toast(t("Session deleted", "Séance supprimée"));
              }}
            >
              {t("Delete", "Supprimer")}
            </Button>
          </>
        }
      >
        {removing && (
          <p className="text-sm">
            {formatDate(removing.date, lang)}, {time(removing.startedAt)}. {t("This cannot be undone. The pain values it added to that day's entry are removed too.", "C'est définitif. Les valeurs de douleur qu'elle avait ajoutées à la saisie du jour sont aussi retirées.")}
          </p>
        )}
      </Modal>
    </div>
  );
}
