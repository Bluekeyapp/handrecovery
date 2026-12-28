// Exercise texts are written for the left hand. For a right-hand programme, left and right swap places.
import type { Side } from "./types";

const SWAP: Record<string, string> = { gauche: "droite", droite: "gauche" };
/** Texts about telling left from right name both sides on purpose. */
const BOTH = /\b(gauche|droite)\b\s*(\/|ou)\s*(une )?\b(gauche|droite)\b/i;

export function forHand(text: string, hand: Side): string {
  if (hand === "left" || BOTH.test(text)) return text;
  return text.replace(/\b(gauche|droite)\b/gi, (w) => {
    const s = SWAP[w.toLowerCase()];
    return w[0] === w[0].toUpperCase() ? s[0].toUpperCase() + s.slice(1) : s;
  });
}
