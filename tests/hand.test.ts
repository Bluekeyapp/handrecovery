import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { FRAMES, between } from "@/lib/handPoses";
import { EXERCISES } from "@/lib/exercises";

describe("3D hand", () => {
  it("has a movement for every exercise", () => {
    for (const e of EXERCISES) expect(FRAMES[e.illustration]?.length, e.id).toBeGreaterThan(0);
  });
  it("starts and ends exactly on each position and never goes past it", () => {
    for (const frames of Object.values(FRAMES)) {
      frames.forEach((a, i) => {
        const b = frames[(i + 1) % frames.length];
        for (let s = 0; s <= 20; s++) {
          const { pose } = between(a, b, s / 20);
          const pairs: [number, number, number][] = pose.f.flatMap((q, k) => (["mcp", "pip", "dip"] as const).map((j): [number, number, number] => [q[j], a.pose.f[k][j], b.pose.f[k][j]]));
          for (const k of ["wrist", "dev", "roll"] as const) pairs.push([pose[k] ?? 0, a.pose[k] ?? 0, b.pose[k] ?? 0]);
          for (const [v, from, to] of pairs) {
            expect(v).toBeGreaterThanOrEqual(Math.min(from, to) - 1e-6);
            expect(v).toBeLessThanOrEqual(Math.max(from, to) + 1e-6);
            if (s === 0) expect(v).toBeCloseTo(from);
            if (s === 20) expect(v).toBeCloseTo(to);
          }
        }
      });
    }
  });
  it("ships the hand model with its licence", () => {
    expect(existsSync("public/models/hand-left.LICENSE.md")).toBe(true);
    const b = readFileSync("public/models/hand.bin");
    const head = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString());
    expect(head.joints).toHaveLength(26);
  });
});
