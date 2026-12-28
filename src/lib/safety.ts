// Medical-safety rules. These are deliberately conservative and are driven ONLY by
// what the user has explicitly recorded as clinician clearance. No rule in this file
// depends on the calendar or on elapsed time: nothing unlocks "after N weeks".

import type { Clearance, Equipment, ExerciseDef, L } from "./types";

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
  // Applies to strength work too: if movement is no longer allowed, neither is lifting.
  if (!c.movementAuthorised) {
    reasons.push(l("Movement has not been recorded as authorised by your clinician.", "Le mouvement n'est pas enregistré comme autorisé par votre clinicien."));
  }
  if (!ex.requiresResistance) return { locked: reasons.length > 0, reasons };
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
  if (!c.movementAuthorised || !resistanceCleared(c)) return "awaiting";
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

/** Scale a planned dose down for a flare day. Never scales up. */
export function reducedDose(reps: number, sets: number, holdSec: number): { reps: number; sets: number; holdSec: number } {
  return {
    reps: Math.max(1, Math.floor(reps / 2)),
    sets: 1,
    holdSec: Math.max(0, Math.min(holdSec, Math.ceil(holdSec / 2))),
  };
}
