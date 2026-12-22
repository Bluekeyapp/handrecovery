"use client";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarPlus, CheckCircle2, Circle, Download, ExternalLink, FileUp, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import { getDB } from "@/lib/db";
import { EXERCISES } from "@/lib/exercises";
import { formatDate, todayISO } from "@/lib/dates";
import { downloadBlob } from "@/lib/backup";
import type { Appointment, Clearance, DocCategory, MedicalDocument, Question } from "@/lib/types";
import { ClearanceStatus } from "@/components/shared";
import { Disclaimer } from "@/components/Disclaimer";
import { Badge, Button, Card, CardTitle, cn, Empty, Field, Input, Modal, Notice, NumberInput, PageHeader, Segmented, Select, Switch, Tabs, Textarea, useToast } from "@/components/ui";

type Tab = "clearance" | "documents" | "questions" | "appointments";

export default function RecordsPage() {
  const { t } = usePrefs();
  const [tab, setTab] = useState<Tab>("clearance");
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    if (p && ["clearance", "documents", "questions", "appointments"].includes(p)) setTab(p);
  }, []);
  return (
    <div>
      <PageHeader title={t("Medical", "Dossier")} accent={t("records", "médical")} subtitle={t("Keep clearance, documents, questions and appointments in one place. Stored only on this device.", "Regroupez autorisations, documents, questions et rendez-vous. Stockés uniquement sur cet appareil.")} />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "clearance", label: t("Medical clearance", "Autorisations") },
          { value: "questions", label: t("Questions for surgeon", "Questions au chirurgien") },
          { value: "documents", label: t("Documents", "Documents") },
          { value: "appointments", label: t("Appointments", "Rendez-vous") },
        ]}
      />
      {tab === "clearance" && <ClearanceEditor />}
      {tab === "documents" && <Documents />}
      {tab === "questions" && <Questions />}
      {tab === "appointments" && <Appointments />}
    </div>
  );
}

