"use client";
// The questions a new person answers before anything is unlocked, and the check shown to people
// whose profile was filled in by an older version.

import { useState } from "react";
import { UserRoundCheck } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import { startProfile, type SetupAnswers } from "@/lib/db";
import type { Side } from "@/lib/types";
import { Button, Card, CardTitle, Field, Input, Modal, Segmented } from "./ui";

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
      <Field label={t("Has a doctor or physiotherapist allowed you to do gentle movement and stretching with this hand?", "Un médecin ou un kiné vous a-t-il autorisé à bouger et étirer doucement cette main ?")}>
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

/** Shown once to people who started with an older version, where the profile was already filled in. */
export function ProfileCheck() {
  const { t, lang } = usePrefs();
  const [meta, setMeta, loaded] = useKV("meta");
  const [profile] = useKV("profile");
  const [asking, setAsking] = useState(false);
  const [d, setD] = useState<Draft>(EMPTY_DRAFT);
  if (!loaded || !meta.disclaimerAcceptedAt || meta.profileConfirmed) return null;
  const a = answers(d);
  return (
    <Card>
      <CardTitle icon={<UserRoundCheck size={18} />}>{t("Is this medical profile yours?", "Ce profil médical est-il le vôtre ?")}</CardTitle>
      <p className="text-sm">
        {t("Until now the app filled in one person's profile, and their permission to move, for everybody. Please check that it is yours.", "Jusqu'ici, l'application remplissait pour tout le monde le profil d'une seule personne, avec son autorisation de bouger. Vérifiez que c'est bien le vôtre.")}
      </p>
      <p className="mt-2 rounded-[var(--radius-sm)] bg-surface-2 p-3 text-sm">{[profile.primaryInjury, profile.diagnosis].filter(Boolean).join(" ") || t("Empty profile", "Profil vide")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => setMeta({ ...meta, profileConfirmed: true })}>{t("Yes, it's mine", "Oui, c'est le mien")}</Button>
        <Button variant="outline" onClick={() => setAsking(true)}>
          {t("No, start mine", "Non, créer le mien")}
        </Button>
      </div>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title={t("Start my own profile", "Créer mon profil")}
        footer={
          <>
            <Button variant="outline" onClick={() => setAsking(false)}>
              {t("Cancel", "Annuler")}
            </Button>
            <Button disabled={!a} onClick={() => a && startProfile(a, lang)}>
              {t("Replace the profile", "Remplacer le profil")}
            </Button>
          </>
        }
      >
        <p className="mb-4 text-sm text-muted">{t("The medical profile and all recorded clearances will be replaced. Your sessions, symptoms and measurements are kept.", "Le profil médical et toutes les autorisations enregistrées seront remplacés. Vos séances, symptômes et mesures sont conservés.")}</p>
        <SetupQuestions value={d} onChange={setD} />
      </Modal>
    </Card>
  );
}
