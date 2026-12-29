import type { Action, Play, Pt } from "./types";

export const HOOP: Pt = { x: 25, y: 5.25 };
const FAR_HOOP: Pt = { x: 25, y: 88.75 };
/** Where a loose ball sits after a shot: just under the basket. */
const under = (hoop: Pt): Pt => ({ x: hoop.x, y: hoop.y + (hoop === FAR_HOOP ? -1.5 : 1.5) });
export const isMove = (a: Action) => a.type === "cut" || a.type === "dribble" || a.type === "screen";
export const beatOf = (a: Action) => a.beat ?? 1;
export const isDefender = (id: string) => id.startsWith("x");

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Pt, b: Pt, f: number): Pt => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
const ease = (f: number) => (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2);

/** Evenly spaced points from a to b, bending through mid if there is one. */
export function samplePath(a: Pt, b: Pt, mid?: Pt): Pt[] {
  const n = 40;
  if (!mid) return Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
  const c = { x: 2 * mid.x - (a.x + b.x) / 2, y: 2 * mid.y - (a.y + b.y) / 2 };
  const raw = Array.from({ length: n * 2 + 1 }, (_, i) => {
    const t = i / (n * 2);
    return lerp(lerp(a, c, t), lerp(c, b, t), t);
  });
  const total = pathLength(raw);
  return Array.from({ length: n + 1 }, (_, i) => alongPath(raw, (total * i) / n));
}

export function pathLength(pts: Pt[]): number {
  let sum = 0;
  for (let i = 1; i < pts.length; i++) sum += dist(pts[i - 1], pts[i]);
  return sum;
}

export function alongPath(pts: Pt[], d: number): Pt {
  for (let i = 1; i < pts.length; i++) {
    const seg = dist(pts[i - 1], pts[i]);
    if (d <= seg) return lerp(pts[i - 1], pts[i], seg ? d / seg : 0);
    d -= seg;
  }
  return pts[pts.length - 1];
}

export type Timed = { action: Action; path: Pt[]; t0: number; t1: number };
export type Step = {
  startPos: Record<string, Pt>;
  startBall: string | null;
  /** Where the ball lies whenever nobody has it. */
  startLoose: Pt;
  endLoose: Pt;
  acts: Timed[];
  endPos: Record<string, Pt>;
  endBall: string | null;
  dur: number;
};

/**
 * Works out where everyone is and when each action runs. Actions with the same beat run together unless one
 * depends on another: a player finishes one action before the next, and a pass arrives as the receiver finishes moving.
 */
export function compile(play: Play): Step[] {
  let pos = { ...play.start };
  let ball: string | null = play.ball;
  let loose = under(HOOP);
  // Full-court players are up to speed, and passes are thrown harder.
  const full = play.court === "full";
  const run = full ? 15 : 11;
  const throwing = full ? 36 : 26;
  return play.phases.map((phase) => {
    const startPos = pos;
    const startBall = ball;
    const startLoose = loose;
    const p = { ...pos };
    const free: Record<string, number> = {};
    let ballReady = 0;
    const acts: Timed[] = [];
    let beat = 1;
    let beatStart = 0;
    for (const a of phase.actions) {
      if (beatOf(a) > beat) {
        beat = beatOf(a);
        beatStart = Math.max(0, ...acts.map((x) => x.t1));
      }
      const from = p[a.from];
      if (!from) continue;
      let t0 = Math.max(beatStart, free[a.from] ?? 0);
      if (isMove(a)) {
        if (!a.end) continue;
        if (a.type === "dribble") t0 = Math.max(t0, ballReady);
        const path = samplePath(from, a.end, a.mid);
        const t1 = t0 + Math.max(0.7, pathLength(path) / run);
        acts.push({ action: a, path, t0, t1 });
        p[a.from] = a.end;
        free[a.from] = t1;
        continue;
      }
      if (ball !== a.from) continue;
      const hoop = full && from.y > 47 ? FAR_HOOP : HOOP;
      const target = a.type === "shot" ? hoop : a.to ? p[a.to] : undefined;
      if (!target) continue;
      const path = samplePath(from, target);
      const len = Math.max(0.45, pathLength(path) / throwing);
      t0 = Math.max(t0, ballReady);
      if (a.to) t0 = Math.max(t0, (free[a.to] ?? 0) - len);
      const t1 = t0 + len;
      acts.push({ action: a, path, t0, t1 });
      free[a.from] = t0 + 0.2;
      if (a.to) free[a.to] = t1;
      ballReady = t1;
      ball = a.type === "shot" ? null : a.to!;
      if (a.type === "shot") loose = under(hoop);
    }
    pos = p;
    return { startPos, startBall, startLoose, endLoose: loose, acts, endPos: p, endBall: ball, dur: Math.max(0.6, ...acts.map((a) => a.t1)) };
  });
}

export function stateAt(step: Step, t: number): { pos: Record<string, Pt>; ball: Pt | null; holder: string | null } {
  const pos = { ...step.startPos };
  let holder = step.startBall;
  let flight: Pt | null = holder ? null : step.startLoose;
  for (const { action, path, t0, t1 } of step.acts) {
    if (t < t0) continue;
    const f = Math.min(1, (t - t0) / (t1 - t0));
    if (isMove(action)) {
      pos[action.from] = alongPath(path, pathLength(path) * ease(f));
    } else if (f < 1) {
      flight = alongPath(path, pathLength(path) * f);
      holder = null;
    } else {
      holder = action.type === "shot" ? null : action.to!;
      flight = holder ? null : step.endLoose;
    }
  }
  return { pos, holder, ball: flight };
}

/** Sorts actions by beat and closes gaps, so beats always count 1, 2, 3. */
export function orderBeats(actions: Action[]): Action[] {
  const used = [...new Set(actions.map(beatOf))].sort((a, b) => a - b);
  return actions
    .map(({ beat, ...a }) => {
      const n = used.indexOf(beat ?? 1) + 1;
      return n > 1 ? { ...a, beat: n } : a;
    })
    .sort((a, b) => beatOf(a) - beatOf(b));
}

/** The beat a newly drawn action gets: along with the latest ones, or after them if they include a screen. */
export function nextBeat(actions: Action[], type: Action["type"]): number {
  const last = Math.max(1, ...actions.map(beatOf));
  return type !== "screen" && actions.some((a) => a.type === "screen" && beatOf(a) === last) ? last + 1 : last;
}

/**
 * After an edit, keeps later actions sensible: whoever has the ball dribbles and whoever doesn't cuts, and passes or
 * shots by a player who no longer has the ball are dropped. Returns how many were dropped.
 */
export function tidy(play: Play): { play: Play; dropped: number } {
  let ball: string | null = play.ball;
  let dropped = 0;
  const phases = play.phases.map((phase) => {
    const actions: Action[] = [];
    for (const a of phase.actions) {
      if (!play.start[a.from] || (a.to && !play.start[a.to])) {
        dropped++;
      } else if (isMove(a)) {
        const has = ball === a.from;
        actions.push(has && a.type !== "dribble" ? { ...a, type: "dribble" } : !has && a.type === "dribble" ? { ...a, type: "cut" } : a);
      } else if (ball !== a.from) {
        dropped++;
      } else {
        actions.push(a);
        ball = a.type === "shot" ? null : a.to!;
      }
    }
    return { ...phase, actions: orderBeats(actions) };
  });
  return { play: { ...play, phases }, dropped };
}
