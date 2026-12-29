import { useEffect, useState } from "react";
import type { Coach } from "./backend";
import { samplePlays } from "./samples";
import { LIMITS, type Play, type Playbook } from "./types";

/**
 * Playbooks live in Firebase on the real site. `npm run dev` uses a pretend sign-in and a JSON file on this computer
 * instead, unless VITE_BACKEND=firebase is set.
 */
export const LOCAL = import.meta.env.VITE_BACKEND !== "firebase";

const backend = () => (LOCAL ? import("./backend-local") : import("./backend-firebase"));

const SAVED = "hoopschemes:saved-playbooks";
const DRAFT = "hoopschemes:play-draft";
const EVENT = "hoopschemes:plays-changed";

export function readLocal<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable (private mode); the value then lasts only for this page view.
  }
  window.dispatchEvent(new Event(EVENT));
}
export function useLocal<T>(key: string, fallback: T): T {
  const [value, setValue] = useState<T>(() => readLocal(key, fallback));
  useEffect(() => {
    const sync = () => setValue(readLocal(key, fallback));
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return value;
}

/** The signed-in coach: undefined while checking, null when signed out. */
export function useCoach(): Coach | null | undefined {
  const [coach, setCoach] = useState<Coach | null | undefined>(undefined);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    backend()
      .then((b) => {
        if (!gone) stop = b.watchCoach(setCoach);
      })
      .catch(() => setCoach(null));
    return () => {
      gone = true;
      stop?.();
    };
  }, []);
  return coach;
}
export const signIn = async () => (await backend()).signIn();
export const signOut = async () => (await backend()).signOut();
/** Deletes the coach's playbooks and account. */
export const deleteAccount = async () => (await backend()).deleteAccount();

const SAMPLE: Playbook = { id: "sample", owner: "", name: "Sample Playbook", plays: samplePlays(), updatedAt: "" };

/** Kept apart from sign-in, so parents opening a link download as little as possible. */
export async function getBook(id: string): Promise<Playbook | null> {
  if (LOCAL) return (await import("./backend-local")).getBook(id);
  return id === "sample" ? SAMPLE : (await import("./firebase")).getBook(id);
}
export const listBooks = async (uid: string) => (await backend()).listBooks(uid);
export const createBook = async (book: Playbook) => (await backend()).createBook(book);
/** Changes the latest saved copy, so edits made on another device aren't lost. */
export const updateBook = async (id: string, change: (book: Playbook) => Playbook) => (await backend()).updateBook(id, change);
export const deleteBook = async (id: string) => (await backend()).deleteBook(id);
/** Moves a playbook to a new address, so the old link stops working. */
export const moveBook = async (id: string, newId: string) => (await backend()).moveBook(id, newId);

/** Replaces the play if the playbook has it, and adds it otherwise. */
export const withPlay = (play: Play) => (book: Playbook): Playbook => {
  if (book.plays.some((p) => p.id === play.id)) return { ...book, plays: book.plays.map((p) => (p.id === play.id ? play : p)) };
  if (book.plays.length >= LIMITS.plays) throw new Error(`${book.name} is full. A playbook holds ${LIMITS.plays} plays.`);
  return { ...book, plays: [...book.plays, play] };
};

/** The playbook a coach last looked at on this device, so home opens to it. */
const LAST = "hoopschemes:last-book";
export const readLastBook = () => readLocal<string | null>(LAST, null);
export const writeLastBook = (id: string) => writeLocal(LAST, id);
/** Whether a coach was signed in here last time, so home doesn't flash the welcome page while checking. */
const RETURNING = "hoopschemes:returning-coach";
export const wasCoach = () => readLocal(RETURNING, false);
export const rememberCoach = (on: boolean) => writeLocal(RETURNING, on || null);

/** The play being drawn, kept on this device so nothing is lost before signing in or saving. */
/** `dirty` once something has been changed; an untouched one can be dropped without asking. */
export type Draft = { play: Play; bookId: string | null; dirty?: boolean };
export const useDraft = () => useLocal<Draft | null>(DRAFT, null);
export const readDraft = () => readLocal<Draft | null>(DRAFT, null);
export const writeDraft = (draft: Draft | null) => writeLocal(DRAFT, draft);

/** Playbooks a parent or player saved on this device. */
export type SavedBook = { id: string; name: string };
const NONE: SavedBook[] = [];
export const useSavedBooks = () => useLocal<SavedBook[]>(SAVED, NONE);
export function toggleSavedBook(book: SavedBook): void {
  const saved = readLocal<SavedBook[]>(SAVED, NONE);
  writeLocal(SAVED, saved.some((b) => b.id === book.id) ? saved.filter((b) => b.id !== book.id) : [...saved, { id: book.id, name: book.name }]);
}

/** Animated or step-by-step: remembered on this device, since people tend to prefer one. */
export type ViewMode = "animate" | "3d" | "steps";
export function useViewMode(): [ViewMode, (mode: ViewMode) => void] {
  return [useLocal<ViewMode>("hoopschemes:view", "animate"), (mode) => writeLocal("hoopschemes:view", mode)];
}
