"use client";
import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Dumbbell, Plus, Trash2, TrendingUp } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { getDB } from "@/lib/db";
import { EXERCISES, getExercise } from "@/lib/exercises";
import { formatDate, num, todayISO } from "@/lib/dates";
import type { Equipment, StrengthLog } from "@/lib/types";
import { TrendChart } from "@/components/charts";
import { Button, Card, CardTitle, Empty, Field, Input, Modal, NumberInput, PageHeader, Select, useToast } from "@/components/ui";

const KINDS: Record<Equipment["kind"], string> = { dumbbell: "Haltère", putty: "Pâte thérapeutique", band: "Élastique", ball: "Balle souple", other: "Autre" };
const itemName = (e: Equipment) => e.name || KINDS[e.kind];

export default function StrengthPage() {
  const { tl } = usePrefs();
  const equipment = useLiveQuery(() => getDB().equipment.toArray(), []) ?? [];
  const logs = useLiveQuery(() => getDB().strength.orderBy("date").toArray(), []) ?? [];
  const [eqEdit, setEqEdit] = useState<Equipment | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const byExercise = useMemo(() => {
    const ids = [...new Set(logs.map((l) => l.exerciseId))];
    return ids.map((id) => ({ id, rows: logs.filter((l) => l.exerciseId === id).map((l) => ({ date: l.date, load: l.loadKg, reps: l.sets * l.reps })) }));
  }, [logs]);

  return (
    <div>
      <PageHeader
        title="Force et"
        accent="équipement"
        action={
          <Button onClick={() => setLogOpen(true)}>
            <Plus size={18} /> Noter un exercice
          </Button>
        }
      />
      <div className="space-y-5">
        <Card>
          <CardTitle icon={<Dumbbell size={18} />} action={<Button size="sm" variant="secondary" onClick={() => setEqEdit({ kind: "dumbbell", name: "", weightKg: null, owned: true, notes: "" })}><Plus size={15} /> Ajouter</Button>}>
            Mon équipement
          </CardTitle>
          {equipment.length === 0 ? (
            <p className="text-sm text-muted">Ajoutez vos haltères, élastiques ou balles.</p>
          ) : (
            <ul className="divide-y divide-border">
              {equipment.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="flex-1 font-medium">{itemName(e)}</span>
                  <span className="tabular text-muted">{e.weightKg != null ? `${num(e.weightKg)} kg` : ""}</span>
                  <Button size="sm" variant="ghost" onClick={() => setEqEdit({ ...e })}>
                    Modifier
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle icon={<TrendingUp size={18} />}>Charges et répétitions</CardTitle>
          {logs.length === 0 ? (
            <Empty title="Rien de noté pour l'instant" />
          ) : (
            <div className="space-y-6">
              {byExercise.map(({ id, rows }) => (
                <div key={id}>
                  <div className="mb-1 font-medium">{tl(getExercise(id)?.name)}</div>
                  <div className="text-xs text-muted">Charge (kg)</div>
                  <TrendChart data={rows} unit="kg" series={[{ key: "load", label: "Charge" }]} height={160} yDomain={[0, "auto"]} />
                  <div className="mt-3 text-xs text-muted">Répétitions totales</div>
                  <TrendChart data={rows} series={[{ key: "reps", label: "Répétitions" }]} height={160} yDomain={[0, "auto"]} />
                </div>
              ))}
              <ul className="divide-y divide-border">
                {[...logs].reverse().map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{tl(getExercise(l.exerciseId)?.name)}</div>
                      <div className="tabular text-xs text-muted">
                        {formatDate(l.date)} · {num(l.loadKg)} kg · {l.sets}×{l.reps}
                      </div>
                    </div>
                    <Button size="icon" variant="ghost" aria-label="Supprimer" onClick={async () => { if (confirm("Supprimer définitivement ?")) await getDB().strength.delete(l.id!); }}>
                      <Trash2 size={15} />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
      {eqEdit && <EquipmentModal eq={eqEdit} onClose={() => setEqEdit(null)} />}
      {logOpen && <StrengthLogModal onClose={() => setLogOpen(false)} equipment={equipment} />}
    </div>
  );
}

function EquipmentModal({ eq, onClose }: { eq: Equipment; onClose: () => void }) {
  const [e, setE] = useState(eq);
  const toast = useToast();
  return (
    <Modal
      open
      onClose={onClose}
      title={eq.id ? "Modifier l'équipement" : "Ajouter un équipement"}
      footer={
        <>
          {eq.id && (
            <Button variant="ghost" className="mr-auto text-danger" onClick={async () => { await getDB().equipment.delete(eq.id!); onClose(); }}>
              <Trash2 size={15} /> Supprimer
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={async () => { await getDB().equipment.put(e); toast("Équipement enregistré"); onClose(); }}>Enregistrer</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Type">
          <Select value={e.kind} onChange={(x) => setE({ ...e, kind: x.target.value as Equipment["kind"] })}>
            {Object.entries(KINDS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nom">
          <Input value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} />
        </Field>
        <Field label="Poids (kg, facultatif)">
          <NumberInput min={0} step={0.25} value={e.weightKg} onChange={(v) => setE({ ...e, weightKg: v })} />
        </Field>
      </div>
    </Modal>
  );
}

function StrengthLogModal({ onClose, equipment }: { onClose: () => void; equipment: Equipment[] }) {
  const { tl } = usePrefs();
  const exercises = EXERCISES.filter((e) => e.category === "strength");
  const [l, setL] = useState<StrengthLog>({ date: todayISO(), exerciseId: exercises[0].id, equipmentId: null, loadKg: 0, sets: 1, reps: 10, notes: "" });
  return (
    <Modal
      open
      onClose={onClose}
      title="Noter un exercice de force"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={async () => { await getDB().strength.add(l); onClose(); }}>Enregistrer</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Date">
          <Input type="date" value={l.date} max={todayISO()} onChange={(e) => e.target.value && setL({ ...l, date: e.target.value })} />
        </Field>
        <Field label="Exercice">
          <Select value={l.exerciseId} onChange={(e) => setL({ ...l, exerciseId: e.target.value })}>
            {exercises.map((e) => (
              <option key={e.id} value={e.id}>
                {tl(e.name)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Équipement">
          <Select
            value={l.equipmentId ?? ""}
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : null;
              setL({ ...l, equipmentId: id, loadKg: equipment.find((x) => x.id === id)?.weightKg ?? 0 });
            }}
          >
            <option value="">Aucun</option>
            {equipment.map((q) => (
              <option key={q.id} value={q.id}>
                {itemName(q)} {q.weightKg != null ? `(${num(q.weightKg)} kg)` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="Charge (kg)">
            <NumberInput min={0} step={0.25} value={l.loadKg} onChange={(v) => setL({ ...l, loadKg: v ?? 0 })} />
          </Field>
          <Field label="Séries">
            <NumberInput min={1} value={l.sets} onChange={(v) => setL({ ...l, sets: v ?? 1 })} />
          </Field>
          <Field label="Rép.">
            <NumberInput min={1} value={l.reps} onChange={(v) => setL({ ...l, reps: v ?? 1 })} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
