"use client";
// Shared feature components: alerts, recovery phase, clearance status.

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, Lock, OctagonAlert, ShieldCheck, ShieldQuestion, XCircle } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import type { Alert, Clearance, Phase } from "@/lib/types";
import { checkPhaseChange, fractureStatus, PHASES, resistanceCleared } from "@/lib/safety";
import { todayISO, formatDate } from "@/lib/dates";
import { Badge, Button, Card, CardTitle, cn, Field, Modal, Notice, Segmented, Textarea } from "./ui";

export function AlertsPanel({ alerts, compact }: { alerts: Alert[]; compact?: boolean }) {
  const { t, tl, lang } = usePrefs();
  if (!alerts.length) return null;
  // A sign from an earlier day says so, since it stays visible for 3 days.
  const title = (a: Alert) => (a.date === todayISO() ? tl(a.title) : `${tl(a.title)} (${formatDate(a.date, lang, { day: "numeric", month: "short" })})`);
  const urgent = alerts.filter((a) => a.level === "urgent");
  const caution = alerts.filter((a) => a.level === "caution");
  return (
    <div className="space-y-2">
      {urgent.length > 0 && (
        <Notice tone="danger" icon={<OctagonAlert size={20} className="text-danger" />} title={urgent.map(title).join(" · ")}>
          {[...new Map(urgent.map((a) => [a.body.en, a.body])).values()].map((b) => (
            <p key={b.en} className="mt-1 first:mt-0">
              {tl(b)}
            </p>
          ))}
        </Notice>
      )}
      {caution.length > 0 && (
        <Notice
          tone="warn"
          icon={<AlertTriangle size={20} className="text-warn" />}
          title={caution.map(title).join(" · ")}
          action={
            !compact && !urgent.length && (
              <Link href="/session/" className="text-sm font-semibold text-warn underline underline-offset-2">
                {t("Start a reduced session", "Faire une séance allégée")}
              </Link>
            )
          }
        >
          {tl(caution[0].body)}
        </Notice>
      )}
    </div>
  );
}

