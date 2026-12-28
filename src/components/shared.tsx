"use client";
// Shared feature components: alerts, clearance status.

import Link from "next/link";
import { AlertTriangle, CheckCircle2, CircleHelp, OctagonAlert, XCircle } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { markHandled } from "@/lib/db";
import type { Alert, Clearance } from "@/lib/types";
import { fractureStatus } from "@/lib/safety";
import { todayISO, formatDate } from "@/lib/dates";
import { Button, cn, Notice } from "./ui";

export function AlertsPanel({ alerts, compact }: { alerts: Alert[]; compact?: boolean }) {
  const { t, tl, lang } = usePrefs();
  if (!alerts.length) return null;
  // A sign from an earlier day says so, since it stays visible for several days.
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
          {urgent.map((a) =>
            a.id === "tendon" || a.id === "infection" ? (
              <div key={a.id} className="mt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-auto min-h-10 py-2 text-left"
                  onClick={() => {
                    const ok = confirm(a.id === "tendon" ? t("Have you spoken to your surgeon about this tendon sign? The warning will be removed.", "Avez-vous parlé de ce signe d'un tendon à votre chirurgien ? L'alerte sera retirée.") : t("Have you spoken to a doctor about this sign of infection? The warning will be removed.", "Avez-vous parlé de ce signe d'infection à un médecin ? L'alerte sera retirée."));
                    if (ok) markHandled(a.id as "tendon" | "infection", todayISO());
                  }}
                >
                  <CheckCircle2 size={16} className="shrink-0" /> {a.id === "tendon" ? t("I've spoken to my surgeon (tendon)", "J'en ai parlé à mon chirurgien (tendon)") : t("I've spoken to a doctor (infection)", "J'en ai parlé à un médecin (infection)")}
                </Button>
              </div>
            ) : null,
          )}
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
      label: t("Gentle movement", "Mouvement doux"),
      ok: c.movementAuthorised,
      value: c.movementAuthorised ? t("Authorised", "Autorisé") + (c.movementAuthorisedBy ? ` — ${c.movementAuthorisedBy}` : "") : t("Not recorded", "Non enregistré"),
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
