// Medical-safety rules. These are deliberately conservative and are driven ONLY by
// what the user has explicitly recorded as clinician clearance. No rule in this file
// depends on the calendar or on elapsed time: nothing unlocks "after N weeks".

import type { Alert, Clearance, Equipment, ExerciseDef, L, Phase } from "./types";

const l = (en: string, fr: string): L => ({ en, fr });

export interface LockState {
  locked: boolean;
  reasons: L[];
}

/** Resistance work requires BOTH confirmed fracture healing AND explicit resistance approval. */
export function resistanceCleared(c: Clearance): boolean {
  return c.fractureHealingConfirmed === true && c.resistanceApproved === true;
}

export function fractureStatus(c: Clearance): "confirmed" | "unknown" | "not-healed" {
  if (c.fractureHealingConfirmed === true) return "confirmed";
  if (c.fractureHealingConfirmed === false) return "not-healed";
  return "unknown";
}

export function exerciseLock(ex: ExerciseDef, c: Clearance): LockState {
  const reasons: L[] = [];
  if (!ex.requiresResistance) {
    if (!c.movementAuthorised) {
      reasons.push(l("Movement has not been recorded as authorised by your clinician.", "Le mouvement n'est pas enregistré comme autorisé par votre clinicien."));
    }
    return { locked: reasons.length > 0, reasons };
  }
  if (c.fractureHealingConfirmed !== true) {
    reasons.push(l("Fracture healing has not been confirmed.", "La consolidation de la fracture n'a pas été confirmée."));
  }
  if (!c.resistanceApproved) {
    reasons.push(l("Resistance training has not been approved by your surgeon.", "Le renforcement n'a pas été autorisé par votre chirurgien."));
  }
  if (!c.permittedResistanceExercises.includes(ex.id)) {
    reasons.push(l("This exercise is not in your list of clinician-permitted resistance exercises.", "Cet exercice ne figure pas dans votre liste d'exercices contre résistance autorisés."));
  }
  return { locked: reasons.length > 0, reasons };
}

export type DumbbellStatus = "awaiting" | "permitted" | "above-limit" | "not-owned";

/**
 * A dumbbell is only "permitted" when resistance is cleared AND the clinician recorded a
 * maximum load that the dumbbell does not exceed. The 1 kg dumbbell is NOT assumed safe.
 */
export function dumbbellStatus(eq: Equipment, c: Clearance): DumbbellStatus {
  if (!eq.owned) return "not-owned";
  if (!resistanceCleared(c)) return "awaiting";
  if (c.maxLoadKg == null || eq.weightKg == null) return "awaiting";
  return eq.weightKg <= c.maxLoadKg ? "permitted" : "above-limit";
}

export interface StrengthCheck {
  ok: boolean;
  reasons: L[];
}

export function canLogStrength(ex: ExerciseDef, loadKg: number, c: Clearance): StrengthCheck {
  const lock = exerciseLock(ex, c);
  const reasons = [...lock.reasons];
  if (loadKg > 0) {
    if (c.maxLoadKg == null) {
      reasons.push(l("No maximum load has been approved by your clinician.", "Aucune charge maximale n'a été approuvée par votre clinicien."));
    } else if (loadKg > c.maxLoadKg) {
      reasons.push(
        l(
          `${loadKg} kg is above the ${c.maxLoadKg} kg approved by your clinician.`,
          `${loadKg} kg dépasse les ${c.maxLoadKg} kg approuvés par votre clinicien.`,
        ),
      );
    }
  }
  return { ok: reasons.length === 0, reasons };
}

/**
 * Conservative progression note between owned dumbbells. The app never suggests the next
 * weight automatically; it explains why the jump is large and that approval is needed.
 */
export function progressionNote(currentKg: number, ownedKg: number[]): L | null {
  const heavier = ownedKg.filter((w) => w > currentKg).sort((a, b) => a - b);
  if (heavier.length === 0) return null;
  const next = heavier[0];
  const pct = Math.round(((next - currentKg) / currentKg) * 100);
  return l(
    `Your next dumbbell (${next} kg) is ${pct}% heavier than ${currentKg} kg. Do not jump straight to it. Ask your clinician how to bridge the gap (for example smaller increments, resistance bands or more controlled repetitions) and record their approval before using it.`,
    `Votre haltère suivant (${next} kg) est ${pct} % plus lourd que ${currentKg} kg. N'y passez pas directement. Demandez à votre clinicien comment combler l'écart (par exemple des paliers plus petits, des élastiques ou des répétitions plus contrôlées) et enregistrez son accord avant de l'utiliser.`,
  );
}