export function ClearanceStatus({ c, className }: { c: Clearance; className?: string }) {
  const { t } = usePrefs();
  const fs = fractureStatus(c);
  const rows = [
    {
      label: t("Movement & stretching", "Mouvement et étirements"),
      ok: c.movementAuthorised,
      value: c.movementAuthorised ? t("Authorised", "Autorisés") + (c.movementAuthorisedBy ? ` — ${c.movementAuthorisedBy}` : "") : t("Not recorded", "Non enregistré"),
    },
    {
      label: t("Fracture healing", "Consolidation de la fracture"),
      ok: fs === "confirmed" ? true : fs === "unknown" ? null : false,
      value: fs === "confirmed" ? t("Confirmed", "Confirmée") : fs === "unknown" ? t("Unknown — needs confirmation", "Inconnue — à confirmer") : t("Not yet healed", "Pas encore consolidée"),
    },
    {
      label: t("Resistance training", "Renforcement"),
      ok: c.resistanceApproved ? true : null,
      value: c.resistanceApproved ? t("Approved", "Autorisé") + (c.resistanceApprovedBy ? ` — ${c.resistanceApprovedBy}` : "") : t("Not approved", "Non autorisé"),
    },
  ];
  return (
    <ul className={cn("space-y-2", className)}>
      {rows.map((r) => (
        <li key={r.label} className="flex items-start gap-2.5 text-sm">
          {r.ok === true ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-ok" /> : r.ok === false ? <XCircle size={18} className="mt-0.5 shrink-0 text-danger" /> : <CircleHelp size={18} className="mt-0.5 shrink-0 text-warn" />}
          <div className="min-w-0">
            <div className="text-muted">{r.label}</div>
            <div className="font-medium">{r.value}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RestrictionsCard() {
  const { t } = usePrefs();
  const [c] = useKV("clearance");
  return (
    <Card>
      <CardTitle icon={resistanceCleared(c) ? <ShieldCheck size={18} /> : <ShieldQuestion size={18} />} action={<Link href="/records/?tab=clearance" className="text-sm font-medium text-accent">{t("Update", "Mettre à jour")}</Link>}>
        {t("Clearance & restrictions", "Autorisations et restrictions")}
      </CardTitle>
      <ClearanceStatus c={c} />
      <div className="mt-3 rounded-[var(--radius-sm)] bg-surface-2 p-3 text-sm">
        <div className="text-xs font-medium text-muted">{t("Current restrictions from your clinicians", "Restrictions actuelles de vos soignants")}</div>
        <div className="mt-0.5 whitespace-pre-wrap">{c.restrictions || t("None recorded. Add any restriction given by your surgeon or therapist.", "Aucune enregistrée. Ajoutez toute restriction donnée par votre chirurgien ou thérapeute.")}</div>
      </div>
    </Card>
  );
}

export function PhaseCard({ alerts }: { alerts: Alert[] }) {
  const { t, tl, lang } = usePrefs();
  const [phase, setPhase] = useKV("phase");
  const [c] = useKV("clearance");
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<Phase>(phase.current);
  const [by, setBy] = useState<"user" | "clinician">("clinician");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const def = PHASES.find((p) => p.phase === phase.current)!;
  const check = checkPhaseChange(target, phase.current, c, alerts);
  const last = phase.history[phase.history.length - 1];

  const save = async () => {
    await setPhase({ current: target, history: [...phase.history, { phase: target, date: todayISO(), changedBy: by, reason }] });
    setOpen(false);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">{t("Phase", "Phase")} {phase.current} / 4</Badge>
        <span className="font-semibold">{tl(def.name)}</span>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { setTarget(phase.current); setReason(""); setConfirm(false); setOpen(true); }}>
          {t("Change phase", "Changer de phase")}
        </Button>
      </div>
      <ol className="mt-3 grid grid-cols-4 gap-1.5" aria-label={t("Recovery phases", "Phases de récupération")}>
        {PHASES.map((p) => (
          <li key={p.phase} className={cn("h-1.5 rounded-full", p.phase <= phase.current ? "bg-accent-fill" : "bg-surface-2")} title={tl(p.name)} />
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {def.focus.map((f) => (
          <span key={f.en} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs text-muted">
            {tl(f)}
          </span>
        ))}
      </div>
      {last?.date && (
        <div className="mt-2 text-xs text-muted">
          {t("Set on", "Définie le")} {formatDate(last.date, lang)} · {last.changedBy === "clinician" ? t("by clinician", "par le clinicien") : t("by you", "par vous")}
          {last.reason ? ` — ${last.reason === "Initial setup — gentle unweighted mobility" ? t("Initial setup — gentle unweighted mobility", "Configuration initiale — mobilité douce sans charge") : last.reason}` : ""}
        </div>
      )}

      {def.requiresResistance && !resistanceCleared(c) && (
        <Notice tone="danger" className="mt-3" title={t("Phase and clearance no longer match", "Phase et autorisations ne correspondent plus")}>
          {t("This phase includes strength work, but resistance is not currently cleared. Strength exercises are locked. Go back to phase 1 or 2 until your surgeon clears it.", "Cette phase comprend du renforcement, mais il n'est pas autorisé actuellement. Les exercices de renforcement sont verrouillés. Revenez en phase 1 ou 2 jusqu'à l'accord de votre chirurgien.")}
        </Notice>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("Change recovery phase", "Changer de phase de récupération")}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("Cancel", "Annuler")}
            </Button>
            <Button disabled={!check.allowed || target === phase.current || (check.cautions.length > 0 && !confirm) || !reason.trim()} onClick={save}>
              {t("Save phase", "Enregistrer la phase")}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-muted">{t("Phases never change automatically. Progression depends on medical clearance and a functional assessment — not on the calendar.", "Les phases ne changent jamais automatiquement. La progression dépend des autorisations médicales et d'un bilan fonctionnel — pas du calendrier.")}</p>
        <div className="space-y-2">
          {PHASES.map((p) => {
            const blocked = p.requiresResistance && !resistanceCleared(c);
            return (
              <button key={p.phase} type="button" disabled={blocked} onClick={() => setTarget(p.phase)} className={cn("flex w-full items-start gap-3 rounded-[var(--radius)] border p-3 text-left", target === p.phase ? "border-accent bg-accent-soft" : "border-border", blocked && "cursor-not-allowed opacity-55")}>
                <span className="tabular mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold">{p.phase}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-medium">
                    {tl(p.name)} {blocked && <Lock size={14} className="text-warn" />}
                  </span>
                  <span className="block text-xs text-muted">{p.focus.map((f) => tl(f)).join(" · ")}</span>
                  {blocked && <span className="mt-1 block text-xs text-warn">{t("Requires recorded fracture healing + resistance clearance", "Nécessite consolidation + autorisation de renforcement enregistrées")}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {check.reasons.map((r) => (
          <Notice key={r.en} tone="danger" className="mt-3">
            {tl(r)}
          </Notice>
        ))}
        {target !== phase.current && check.cautions.length > 0 && (
          <Notice tone="warn" className="mt-3">
            <ul className="list-disc space-y-1 pl-4">
              {check.cautions.map((r) => (
                <li key={r.en}>{tl(r)}</li>
              ))}
            </ul>
            {check.cautions.length > 0 && (
              <label className="mt-2 flex items-start gap-2 font-medium">
                <input type="checkbox" className="mt-0.5 h-4 w-4" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
                {t("My clinician has assessed me and agrees with this change.", "Mon clinicien m'a évalué(e) et approuve ce changement.")}
              </label>
            )}
          </Notice>
        )}
        <div className="mt-4 space-y-3">
          <Field label={t("Decided by", "Décidé par")}>
            <Segmented size="sm" value={by} onChange={setBy} options={[{ value: "clinician", label: t("Clinician", "Clinicien") }, { value: "user", label: t("Me", "Moi") }]} />
          </Field>
          <Field label={t("Reason / assessment notes (required)", "Raison / notes du bilan (obligatoire)")}>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("e.g. Physio review on 12 Jan: good tolerance, move to functional tasks", "ex. Bilan kiné du 12 janv. : bonne tolérance, passage aux tâches fonctionnelles")} />
          </Field>
        </div>
      </Modal>
    </>
  );
}
