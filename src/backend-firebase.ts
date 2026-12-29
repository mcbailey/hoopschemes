import {
  deleteUser, getAuth, GoogleAuthProvider, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signOut as leave,
} from "firebase/auth";
import {
  collection, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, where, writeBatch,
} from "firebase/firestore/lite";
import { GONE, type Backend } from "./backend";
import { app, db, toBook } from "./firebase";
import type { Playbook } from "./types";

/**
 * playbooks/{id}: owner, name, plays, updatedAt. Anyone with the id can read it.
 * coaches/{uid}: books, the ids of the coach's playbooks. The rules use it to limit how many a coach can have, so it
 * always changes in the same write as the playbook.
 */
const auth = getAuth(app);
const google = new GoogleAuthProvider();
const bookRef = (id: string) => doc(db, "playbooks", id);
const coachRef = (uid: string) => doc(db, "coaches", uid);

const codeOf = (e: unknown) => (e as { code?: string }).code ?? "";
const CANCELLED = ["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"];

/** Turns Firebase's error codes into something a coach can act on. */
async function friendly<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (e) {
    const code = codeOf(e);
    if (!code) throw e;
    if (code === "auth/popup-blocked") throw new Error("Your browser blocked the sign-in window. Allow pop-ups for this site and try again.");
    if (CANCELLED.includes(code)) throw new Error("Sign-in was cancelled.");
    if (code.endsWith("permission-denied")) throw new Error("That couldn't be saved. You may have reached a limit, or need to sign in again.");
    if (code.endsWith("resource-exhausted")) throw new Error("HoopSchemes is over its limit for today. Please try again tomorrow.");
    throw new Error("Something went wrong. Check your connection and try again.");
  }
}

function uid(): string {
  if (!auth.currentUser) throw new Error("Please sign in again.");
  return auth.currentUser.uid;
}
async function bookIds(): Promise<string[]> {
  return (await getDoc(coachRef(uid()))).data()?.books ?? [];
}
/** Firestore rejects undefined values; a trip through JSON drops them. */
const fields = (book: Playbook) => ({
  owner: uid(),
  name: book.name,
  plays: JSON.parse(JSON.stringify(book.plays)),
  updatedAt: serverTimestamp(),
});

const firebase: Backend = {
  watchCoach: (onChange) =>
    onAuthStateChanged(auth, (user) => onChange(user ? { uid: user.uid, name: user.displayName ?? user.email ?? "Coach" } : null)),
  signIn: async () => {
    try {
      await signInWithPopup(auth, google);
    } catch (e) {
      if (!CANCELLED.includes(codeOf(e))) await friendly(Promise.reject(e));
    }
  },
  signOut: () => leave(auth),
  deleteAccount: () =>
    friendly((async () => {
      if (!auth.currentUser) throw new Error("Please sign in again.");
      // Google sign-in must be recent before an account can be deleted, so confirm it before removing anything.
      await reauthenticateWithPopup(auth.currentUser, google);
      const batch = writeBatch(db);
      for (const id of await bookIds()) batch.delete(bookRef(id));
      batch.delete(coachRef(uid()));
      await batch.commit();
      await deleteUser(auth.currentUser);
    })()),
  listBooks: (owner) =>
    friendly(getDocs(query(collection(db, "playbooks"), where("owner", "==", owner))).then((s) =>
      s.docs.map((d) => toBook(d)!).sort((a, b) => a.name.localeCompare(b.name))
    )),
  createBook: (book) =>
    friendly((async () => {
      const books = await bookIds();
      const batch = writeBatch(db);
      batch.set(coachRef(uid()), { books: [...books, book.id] });
      batch.set(bookRef(book.id), fields(book));
      await batch.commit();
    })()),
  updateBook: (id, change) =>
    friendly(runTransaction(db, async (tx) => {
      const book = toBook(await tx.get(bookRef(id)));
      if (!book) throw new Error(GONE);
      const next = change(book);
      tx.set(bookRef(id), fields(next));
      return { ...next, updatedAt: new Date().toISOString() };
    })),
  deleteBook: (id) =>
    friendly((async () => {
      const books = await bookIds();
      const batch = writeBatch(db);
      batch.set(coachRef(uid()), { books: books.filter((b) => b !== id) });
      batch.delete(bookRef(id));
      await batch.commit();
    })()),
  moveBook: (id, newId) =>
    friendly((async () => {
      const [books, snap] = await Promise.all([bookIds(), getDoc(bookRef(id))]);
      const book = toBook(snap);
      if (!book) throw new Error(GONE);
      const batch = writeBatch(db);
      batch.set(coachRef(uid()), { books: [...books.filter((b) => b !== id), newId] });
      batch.delete(bookRef(id));
      batch.set(bookRef(newId), fields(book));
      await batch.commit();
    })()),
};
export const { watchCoach, signIn, signOut, deleteAccount, listBooks, createBook, updateBook, deleteBook, moveBook } = firebase;
