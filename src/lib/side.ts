// Exercise texts are written for the left hand. For a right-hand programme, left and right swap places.
import type { Side } from "./types";

const SWAP: Record<string, string> = { left: "right", right: "left", gauche: "droite", droite: "gauche" };
/** Texts about telling left from right name both sides on purpose. */
const BOTH = /\b(left|right|gauche|droite)\b\s*(\/|or|ou)\s*(a |une )?\b(left|right|gauche|droite)\b/i;

export function forHand(text: string, hand: Side): string {
  if (hand === "left" || BOTH.test(text)) return text;
  return text.replace(/\b(left|right|gauche|droite)\b/gi, (w) => {
    const s = SWAP[w.toLowerCase()];
    return w[0] === w[0].toUpperCase() ? s[0].toUpperCase() + s.slice(1) : s;
  });
}
