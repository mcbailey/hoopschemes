import { alongPath, beatOf, isMove, pathLength, type Timed } from "./engine";
import type { Play, Pt } from "./types";

/** Geometry shared by the on-screen court (Court.tsx) and the exported pictures (draw.ts), all in feet. */
export type CourtSpec = {
  view: { x: number; y: number; w: number; h: number };
  floor: number;
  /** Sidelines, baselines and the half-court line. */
  outline: string[];
  /** How much bigger players and arrows are drawn, so they stay readable on a full court. */
  k: number;
  /** The furthest down a player can stand, which leaves room to inbound from the far baseline. */
  maxY: number;
};
const HALF: CourtSpec = {
  view: { x: -3, y: -4.5, w: 56, h: 52 }, floor: 47.5, k: 1, maxY: 46,
  outline: ["M0 47.5V0H50V47.5", "M19 47A6 6 0 0 1 31 47M0 47H50"],
};
const FULL: CourtSpec = {
  view: { x: -3, y: -6.5, w: 56, h: 107 }, floor: 94, k: 1.35, maxY: 97,
  outline: ["M0 0H50V94H0Z", "M0 47H50M19 47A6 6 0 0 1 31 47A6 6 0 0 1 19 47"],
};
export const courtOf = (play: Pick<Play, "court">): CourtSpec => (play.court === "full" ? FULL : HALF);

/** One end's markings. The far end of a full court is the same thing flipped: y becomes 94 - y. */
export const END_LINES = [
  "M19 0V19H31V0",
  "M19 19A6 6 0 0 0 31 19",
  "M5.25 0V5.25A19.75 19.75 0 0 0 44.75 5.25V0",
  "M18.3 7H19M18.3 10H19M18.3 13H19M31 7H31.7M31 10H31.7M31 13H31.7",
];
export const LANE_ARC = "M19 19A6 6 0 0 1 31 19";
export const LANE_DASH = [1.2, 1.2];
export const ballDash = (k: number) => [1.2 * k, 1.1 * k];

export const heldBall = (p: Pt, k: number): Pt => ({ x: p.x + 1.9 * k, y: p.y + 1.5 * k });

export const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n] ?? "th"}`;

/** Beats to label in a step, or nothing when everything runs together. */
export const orderIn = (acts: Timed[]): ((t: Timed) => number | undefined) =>
  acts.some((t) => beatOf(t.action) > 1) ? (t) => beatOf(t.action) : () => undefined;

/** An action in standard notation: solid cut, wavy dribble, dashed pass, T-ended screen. */
export function actionShape({ action, path }: Timed, k: number): { line: Pt[]; dashed: boolean; marks: Pt[][] } {
  const len = pathLength(path);
  const from = Math.min(2.1 * k, len * 0.3);
  const to = len - (isMove(action) ? 0 : Math.min(action.type === "shot" ? 1.2 : 2.3 * k, len * 0.3));
  const n = Math.max(12, Math.round(((to - from) * 8) / k));
  const straight = Array.from({ length: n + 1 }, (_, i) => alongPath(path, from + ((to - from) * i) / n));
  const tip = straight[n];
  const back = straight[Math.max(0, n - 8)];
  const angle = Math.atan2(tip.y - back.y, tip.x - back.x);
  const normal = { x: -Math.sin(angle), y: Math.cos(angle) };
  const across = (c: Pt, half: number): Pt[] => [
    { x: c.x + normal.x * half, y: c.y + normal.y * half },
    { x: c.x - normal.x * half, y: c.y - normal.y * half },
  ];

  let line = straight;
  if (action.type === "dribble") {
    const waves = Math.max(2, Math.round((to - from) / (1.9 * k)));
    line = straight.map((p, i) => {
      const q = straight[Math.min(n, i + 1)];
      const o = straight[Math.max(0, i - 1)];
      const a = Math.atan2(q.y - o.y, q.x - o.x);
      const f = i / n;
      const s = Math.sin(f * waves * Math.PI * 2) * 0.6 * k * Math.min(1, f * 8, Math.max(0, (0.93 - f) * 8));
      return { x: p.x - Math.sin(a) * s, y: p.y + Math.cos(a) * s };
    });
  }

  const marks: Pt[][] = [];
  if (action.type === "screen") {
    marks.push(across(tip, 1.9 * k));
  } else {
    const barb = (spread: number): Pt => ({ x: tip.x - Math.cos(angle + spread) * 1.9 * k, y: tip.y - Math.sin(angle + spread) * 1.9 * k });
    marks.push([barb(0.45), tip, barb(-0.45)]);
  }
  if (action.type === "handoff") {
    const m = alongPath(path, len / 2);
    for (const o of [-0.4 * k, 0.4 * k]) marks.push(across({ x: m.x + Math.cos(angle) * o, y: m.y + Math.sin(angle) * o }, 1.3 * k));
  }
  return { line, dashed: action.type === "pass" || action.type === "shot", marks };
}

/** Where the "1st"/"2nd" tag sits: beside the arrow, on whichever side is higher up the court. */
export function tagSpot({ path }: Timed, k: number): Pt {
  const len = pathLength(path);
  const p = alongPath(path, len * 0.36);
  const q = alongPath(path, len * 0.36 + 0.5);
  const a = Math.atan2(q.y - p.y, q.x - p.x);
  const side = Math.cos(a) > 0 ? -1 : 1;
  return { x: p.x - Math.sin(a) * 2.3 * k * side, y: p.y + Math.cos(a) * 2.3 * k * side };
}
