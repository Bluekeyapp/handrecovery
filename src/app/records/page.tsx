"use client";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarPlus, Download, ExternalLink, FileUp, Trash2 } from "lucide-react";
import { getDB } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";
import { downloadBlob } from "@/lib/backup";
import type { Appointment, DocCategory, MedicalDocument } from "@/lib/types";
import { Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Select, Tabs, Textarea } from "@/components/ui";

export default function RecordsPage() {
  const [tab, setTab] = useState<"appointments" | "documents">("appointments");
  return (
    <div>
      <PageHeader title="Rendez-vous et" accent="documents" />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "appointments", label: "Rendez-vous" }, { value: "documents", label: "Documents" }]} />
      {tab === "appointments" ? <Appointments /> : <Documents />}
    </div>
  );
}

// ---------------------------------------------------------------------------
const DOC_CATS: { v: DocCategory; label: string }[] = [
  { v: "operation", label: "Compte rendu opératoire" },
  { v: "xray", label: "Compte rendu de radiographie" },
  { v: "prescription", label: "Ordonnance" },
  { v: "other", label: "Autre" },
];

function Documents() {
  const docs = useLiveQuery(() => getDB().documents.orderBy("date").reverse().toArray(), []);
  const [draft, setDraft] = useState<MedicalDocument | null>(null);
  const catLabel = (v: DocCategory) => {
    return DOC_CATS.find((x) => x.v === v)?.label ?? "Autre";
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
          <FileUp size={18} /> Ajouter un document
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
                    {formatDate(d.date)} {d.fileName && `· ${d.fileName}`}
                  </div>
                  {d.notes && <p className="mt-1 text-sm text-muted">{d.notes}</p>}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {d.blob && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => open(d)}>
                      <ExternalLink size={14} /> Ouvrir
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => downloadBlob(d.fileName || "document", d.blob!)}>
                      <Download size={14} /> Télécharger
                    </Button>
                  </>
                )}
                <Button size="sm" variant="ghost" className="ml-auto text-danger" onClick={async () => { if (confirm("Supprimer définitivement ce document de cet appareil ?")) await getDB().documents.delete(d.id!); }}>
                  <Trash2 size={14} />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Empty icon={<FileUp size={28} />} title="Aucun document">
          Radios, comptes rendus, ordonnances… Les fichiers restent sur cet appareil.
        </Empty>
      )}
      {draft && (
        <Modal
          open
          onClose={() => setDraft(null)}
          title="Ajouter un document"
          footer={
            <>
              <Button variant="outline" onClick={() => setDraft(null)}>
                Annuler
              </Button>
              <Button disabled={!draft.title && !draft.blob} onClick={async () => { await getDB().documents.add(draft); setDraft(null); }}>
                Enregistrer
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Field label="Catégorie">
              <Select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as DocCategory })}>
                {DOC_CATS.map((c) => (
                  <option key={c.v} value={c.v}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Titre">
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Date du document">
              <Input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </Field>
            <Field label="Fichier (PDF, image…) — facultatif">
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
            <Field label="Notes">
              <Textarea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
function Appointments() {
  const list = useLiveQuery(() => getDB().appointments.orderBy("date").toArray(), []);
  const [edit, setEdit] = useState<Appointment | null>(null);
  const today = todayISO();
  const upcoming = (list ?? []).filter((a) => a.date >= today);
  const past = (list ?? []).filter((a) => a.date < today).reverse();
  const row = (a: Appointment) => (
    <li key={a.id}>
      <button type="button" onClick={() => setEdit({ ...a })} className="card flex w-full items-center gap-4 p-4 text-left">
        <div className="tabular w-14 shrink-0 text-center">
          <div className="text-xs text-muted uppercase">{formatDate(a.date, { month: "short" })}</div>
          <div className="text-2xl font-semibold">{formatDate(a.date, { day: "numeric" })}</div>
        </div>
        <div className="min-w-0">
          <div className="font-medium">
            {a.kind || "Rendez-vous"} {a.clinician && `— ${a.clinician}`}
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
          <CalendarPlus size={18} /> Ajouter un rendez-vous
        </Button>
      </div>
      <section>
        <h2 className="mb-2 font-semibold">À venir</h2>
        {upcoming.length ? <ul className="space-y-2">{upcoming.map(row)}</ul> : <Empty title="Aucun rendez-vous à venir" />}
      </section>
      {past.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Passés</h2>
          <ul className="space-y-2 opacity-75">{past.map(row)}</ul>
        </section>
      )}
      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title={edit.id ? "Modifier le rendez-vous" : "Nouveau rendez-vous"}
          footer={
            <>
              {edit.id && (
                <Button variant="ghost" className="mr-auto text-danger" onClick={async () => { await getDB().appointments.delete(edit.id!); setEdit(null); }}>
                  <Trash2 size={15} />
                </Button>
              )}
              <Button variant="outline" onClick={() => setEdit(null)}>
                Annuler
              </Button>
              <Button onClick={async () => { await getDB().appointments.put(edit); setEdit(null); }}>Enregistrer</Button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <Input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} />
              </Field>
              <Field label="Heure">
                <Input type="time" value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })} />
              </Field>
            </div>
            <Field label="Type">
              <Input list="appt-kinds" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })} />
              <datalist id="appt-kinds">
                {["Chirurgien orthopédiste", "Kinésithérapie", "Ergothérapie / rééducation de la main", "Consultation douleur", "Radiographie"].map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
            </Field>
            <Field label="Soignant">
              <Input value={edit.clinician} onChange={(e) => setEdit({ ...edit, clinician: e.target.value })} />
            </Field>
            <Field label="Lieu">
              <Input value={edit.location} onChange={(e) => setEdit({ ...edit, location: e.target.value })} />
            </Field>
            <Field label="Notes">
              <Textarea value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