export interface PhaseCheck {
  allowed: boolean;
  /** blocking reasons */
  reasons: L[];
  /** non-blocking cautions that require explicit confirmation */
  cautions: L[];
}

/**
 * Phases are changed manually by the user/clinician — never automatically.
 * Phases 3 and 4 include resistance/grip strength work and therefore require resistance clearance.
 * Moving to a higher phase while symptom alerts are active requires explicit confirmation.
 */
export function checkPhaseChange(target: Phase, current: Phase, c: Clearance, activeAlerts: Alert[]): PhaseCheck {
  const reasons: L[] = [];
  const cautions: L[] = [];
  if (target >= 3 && !resistanceCleared(c)) {
    reasons.push(
      l(
        "Phase 3 and 4 include resistance and grip-strength work. Record confirmed fracture healing and your surgeon's resistance approval first.",
        "Les phases 3 et 4 comprennent du renforcement et de la force de préhension. Enregistrez d'abord la consolidation confirmée et l'autorisation de renforcement de votre chirurgien.",
      ),
    );
  }
  if (target > current) {
    if (activeAlerts.some((a) => a.level !== "info")) {
      cautions.push(
        l(
          "You currently have symptom alerts (pain, swelling, stiffness or other changes). Progressing while symptoms are worsening is not recommended — discuss with your clinician first.",
          "Vous avez actuellement des alertes de symptômes (douleur, gonflement, raideur ou autres). Progresser pendant une aggravation n'est pas recommandé — parlez-en d'abord à votre clinicien.",
        ),
      );
    }
    cautions.push(
      l(
        "Progression should follow a functional assessment by your clinician, not the calendar.",
        "La progression doit suivre un bilan fonctionnel par votre clinicien, et non le calendrier.",
      ),
    );
  }
  return { allowed: reasons.length === 0, reasons, cautions };
}

export const PHASES: { phase: Phase; name: L; focus: L[]; requiresResistance: boolean }[] = [
  {
    phase: 1,
    name: l("Mobility", "Mobilité"),
    focus: [
      l("Finger movement", "Mouvement des doigts"),
      l("Tendon gliding", "Glissement des tendons"),
      l("Thumb mobility", "Mobilité du pouce"),
      l("Wrist mobility", "Mobilité du poignet"),
      l("Gentle active movement", "Mouvement actif doux"),
    ],
    requiresResistance: false,
  },
  {
    phase: 2,
    name: l("Functional movement", "Mouvement fonctionnel"),
    focus: [
      l("Picking up lightweight objects", "Saisir des objets légers"),
      l("Opening and closing the hand", "Ouvrir et fermer la main"),
      l("Handling everyday objects", "Manipuler des objets du quotidien"),
      l("Coordination", "Coordination"),
      l("Controlled gripping (no resistance)", "Préhension contrôlée (sans résistance)"),
    ],
    requiresResistance: false,
  },
  {
    phase: 3,
    name: l("Strength", "Renforcement"),
    focus: [
      l("Progressive wrist strengthening", "Renforcement progressif du poignet"),
      l("Grip strengthening", "Renforcement de la préhension"),
      l("Finger resistance", "Résistance des doigts"),
      l("Dumbbell exercises", "Exercices avec haltères"),
      l("Functional resistance exercises", "Exercices fonctionnels contre résistance"),
    ],
    requiresResistance: true,
  },
  {
    phase: 4,
    name: l("Functional independence & maintenance", "Autonomie fonctionnelle et entretien"),
    focus: [
      l("Everyday hand activities", "Activités quotidiennes de la main"),
      l("Dexterity", "Dextérité"),
      l("Coordination", "Coordination"),
      l("Grip strength", "Force de préhension"),
      l("Continued mobility maintenance", "Entretien continu de la mobilité"),
    ],
    requiresResistance: true,
  },
];

/** Scale a planned dose down for a flare day. Never scales up. */
export function reducedDose(reps: number, sets: number, holdSec: number): { reps: number; sets: number; holdSec: number } {
  return {
    reps: Math.max(1, Math.floor(reps / 2)),
    sets: 1,
    holdSec: Math.max(0, Math.min(holdSec, Math.ceil(holdSec / 2))),
  };
}