// ---------------------------------------------------------------------------
function ClearanceEditor() {
  const { t, tl } = usePrefs();
  const [stored, setStored, loaded] = useKV("clearance");
  const [c, setC] = useState<Clearance>(stored);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [ack, setAck] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (loaded) setC(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const set = <K extends keyof Clearance>(k: K, v: Clearance[K]) => setC((x) => ({ ...x, [k]: v }));
  const escalating = (c.fractureHealingConfirmed === true && stored.fractureHealingConfirmed !== true) || (c.resistanceApproved && !stored.resistanceApproved) || c.permittedResistanceExercises.some((id) => !stored.permittedResistanceExercises.includes(id)) || (c.maxLoadKg ?? 0) > (stored.maxLoadKg ?? 0);

  const problems: string[] = []; // blocking
  const warnings: string[] = [];
  if (c.fractureHealingConfirmed === true && !c.fractureHealingConfirmedBy.trim()) problems.push(t("Enter who confirmed fracture healing.", "Indiquez qui a confirmé la consolidation."));
  if (c.resistanceApproved && !c.resistanceApprovedBy.trim()) problems.push(t("Enter which clinician approved resistance training.", "Indiquez quel clinicien a autorisé le renforcement."));
  if (c.resistanceApproved && !c.resistanceApprovedDate) problems.push(t("Enter the date of the resistance approval.", "Indiquez la date de l'autorisation de renforcement."));
  if (c.resistanceApproved && c.fractureHealingConfirmed !== true) warnings.push(t("Resistance exercises stay locked until fracture healing is also recorded as confirmed.", "Les exercices de renforcement restent verrouillés tant que la consolidation n'est pas aussi enregistrée comme confirmée."));
  if (c.resistanceApproved && c.permittedResistanceExercises.length === 0) warnings.push(t("Tick the specific exercises your surgeon permitted — none will unlock otherwise.", "Cochez les exercices précisément autorisés par votre chirurgien — aucun ne sera déverrouillé sinon."));
  if (c.permittedResistanceExercises.length && !c.resistanceApproved) warnings.push(t("Permitted exercises have no effect until resistance training is approved.", "Les exercices autorisés n'ont aucun effet tant que le renforcement n'est pas autorisé."));

  const doSave = async () => {
    await setStored({ ...c, updatedAt: new Date().toISOString() });
    setConfirmOpen(false);
    setAck(false);
    toast(t("Clearance saved", "Autorisations enregistrées"));
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="space-y-4">
        <Card>
          <CardTitle icon={<ShieldCheck size={18} />}>{t("Currently recorded", "Actuellement enregistré")}</CardTitle>
          <ClearanceStatus c={stored} />
        </Card>
        <Notice tone="warn">
          {t(
            "Movement clearance is NOT resistance clearance. Only record what your surgeon or therapist has explicitly confirmed. Do not invent or assume approval — nothing unlocks automatically with time.",
            "L'autorisation de bouger N'EST PAS une autorisation de renforcement. N'enregistrez que ce que votre chirurgien ou thérapeute a explicitement confirmé. Ne supposez aucune autorisation — rien ne se déverrouille automatiquement avec le temps.",
          )}
        </Notice>
      </div>
      <div className="space-y-4">
        <Card>
          <CardTitle>{t("Movement", "Mouvement")}</CardTitle>
          <Switch checked={c.movementAuthorised} onChange={(v) => set("movementAuthorised", v)} label={t("Active movement authorised", "Mouvement actif autorisé")} />
          <Switch checked={c.stretchingAuthorised} onChange={(v) => set("stretchingAuthorised", v)} label={t("Gentle stretching authorised", "Étirements doux autorisés")} />
          <Field label={t("Authorised by", "Autorisé par")} className="mt-2">
            <Input value={c.movementAuthorisedBy} onChange={(e) => set("movementAuthorisedBy", e.target.value)} />
          </Field>
        </Card>
        <Card>
          <CardTitle>{t("Fracture healing", "Consolidation de la fracture")}</CardTitle>
          <Segmented
            value={c.fractureHealingConfirmed === true ? "yes" : c.fractureHealingConfirmed === false ? "no" : "unknown"}
            onChange={(v) => set("fractureHealingConfirmed", v === "yes" ? true : v === "no" ? false : null)}
            options={[
              { value: "unknown", label: t("Unknown", "Inconnue") },
              { value: "no", label: t("Not yet healed", "Pas consolidée") },
              { value: "yes", label: t("Confirmed healed", "Consolidée") },
            ]}
          />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label={t("Confirmed by", "Confirmé par")}>
              <Input value={c.fractureHealingConfirmedBy} onChange={(e) => set("fractureHealingConfirmedBy", e.target.value)} placeholder={t("e.g. Dr X, orthopaedic surgeon", "ex. Dr X, chirurgien orthopédiste")} />
            </Field>
            <Field label={t("Date confirmed", "Date de confirmation")}>
              <Input type="date" value={c.fractureHealingDate} onChange={(e) => set("fractureHealingDate", e.target.value)} />
            </Field>
            <Field label={t("Latest X-ray date", "Date de la dernière radio")}>
              <Input type="date" value={c.latestXrayDate} onChange={(e) => set("latestXrayDate", e.target.value)} />
            </Field>
            <Field label={t("X-ray notes", "Notes sur la radio")}>
              <Input value={c.latestXrayNotes} onChange={(e) => set("latestXrayNotes", e.target.value)} />
            </Field>
          </div>
        </Card>
        <Card>
          <CardTitle>{t("Resistance training", "Renforcement")}</CardTitle>
          <Switch checked={c.resistanceApproved} onChange={(v) => set("resistanceApproved", v)} label={t("Surgeon has approved resistance training", "Le chirurgien a autorisé le renforcement")} description={t("Requires fracture healing to be confirmed as well.", "Nécessite aussi la confirmation de la consolidation.")} />
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <Field label={t("Approved by", "Autorisé par")}>
              <Input value={c.resistanceApprovedBy} onChange={(e) => set("resistanceApprovedBy", e.target.value)} />
            </Field>
            <Field label={t("Date approved", "Date de l'autorisation")}>
              <Input type="date" value={c.resistanceApprovedDate} onChange={(e) => set("resistanceApprovedDate", e.target.value)} />
            </Field>
          </div>
          <Field label={t("Maximum approved load (kg)", "Charge maximale autorisée (kg)")} hint={t("Leave empty if no load has been approved. Owned dumbbells above this stay blocked.", "Laissez vide si aucune charge n'a été autorisée. Les haltères au-dessus restent bloqués.")} className="mt-3">
            <NumberInput min={0} max={20} step={0.25} value={c.maxLoadKg} onChange={(v) => set("maxLoadKg", v)} placeholder="—" className="w-40" />
          </Field>
          <div className="mt-4 text-sm font-medium">{t("Permitted resistance exercises", "Exercices contre résistance autorisés")}</div>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {EXERCISES.filter((e) => e.category === "strength").map((e) => {
              const on = c.permittedResistanceExercises.includes(e.id);
              return (
                <label key={e.id} className={cn("flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border p-2.5 text-sm", on ? "border-accent bg-accent-soft" : "border-border")}>
                  <input type="checkbox" className="h-4 w-4" checked={on} onChange={() => set("permittedResistanceExercises", on ? c.permittedResistanceExercises.filter((x) => x !== e.id) : [...c.permittedResistanceExercises, e.id])} />
                  {tl(e.name)}
                </label>
              );
            })}
          </div>
        </Card>
        <Card>
          <Field label={t("Restrictions imposed by your surgeon or physiotherapist", "Restrictions imposées par votre chirurgien ou kinésithérapeute")} hint={t("Shown on the dashboard and on every exercise card.", "Affichées sur le tableau de bord et sur chaque fiche d'exercice.")}>
            <Textarea value={c.restrictions} onChange={(e) => set("restrictions", e.target.value)} placeholder={t("e.g. No lifting over 1 kg, no weight-bearing on the hand", "ex. Pas de port de plus de 1 kg, pas d'appui sur la main")} />
          </Field>
        </Card>
        {problems.length + warnings.length > 0 && (
          <Notice tone="warn">
            <ul className="list-disc pl-4">
              {[...problems, ...warnings].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </Notice>
        )}
        <Button size="lg" className="w-full" disabled={problems.length > 0} onClick={() => (escalating ? setConfirmOpen(true) : doSave())}>
          {t("Save clearance", "Enregistrer les autorisations")}
        </Button>
      </div>
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t("Confirm clinician clearance", "Confirmer l'autorisation du clinicien")}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              {t("Cancel", "Annuler")}
            </Button>
            <Button disabled={!ack} onClick={doSave}>
              {t("Record clearance", "Enregistrer")}
            </Button>
          </>
        }
      >
        <p className="text-sm">{t("You are recording a clearance that may unlock resistance exercises or heavier equipment.", "Vous enregistrez une autorisation qui peut déverrouiller des exercices de renforcement ou un équipement plus lourd.")}</p>
        <label className="mt-3 flex items-start gap-2 text-sm font-medium">
          <input type="checkbox" className="mt-0.5 h-4 w-4" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          {t("My surgeon/clinician explicitly confirmed this. I am not assuming it.", "Mon chirurgien/clinicien l'a explicitement confirmé. Je ne le suppose pas.")}
        </label>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------
const DOC_CATS: { v: DocCategory; en: string; fr: string }[] = [
  { v: "operation", en: "Operation report", fr: "Compte rendu opératoire" },
  { v: "xray", en: "X-ray report", fr: "Compte rendu de radiographie" },
  { v: "prescription", en: "Prescription", fr: "Ordonnance" },
  { v: "physio", en: "Physiotherapy instructions", fr: "Consignes de kinésithérapie" },
  { v: "surgeon", en: "Surgeon recommendations", fr: "Recommandations du chirurgien" },
  { v: "crps", en: "CRPS diagnosis document", fr: "Document de diagnostic SDRC" },
  { v: "clearance", en: "Medical clearance document", fr: "Document d'autorisation médicale" },
  { v: "other", en: "Other", fr: "Autre" },
];

function Documents() {
  const { t, lang } = usePrefs();
  const docs = useLiveQuery(() => getDB().documents.orderBy("date").reverse().toArray(), []);
  const [draft, setDraft] = useState<MedicalDocument | null>(null);
  const catLabel = (v: DocCategory) => {
    const c = DOC_CATS.find((x) => x.v === v)!;
    return lang === "fr" ? c.fr : c.en;
  };
  const open = (d: MedicalDocument) => {
    if (!d.blob) return;
    const url = URL.createObjectURL(d.blob);
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setDraft({ category: "other", title: "", date: todayISO(), notes: "", fileName: "", mime: "", blob: null, createdAt: new Date().toISOString() })}>
          <FileUp size={18} /> {t("Add document", "Ajouter un document")}
        </Button>
      </div>
      {docs && docs.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {docs.map((d) => (
            <Card key={d.id} className="p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Badge tone="accent">{catLabel(d.category)}</Badge>
                  <div className="mt-1.5 font-medium">{d.title || d.fileName || "—"}</div>
                  <div className="text-xs text-muted">
                    {formatDate(d.date, lang)} {d.fileName && `· ${d.fileName}`}
                  </div>
                  {d.notes && <p className="mt-1 text-sm text-muted">{d.notes}</p>}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {d.blob && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => open(d)}>
                      <ExternalLink size={14} /> {t("Open", "Ouvrir")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => downloadBlob(d.fileName || "document", d.blob!)}>
                      <Download size={14} /> {t("Download", "Télécharger")}
                    </Button>
                  </>
                )}
                <Button size="sm" variant="ghost" className="ml-auto text-danger" onClick={async () => { if (confirm(t("Delete this document permanently from this device?", "Supprimer définitivement ce document de cet appareil ?"))) await getDB().documents.delete(d.id!); }}>
                  <Trash2 size={14} />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Empty icon={<FileUp size={28} />} title={t("No documents yet", "Aucun document")}>
          {t("Add operation reports, X-ray reports, prescriptions, physiotherapy instructions or clearance letters. Files stay on this device.", "Ajoutez comptes rendus opératoires, radiographies, ordonnances, consignes de kiné ou courriers d'autorisation. Les fichiers restent sur cet appareil.")}
        </Empty>
      )}
      {draft && (
        <Modal
          open
          onClose={() => setDraft(null)}
          title={t("Add document", "Ajouter un document")}
          footer={
            <>
              <Button variant="outline" onClick={() => setDraft(null)}>
                {t("Cancel", "Annuler")}
              </Button>
              <Button disabled={!draft.title && !draft.blob} onClick={async () => { await getDB().documents.add(draft); setDraft(null); }}>
                {t("Save", "Enregistrer")}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Field label={t("Category", "Catégorie")}>
              <Select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as DocCategory })}>
                {DOC_CATS.map((c) => (
                  <option key={c.v} value={c.v}>
                    {lang === "fr" ? c.fr : c.en}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("Title", "Titre")}>
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label={t("Document date", "Date du document")}>
              <Input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </Field>
            <Field label={t("File (PDF, image…) — optional", "Fichier (PDF, image…) — facultatif")}>
              <input
                type="file"
                accept="application/pdf,image/*,.doc,.docx,.txt"
                className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-2 file:font-medium file:text-accent"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setDraft({ ...draft, blob: f, fileName: f.name, mime: f.type, title: draft.title || f.name.replace(/\.[^.]+$/, "") });
                }}
              />
            </Field>
            <Field label={t("Notes", "Notes")}>
              <Textarea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
function Questions() {
  const { t, lang } = usePrefs();
  const qs = useLiveQuery(() => getDB().questions.orderBy("order").toArray(), []);
  const [newQ, setNewQ] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const update = (q: Question, patch: Partial<Question>) => getDB().questions.update(q.id!, patch);
  const answered = qs?.filter((q) => q.answered).length ?? 0;
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center justify-between text-sm">
          <span>{t("Questions to ask at your next appointment", "Questions à poser au prochain rendez-vous")}</span>
          <Badge tone={answered === qs?.length ? "ok" : "neutral"}>
            {answered}/{qs?.length ?? 0} {t("answered", "répondues")}
          </Badge>
        </div>
      </Card>
      <ul className="space-y-2">
        {qs?.map((q) => (
          <li key={q.id} className="card p-0">
            <div className="flex items-start gap-3 p-4">
              <button type="button" aria-label={q.answered ? t("Mark as unanswered", "Marquer non répondue") : t("Mark as answered", "Marquer répondue")} onClick={() => update(q, { answered: !q.answered, answeredDate: !q.answered ? q.answeredDate || todayISO() : q.answeredDate })} className="mt-0.5">
                {q.answered ? <CheckCircle2 size={22} className="text-ok" /> : <Circle size={22} className="text-border" />}
              </button>
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpenId(openId === q.id ? null : q.id!)}>
                <div className={cn("font-medium", q.answered && "text-muted")}>{q.text}</div>
                {q.answer && openId !== q.id && <div className="mt-1 line-clamp-2 text-sm text-muted">→ {q.answer}</div>}
              </button>
            </div>
            {openId === q.id && (
              <div className="space-y-3 border-t border-border p-4">
                <Field label={t("Clinician's response", "Réponse du clinicien")}>
                  <Textarea value={q.answer} onChange={(e) => update(q, { answer: e.target.value })} />
                </Field>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label={t("Answered by", "Répondu par")}>
                    <Input value={q.answeredBy} onChange={(e) => update(q, { answeredBy: e.target.value })} />
                  </Field>
                  <Field label={t("Date", "Date")}>
                    <Input type="date" value={q.answeredDate} onChange={(e) => update(q, { answeredDate: e.target.value })} />
                  </Field>
                </div>
                {q.answeredDate && <div className="text-xs text-muted">{formatDate(q.answeredDate, lang)}</div>}
                <Button size="sm" variant="ghost" className="text-danger" onClick={async () => { if (confirm(t("Delete this question?", "Supprimer cette question ?"))) await getDB().questions.delete(q.id!); }}>
                  <Trash2 size={14} /> {t("Delete question", "Supprimer la question")}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Card>
        <div className="flex gap-2">
          <Input value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder={t("Add your own question…", "Ajoutez votre question…")} />
          <Button
            disabled={!newQ.trim()}
            onClick={async () => {
              await getDB().questions.add({ text: newQ.trim(), answered: false, answer: "", answeredBy: "", answeredDate: "", order: (qs?.length ?? 0) + 100 });
              setNewQ("");
            }}
          >
            <Plus size={18} />
          </Button>
        </div>
      </Card>
      <Disclaimer />
    </div>
  );
}

// ---------------------------------------------------------------------------
function Appointments() {
  const { t, lang } = usePrefs();
  const list = useLiveQuery(() => getDB().appointments.orderBy("date").toArray(), []);
  const [edit, setEdit] = useState<Appointment | null>(null);
  const today = todayISO();
  const upcoming = (list ?? []).filter((a) => a.date >= today);
  const past = (list ?? []).filter((a) => a.date < today).reverse();
  const row = (a: Appointment) => (
    <li key={a.id}>
      <button type="button" onClick={() => setEdit({ ...a })} className="card flex w-full items-center gap-4 p-4 text-left">
        <div className="tabular w-14 shrink-0 text-center">
          <div className="text-xs text-muted uppercase">{formatDate(a.date, lang, { month: "short" })}</div>
          <div className="text-2xl font-semibold">{formatDate(a.date, lang, { day: "numeric" })}</div>
        </div>
        <div className="min-w-0">
          <div className="font-medium">
            {a.kind || t("Appointment", "Rendez-vous")} {a.clinician && `— ${a.clinician}`}
          </div>
          <div className="text-sm text-muted">
            {a.time} {a.location && `· ${a.location}`}
          </div>
        </div>
      </button>
    </li>
  );
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEdit({ date: today, time: "09:00", clinician: "", kind: "", location: "", notes: "" })}>
          <CalendarPlus size={18} /> {t("Add appointment", "Ajouter un rendez-vous")}
        </Button>
      </div>
      <section>
        <h2 className="mb-2 font-semibold">{t("Upcoming", "À venir")}</h2>
        {upcoming.length ? <ul className="space-y-2">{upcoming.map(row)}</ul> : <Empty title={t("No upcoming appointments", "Aucun rendez-vous à venir")} />}
      </section>
      {past.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">{t("Past", "Passés")}</h2>
          <ul className="space-y-2 opacity-75">{past.map(row)}</ul>
        </section>
      )}
      <p className="text-xs text-muted">{t("Tip: bring your Recovery Report and your question list to each appointment.", "Astuce : apportez votre rapport et votre liste de questions à chaque rendez-vous.")}</p>
      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title={edit.id ? t("Edit appointment", "Modifier le rendez-vous") : t("New appointment", "Nouveau rendez-vous")}
          footer={
            <>
              {edit.id && (
                <Button variant="ghost" className="mr-auto text-danger" onClick={async () => { await getDB().appointments.delete(edit.id!); setEdit(null); }}>
                  <Trash2 size={15} />
                </Button>
              )}
              <Button variant="outline" onClick={() => setEdit(null)}>
                {t("Cancel", "Annuler")}
              </Button>
              <Button onClick={async () => { await getDB().appointments.put(edit); setEdit(null); }}>{t("Save", "Enregistrer")}</Button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("Date", "Date")}>
                <Input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} />
              </Field>
              <Field label={t("Time", "Heure")}>
                <Input type="time" value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })} />
              </Field>
            </div>
            <Field label={t("Type", "Type")}>
              <Input list="appt-kinds" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })} />
              <datalist id="appt-kinds">
                {[t("Orthopaedic surgeon", "Chirurgien orthopédiste"), t("Physiotherapy", "Kinésithérapie"), t("Occupational therapy / hand therapy", "Ergothérapie / rééducation de la main"), t("Pain management", "Consultation douleur"), t("X-ray", "Radiographie")].map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
            </Field>
            <Field label={t("Clinician", "Soignant")}>
              <Input value={edit.clinician} onChange={(e) => setEdit({ ...edit, clinician: e.target.value })} />
            </Field>
            <Field label={t("Location", "Lieu")}>
              <Input value={edit.location} onChange={(e) => setEdit({ ...edit, location: e.target.value })} />
            </Field>
            <Field label={t("Notes", "Notes")}>
              <Textarea value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
