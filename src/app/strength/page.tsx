"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CheckCircle2, Dumbbell, Lock, Plus, ShieldAlert, Trash2, TrendingUp } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import { getDB } from "@/lib/db";
import { EXERCISES, getExercise } from "@/lib/exercises";
import { canLogStrength, dumbbellStatus, exerciseLock, progressionNote, resistanceCleared, type DumbbellStatus } from "@/lib/safety";
import { formatDate, todayISO } from "@/lib/dates";
import type { Equipment, StrengthLog } from "@/lib/types";
import { ClearanceStatus } from "@/components/shared";
import { Disclaimer } from "@/components/Disclaimer";
import { TrendChart } from "@/components/charts";
import { Badge, btnClass, Button, Card, CardTitle, Empty, Field, Input, Modal, Notice, NumberInput, PageHeader, PainScale, Select, Switch, useToast } from "@/components/ui";

export default function StrengthPage() {
  const { t, tl, lang } = usePrefs();
  const [clearance] = useKV("clearance");
  const equipment = useLiveQuery(() => getDB().equipment.toArray(), []) ?? [];
  const logs = useLiveQuery(() => getDB().strength.orderBy("date").toArray(), []) ?? [];
  const toast = useToast();
  const [eqEdit, setEqEdit] = useState<Equipment | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const cleared = resistanceCleared(clearance);
  const strengthEx = EXERCISES.filter((e) => e.category === "strength");
  const unlocked = strengthEx.filter((e) => !exerciseLock(e, clearance).locked);
  const ownedDumbbells = equipment.filter((e) => e.kind === "dumbbell" && e.owned && e.weightKg != null).map((e) => e.weightKg!) as number[];

  const statusBadge = (s: DumbbellStatus) =>
    s === "permitted" ? (
      <Badge tone="ok">
        <CheckCircle2 size={12} /> {t("Permitted by clinician", "Autorisé par le clinicien")}
      </Badge>
    ) : s === "above-limit" ? (
      <Badge tone="danger">{t("Above approved load", "Au-delà de la charge autorisée")}</Badge>
    ) : s === "not-owned" ? (
      <Badge>{t("Not owned", "Non possédé")}</Badge>
    ) : (
      <Badge tone="warn">
        <Lock size={12} /> {t("Awaiting clearance", "En attente d'autorisation")}
      </Badge>
    );

  const byExercise = useMemo(() => {
    const ids = [...new Set(logs.map((l) => l.exerciseId))];
    return ids.map((id) => ({ id, rows: logs.filter((l) => l.exerciseId === id).map((l) => ({ date: l.date, load: l.loadKg, reps: l.sets * l.reps })) }));
  }, [logs]);

  return (
    <div>
      <PageHeader title={t("Strength &", "Force et")} accent={t("equipment", "équipement")} subtitle={t("Manage your equipment and resistance clearance. Strength work stays locked until your surgeon explicitly approves it.", "Gérez votre équipement et l'autorisation de renforcement. Le renforcement reste verrouillé jusqu'à l'accord explicite de votre chirurgien.")} />
      {!cleared ? <Disclaimer kind="strength" className="mb-5" /> : <Notice tone="info" className="mb-5">{t("Resistance clearance is recorded. Use only the exercises and loads your clinician approved, and progress conservatively.", "L'autorisation de renforcement est enregistrée. Utilisez uniquement les exercices et charges approuvés par votre clinicien, et progressez prudemment.")}</Notice>}

      <div className="grid grid-cols-1 gap-5">
        <Card className="h-fit">
          <CardTitle icon={<ShieldAlert size={18} />} action={<Link href="/records/?tab=clearance" className="text-sm font-medium text-accent">{t("Record clearance", "Enregistrer")}</Link>}>
            {t("Medical clearance status", "État des autorisations médicales")}
          </CardTitle>
          <ClearanceStatus c={clearance} />
          <div className="mt-3 rounded-[var(--radius-sm)] bg-surface-2 p-3 text-sm">
            <div className="text-xs text-muted">{t("Maximum approved load", "Charge maximale autorisée")}</div>
            <div className="font-medium">{clearance.maxLoadKg != null ? `${clearance.maxLoadKg} kg` : t("None approved", "Aucune autorisée")}</div>
            <div className="mt-2 text-xs text-muted">{t("Permitted resistance exercises", "Exercices contre résistance autorisés")}</div>
            <div className="font-medium">{clearance.permittedResistanceExercises.length ? clearance.permittedResistanceExercises.map((id) => tl(getExercise(id)?.name)).join(", ") : t("None", "Aucun")}</div>
          </div>
        </Card>

        <Card>
          <CardTitle icon={<Dumbbell size={18} />} action={<Button size="sm" variant="secondary" onClick={() => setEqEdit({ kind: "dumbbell", name: "", weightKg: null, owned: true, notes: "" })}><Plus size={15} /> {t("Add", "Ajouter")}</Button>}>
            {t("My equipment", "Mon équipement")}
          </CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr className="border-b border-border">
                  <th className="py-2 font-medium">{t("Item", "Élément")}</th>
                  <th className="font-medium">{t("Weight", "Poids")}</th>
                  <th className="font-medium">{t("Status", "Statut")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {equipment.map((e) => (
                  <tr key={e.id} className="border-b border-border/60">
                    <td className="py-2.5 font-medium">{e.name || e.kind}</td>
                    <td className="tabular">{e.weightKg != null ? `${e.weightKg} kg` : "—"}</td>
                    <td>{e.kind === "dumbbell" ? statusBadge(dumbbellStatus(e, clearance)) : cleared ? <Badge>{t("Use as approved", "Selon accord")}</Badge> : statusBadge("awaiting")}</td>
                    <td className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => setEqEdit({ ...e })}>
                        {t("Edit", "Modifier")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 space-y-2">
            {[...ownedDumbbells]
              .sort((a, b) => a - b)
              .slice(0, -1)
              .map((w) => (
                <p key={w} className="text-xs text-muted">
                  • {tl(progressionNote(w, ownedDumbbells))}
                </p>
              ))}
          </div>
        </Card>
      </div>

      <Card className="mt-5">
        <CardTitle>{t("Exercise compatibility", "Compatibilité des exercices")}</CardTitle>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-border">
                <th className="py-2 font-medium">{t("Planned exercise", "Exercice prévu")}</th>
                <th className="font-medium">{t("Equipment", "Équipement")}</th>
                <th className="font-medium">{t("Status", "Statut")}</th>
              </tr>
            </thead>
            <tbody>
              {strengthEx.map((e) => {
                const lock = exerciseLock(e, clearance);
                const allowedDb = e.usesDumbbell ? equipment.filter((q) => q.kind === "dumbbell" && dumbbellStatus(q, clearance) === "permitted") : [];
                return (
                  <tr key={e.id} className="border-b border-border/60 align-top">
                    <td className="py-2.5 font-medium">{tl(e.name)}</td>
                    <td className="text-muted">
                      {tl(e.equipment)}
                      {e.usesDumbbell && !lock.locked && <div className="text-xs">{allowedDb.length ? allowedDb.map((d) => `${d.weightKg} kg`).join(", ") : t("no dumbbell within approved load", "aucun haltère dans la charge autorisée")}</div>}
                    </td>
                    <td>
                      {lock.locked ? (
                        <Badge tone="warn">
                          <Lock size={12} /> {t("Locked", "Verrouillé")}
                        </Badge>
                      ) : (
                        <Badge tone="ok">{t("Permitted", "Autorisé")}</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-5">
        <CardTitle icon={<TrendingUp size={18} />} action={<Button size="sm" disabled={unlocked.length === 0} onClick={() => setLogOpen(true)}><Plus size={15} /> {t("Log resistance work", "Noter un exercice")}</Button>}>
          {t("Resistance & repetition history", "Historique des charges et répétitions")}
        </CardTitle>
        {unlocked.length === 0 && (
          <p className="mb-3 text-sm text-muted">{t("Logging is disabled until at least one resistance exercise is explicitly permitted.", "La saisie est désactivée tant qu'aucun exercice contre résistance n'est explicitement autorisé.")}</p>
        )}
        {logs.length === 0 ? (
          <Empty title={t("No resistance work recorded", "Aucun exercice de renforcement enregistré")} />
        ) : (
          <div className="space-y-6">
            {byExercise.map(({ id, rows }) => (
              <div key={id}>
                <div className="mb-1 font-medium">{tl(getExercise(id)?.name)}</div>
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <div className="text-xs text-muted">{t("Load (kg)", "Charge (kg)")}</div>
                    <TrendChart data={rows} unit="kg" series={[{ key: "load", label: t("Load", "Charge") }]} height={160} yDomain={[0, "auto"]} />
                  </div>
                  <div>
                    <div className="text-xs text-muted">{t("Total repetitions", "Répétitions totales")}</div>
                    <TrendChart data={rows} series={[{ key: "reps", label: t("Repetitions", "Répétitions") }]} height={160} yDomain={[0, "auto"]} />
                  </div>
                </div>
              </div>
            ))}
            <table className="tabular w-full text-left text-sm">
              <tbody>
                {[...logs].reverse().map((l) => (
                  <tr key={l.id} className="border-b border-border/60">
                    <td className="py-2">{formatDate(l.date, lang)}</td>
                    <td>{tl(getExercise(l.exerciseId)?.name)}</td>
                    <td>{l.loadKg} kg</td>
                    <td>
                      {l.sets}×{l.reps}
                    </td>
                    <td>{l.painAfter != null ? `${t("pain", "douleur")} ${l.painAfter}` : ""}</td>
                    <td className="text-right">
                      <Button size="icon" variant="ghost" aria-label={t("Delete", "Supprimer")} onClick={async () => { if (confirm(t("Delete this entry permanently?", "Supprimer définitivement ?"))) await getDB().strength.delete(l.id!); }}>
                        <Trash2 size={15} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {eqEdit && <EquipmentModal eq={eqEdit} onClose={() => setEqEdit(null)} onSaved={() => toast(t("Equipment saved", "Équipement enregistré"))} />}
      {logOpen && <StrengthLogModal onClose={() => setLogOpen(false)} equipment={equipment} />}
    </div>
  );
}

function EquipmentModal({ eq, onClose, onSaved }: { eq: Equipment; onClose: () => void; onSaved: () => void }) {
  const { t } = usePrefs();
  const [e, setE] = useState(eq);
  return (
    <Modal
      open
      onClose={onClose}
      title={eq.id ? t("Edit equipment", "Modifier l'équipement") : t("Add equipment", "Ajouter un équipement")}
      footer={
        <>
          {eq.id && (
            <Button variant="ghost" className="mr-auto text-danger" onClick={async () => { await getDB().equipment.delete(eq.id!); onClose(); }}>
              <Trash2 size={15} /> {t("Delete", "Supprimer")}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            {t("Cancel", "Annuler")}
          </Button>
          <Button onClick={async () => { await getDB().equipment.put(e); onSaved(); onClose(); }}>{t("Save", "Enregistrer")}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("Type", "Type")}>
          <Select value={e.kind} onChange={(x) => setE({ ...e, kind: x.target.value as Equipment["kind"] })}>
            <option value="dumbbell">{t("Dumbbell", "Haltère")}</option>
            <option value="putty">{t("Therapy putty", "Pâte thérapeutique")}</option>
            <option value="band">{t("Resistance band", "Élastique")}</option>
            <option value="ball">{t("Soft ball", "Balle souple")}</option>
            <option value="other">{t("Other", "Autre")}</option>
          </Select>
        </Field>
        <Field label={t("Name", "Nom")}>
          <Input value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} />
        </Field>
        <Field label={t("Weight (kg, optional)", "Poids (kg, facultatif)")}>
          <NumberInput min={0} max={50} step={0.25} value={e.weightKg} onChange={(v) => setE({ ...e, weightKg: v })} />
        </Field>
        <Switch checked={e.owned} onChange={(v) => setE({ ...e, owned: v })} label={t("I own this", "Je le possède")} />
      </div>
    </Modal>
  );
}

function StrengthLogModal({ onClose, equipment }: { onClose: () => void; equipment: Equipment[] }) {
  const { t, tl } = usePrefs();
  const [clearance] = useKV("clearance");
  const unlocked = EXERCISES.filter((e) => e.category === "strength" && !exerciseLock(e, clearance).locked);
  const [l, setL] = useState<StrengthLog>({ date: todayISO(), exerciseId: unlocked[0]?.id ?? "", equipmentId: null, loadKg: 0, sets: 1, reps: 5, painAfter: null, notes: "" });
  // The clearance may load after the first render: fall back to the first permitted exercise.
  const exerciseId = unlocked.some((e) => e.id === l.exerciseId) ? l.exerciseId : (unlocked[0]?.id ?? "");
  const ex = getExercise(exerciseId);
  const check = ex ? canLogStrength(ex, Math.max(l.loadKg, equipment.find((q) => q.id === l.equipmentId)?.weightKg ?? 0), clearance) : { ok: false, reasons: [{ en: "No resistance exercise is permitted.", fr: "Aucun exercice de renforcement n'est autorisé." }] };
  return (
    <Modal
      open
      onClose={onClose}
      title={t("Log resistance work", "Noter un exercice de renforcement")}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("Cancel", "Annuler")}
          </Button>
          <Button disabled={!check.ok} onClick={async () => { await getDB().strength.add({ ...l, exerciseId }); onClose(); }}>
            {t("Save", "Enregistrer")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("Exercise (permitted only)", "Exercice (autorisés uniquement)")}>
          <Select value={exerciseId} onChange={(e) => setL({ ...l, exerciseId: e.target.value })}>
            {unlocked.map((e) => (
              <option key={e.id} value={e.id}>
                {tl(e.name)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("Equipment", "Équipement")}>
          <Select
            value={l.equipmentId ?? ""}
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : null;
              const q = equipment.find((x) => x.id === id);
              setL({ ...l, equipmentId: id, loadKg: q?.weightKg ?? 0 });
            }}
          >
            <option value="">{t("None / bodyweight / putty", "Aucun / poids du corps / pâte")}</option>
            {equipment.filter((q) => q.owned).map((q) => (
              <option key={q.id} value={q.id}>
                {q.name} {q.weightKg != null ? `(${q.weightKg} kg)` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label={t("Load (kg)", "Charge (kg)")}>
            <NumberInput min={0} max={50} step={0.25} value={l.loadKg} onChange={(v) => setL({ ...l, loadKg: v ?? 0 })} />
          </Field>
          <Field label={t("Sets", "Séries")}>
            <NumberInput min={1} max={10} value={l.sets} onChange={(v) => setL({ ...l, sets: v ?? 1 })} />
          </Field>
          <Field label={t("Reps", "Rép.")}>
            <NumberInput min={1} max={50} value={l.reps} onChange={(v) => setL({ ...l, reps: v ?? 1 })} />
          </Field>
        </div>
        <Field label={t("Pain after (0–10)", "Douleur après (0–10)")}>
          <PainScale value={l.painAfter} onChange={(v) => setL({ ...l, painAfter: v })} />
        </Field>
        {!check.ok && (
          <Notice tone="danger">
            <ul className="list-disc pl-4">
              {check.reasons.map((r) => (
                <li key={r.en}>{tl(r)}</li>
              ))}
            </ul>
          </Notice>
        )}
        <p className="text-xs text-muted">{t("Never jump straight from 1 kg to 2 kg or from 2 kg to 5 kg. Increase load only with clinician approval.", "Ne passez jamais directement de 1 à 2 kg ni de 2 à 5 kg. N'augmentez la charge qu'avec l'accord du clinicien.")}</p>
        <Link href="/records/?tab=clearance" className={btnClass("ghost", "sm")}>
          {t("Review clearance", "Voir les autorisations")}
        </Link>
      </div>
    </Modal>
  );
}
