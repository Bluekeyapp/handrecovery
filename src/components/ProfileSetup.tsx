"use client";
// The questions answered before anything is unlocked.

import { usePrefs } from "@/lib/prefs";
import type { SetupAnswers } from "@/lib/db";
import type { Side } from "@/lib/types";
import { Field, Input, Segmented } from "./ui";

export interface Draft {
  hand: Side | null;
  allowed: "yes" | "no" | null;
  by: string;
}
export const EMPTY_DRAFT: Draft = { hand: null, allowed: null, by: "" };
export function answers(d: Draft): SetupAnswers | null {
  return d.hand && d.allowed ? { hand: d.hand, movementAuthorised: d.allowed === "yes", movementAuthorisedBy: d.by } : null;
}

export function SetupQuestions({ value: d, onChange }: { value: Draft; onChange: (d: Draft) => void }) {
  const { t } = usePrefs();
  return (
    <div className="space-y-4">
      <Field label={t("Which hand are you rehabilitating?", "Quelle main rééduquez-vous ?")}>
        <Segmented
          value={d.hand}
          onChange={(hand) => onChange({ ...d, hand })}
          ariaLabel={t("Hand", "Main")}
          options={[
            { value: "left", label: t("Left hand", "Main gauche") },
            { value: "right", label: t("Right hand", "Main droite") },
          ]}
        />
      </Field>
      <Field label={t("Has a doctor or physiotherapist allowed you to do gentle movement with this hand?", "Un médecin ou un kiné vous a-t-il autorisé à bouger doucement cette main ?")}>
        <Segmented
          value={d.allowed}
          onChange={(allowed) => onChange({ ...d, allowed })}
          ariaLabel={t("Movement allowed", "Mouvement autorisé")}
          options={[
            { value: "yes", label: t("Yes", "Oui") },
            { value: "no", label: t("No, or I'm not sure", "Non, ou je ne sais pas") },
          ]}
        />
      </Field>
      {d.allowed === "yes" && (
        <Field label={t("Who allowed it? (optional)", "Qui l'a autorisé ? (facultatif)")}>
          <Input value={d.by} onChange={(e) => onChange({ ...d, by: e.target.value })} placeholder={t("e.g. my surgeon", "ex. mon chirurgien")} />
        </Field>
      )}
      {d.allowed === "no" && (
        <p className="rounded-[var(--radius-sm)] bg-warn-soft p-3 text-sm">
          {t(
            "Exercises stay locked until you have asked them. You can still look around and record your symptoms, then note their answer in Medical records → Clearance.",
            "Les exercices restent verrouillés tant que vous ne leur avez pas demandé. Vous pouvez déjà parcourir l'application et noter vos symptômes, puis enregistrer leur réponse dans Dossier médical → Autorisations.",
          )}
        </p>
      )}
    </div>
  );
}
