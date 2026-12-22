"use client";
import { ShieldAlert, Info } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { Notice } from "./ui";

export type DisclaimerKind = "general" | "exercises" | "crps" | "strength" | "symptoms" | "measurements" | "reports";

const TEXT: Record<DisclaimerKind, { en: string; fr: string }> = {
  general: {
    en: "HandRecovery is a tracking and support tool. It does not diagnose, treat or replace your surgeon, doctor, physiotherapist or occupational therapist. Always follow your clinicians' instructions.",
    fr: "HandRecovery est un outil de suivi et d'accompagnement. Il ne pose pas de diagnostic, ne traite pas et ne remplace pas votre chirurgien, médecin, kinésithérapeute ou ergothérapeute. Suivez toujours les consignes de vos soignants.",
  },
  exercises: {
    en: "Repetitions shown are reference starting values, not prescriptions. A clinician-approved plan always takes priority. Move within a comfortable range and do not exercise through significant pain.",
    fr: "Les répétitions affichées sont des valeurs de départ indicatives, pas des prescriptions. Un plan validé par un clinicien est toujours prioritaire. Bougez dans une amplitude confortable et ne vous exercez pas malgré une douleur importante.",
  },
  crps: {
    en: "CRPS rehabilitation should be gradual and individualised. These techniques are options to discuss with a CRPS-experienced therapist — they are not automatically prescribed and do not guarantee recovery.",
    fr: "La rééducation du SDRC doit être progressive et individualisée. Ces techniques sont des options à discuter avec un thérapeute expérimenté dans le SDRC — elles ne sont pas prescrites automatiquement et ne garantissent pas la guérison.",
  },
  strength: {
    en: "Movement clearance is not resistance clearance. Each strength exercise stays locked until your surgeon has confirmed fracture healing AND approved resistance, and you have recorded both. Do not hold dumbbells with the injured hand before that.",
    fr: "L'autorisation de bouger n'est pas une autorisation de renforcement. Chaque exercice de renforcement reste verrouillé tant que votre chirurgien n'a pas confirmé la consolidation ET autorisé le renforcement, et que vous n'avez pas enregistré les deux. Ne tenez pas d'haltères avec la main blessée avant cela.",
  },
  symptoms: {
    en: "Alerts describe changes in what you recorded — they are not a diagnosis. Sudden severe pain, rapid swelling, new numbness or weakness, significant colour or temperature changes, signs of infection, or a thumb or finger that suddenly stops bending or straightening should prompt medical assessment.",
    fr: "Les alertes décrivent des changements dans vos saisies — ce n'est pas un diagnostic. Une douleur intense soudaine, un gonflement rapide, un nouvel engourdissement ou une faiblesse, un changement important de couleur ou de température, des signes d'infection, ou un pouce ou un doigt qui ne se plie ou ne se tend soudainement plus doivent amener à consulter.",
  },
  measurements: {
    en: "Self-measurements are estimates. Measurements from ordinary smartphone photos are not medically accurate. Clinician goniometer readings are the reference.",
    fr: "Les auto-mesures sont des estimations. Les mesures prises sur des photos de smartphone ne sont pas médicalement précises. Les mesures au goniomètre par un clinicien font référence.",
  },
  reports: {
    en: "Reports summarise what you recorded. They contain no diagnosis and should be interpreted by your clinicians.",
    fr: "Les rapports résument vos saisies. Ils ne contiennent aucun diagnostic et doivent être interprétés par vos soignants.",
  },
};

export function Disclaimer({ kind = "general", className }: { kind?: DisclaimerKind; className?: string }) {
  const { lang } = usePrefs();
  const strong = kind === "strength";
  return (
    <Notice tone={strong ? "warn" : "neutral"} icon={strong ? <ShieldAlert size={18} className="text-warn" /> : <Info size={18} className="text-muted" />} className={className}>
      <span className="text-[13px]">{TEXT[kind][lang]}</span>
    </Notice>
  );
}
