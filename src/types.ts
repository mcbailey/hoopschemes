/**
 * Court coordinates are in feet: x 0-50 across, y 0 at the top baseline to 47 at half court. The offense attacks the
 * basket at the top. On a full court y runs on to 94 at the other baseline, so half-court spots mean the same on both.
 */
export type Pt = { x: number; y: number };

export type ActionType = "cut" | "dribble" | "screen" | "pass" | "handoff" | "shot";

export type Action = {
  id: string;
  type: ActionType;
  from: string;
  /** Receiver, for a pass or handoff. */
  to?: string;
  /** Where a cut, dribble or screen ends. */
  end?: Pt;
  /** A point the path bends through. */
  mid?: Pt;
  /**
   * When it happens within the step: actions with the same number run together, and higher ones wait for all lower
   * ones to finish. Missing means 1. Actions are stored in this order.
   */
  beat?: number;
};

/** Cones stay put for the whole play. */
export type Cone = Pt & { id: string };

export type Phase = { note: string; actions: Action[] };

/** Only the starting spots are stored. Where players stand in later steps follows from the actions before them. */
export type Play = {
  id: string;
  name: string;
  category: string;
  note: string;
  /** "1"-"5" are offense, "x1"-"x5" defense. */
  start: Record<string, Pt>;
  ball: string;
  /** Missing means half court. */
  court?: "full";
  cones?: Cone[];
  phases: Phase[];
};

export type Playbook = {
  id: string;
  owner: string;
  name: string;
  plays: Play[];
  updatedAt: string;
};

export const CATEGORIES = ["Offense", "Zone offense", "Baseline inbounds", "Sideline inbounds", "Defense", "Drill", "Other"];

/** A play's type, allowing for plays saved before inbounds was split in two. */
export const categoryOf = ({ category }: Play): string =>
  category === "Inbounds" ? "Baseline inbounds" : CATEGORIES.includes(category) ? category : "Other";

/** Plays by type, in the order pages show them. */
export const groupPlays = (plays: Play[]) =>
  CATEGORIES.map((c) => ({ c, plays: plays.filter((p) => categoryOf(p) === c) })).filter((g) => g.plays.length);

/** What a coach's first playbook is called until they rename it. */
export const DEFAULT_BOOK = "My Playbook";
export const LIMITS = { books: 3, plays: 30, phases: 10, cones: 12, name: 60, note: 280 };

export function newId(): string {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => chars[b % chars.length]).join("");
}
