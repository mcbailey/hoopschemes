import { alongPath, beatOf, isMove, pathLength, type Timed } from "./engine";
import type { Pt } from "./types";

/** Geometry shared by the on-screen court (Court.tsx) and the exported pictures (draw.ts), all in feet. */
export const VIEW = { x: -3, y: -4.5, w: 56, h: 52 };

export const COURT_LINES = [
  "M0 47.5V0H50V47.5",
  "M19 0H31V19H19Z",
  "M19 19A6 6 0 0 0 31 19",
  "M5.25 0V5.25A19.75 19.75 0 0 0 44.75 5.25V0",
  "M19 47A6 6 0 0 1 31 47M0 47H50",
  "M18.3 7H19M18.3 10H19M18.3 13H19M31 7H31.7M31 10H31.7M31 13H31.7",
];
export const LANE_ARC = "M19 19A6 6 0 0 1 31 19";
export const DASH = { lane: [1.2, 1.2], ball: [1.2, 1.1] };

export const heldBall = (p: Pt): Pt => ({ x: p.x + 1.9, y: p.y + 1.5 });

export const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n] ?? "th"}`;

/** Beats to label in a step, or nothing when everything runs together. */
export const orderIn = (acts: Timed[]): ((t: Timed) => number | undefined) =>
  acts.some((t) => beatOf(t.action) > 1) ? (t) => beatOf(t.action) : () => undefined;

/** An action in standard notation: solid cut, wavy dribble, dashed pass, T-ended screen. */
export function actionShape({ action, path }: Timed): { line: Pt[]; dashed: boolean; marks: Pt[][] } {
  const len = pathLength(path);
  const from = Math.min(2.1, len * 0.3);
  const to = len - (isMove(action) ? 0 : Math.min(action.type === "shot" ? 1.2 : 2.3, len * 0.3));
  const n = Math.max(12, Math.round((to - from) * 8));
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
    const waves = Math.max(2, Math.round((to - from) / 1.9));
    line = straight.map((p, i) => {
      const q = straight[Math.min(n, i + 1)];
      const o = straight[Math.max(0, i - 1)];
      const a = Math.atan2(q.y - o.y, q.x - o.x);
      const f = i / n;
      const s = Math.sin(f * waves * Math.PI * 2) * 0.6 * Math.min(1, f * 8, Math.max(0, (0.93 - f) * 8));
      return { x: p.x - Math.sin(a) * s, y: p.y + Math.cos(a) * s };
    });
  }

  const marks: Pt[][] = [];
  if (action.type === "screen") {
    marks.push(across(tip, 1.9));
  } else {
    const barb = (spread: number): Pt => ({ x: tip.x - Math.cos(angle + spread) * 1.9, y: tip.y - Math.sin(angle + spread) * 1.9 });
    marks.push([barb(0.45), tip, barb(-0.45)]);
  }
  if (action.type === "handoff") {
    const m = alongPath(path, len / 2);
    for (const o of [-0.4, 0.4]) marks.push(across({ x: m.x + Math.cos(angle) * o, y: m.y + Math.sin(angle) * o }, 1.3));
  }
  return { line, dashed: action.type === "pass" || action.type === "shot", marks };
}

/** Where the "1st"/"2nd" tag sits: beside the arrow, on whichever side is higher up the court. */
export function tagSpot({ path }: Timed): Pt {
  const len = pathLength(path);
  const p = alongPath(path, len * 0.36);
  const q = alongPath(path, len * 0.36 + 0.5);
  const a = Math.atan2(q.y - p.y, q.x - p.x);
  const side = Math.cos(a) > 0 ? -1 : 1;
  return { x: p.x - Math.sin(a) * 2.3 * side, y: p.y + Math.cos(a) * 2.3 * side };
}
