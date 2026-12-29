import { GONE, type Backend, type Coach } from "./backend";
import type { Playbook } from "./types";

/** Development only: a pretend sign-in, and a JSON file written by the dev server (scripts/local-plays.mjs). */
const SESSION = "hoopschemes:demo-coach";
const listeners = new Set<() => void>();
const DEMO: Coach = { uid: "demo", name: "Demo Coach" };

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/__plays/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data as T;
}
const at = (id: string) => `books/${encodeURIComponent(id)}`;

export const getBook = (id: string) => call<Playbook | null>("GET", at(id));

const session = (on: boolean) => {
  if (on) localStorage.setItem(SESSION, "1");
  else localStorage.removeItem(SESSION);
  listeners.forEach((l) => l());
};

const local: Backend = {
  watchCoach(onChange) {
    const tell = () => onChange(localStorage.getItem(SESSION) ? DEMO : null);
    listeners.add(tell);
    tell();
    return () => listeners.delete(tell);
  },
  signIn: async () => session(true),
  signOut: async () => session(false),
  async deleteAccount() {
    for (const b of await local.listBooks(DEMO.uid)) await local.deleteBook(b.id);
    session(false);
  },
  listBooks: (uid) => call("GET", `books?owner=${encodeURIComponent(uid)}`),
  createBook: async (book) => void (await call("PUT", at(book.id), book)),
  async updateBook(id, change) {
    const book = await getBook(id);
    if (!book) throw new Error(GONE);
    return call("PUT", at(id), change(book));
  },
  deleteBook: async (id) => void (await call("DELETE", at(id))),
  async moveBook(id, newId) {
    const book = await getBook(id);
    if (!book) throw new Error(GONE);
    await local.deleteBook(id);
    await local.createBook({ ...book, id: newId });
  },
};
export const { watchCoach, signIn, signOut, deleteAccount, listBooks, createBook, updateBook, deleteBook, moveBook } = local;
