import { initializeApp } from "firebase/app";
import { doc, getDoc, getFirestore, Timestamp, type DocumentSnapshot } from "firebase/firestore/lite";
import type { Playbook } from "./types";

/** These values identify the project and are public by design. firestore.rules decides who can do what. */
export const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});
export const db = getFirestore(app);

export function toBook(snap: DocumentSnapshot): Playbook | null {
  const d = snap.data();
  if (!d) return null;
  const at = d.updatedAt instanceof Timestamp ? d.updatedAt.toDate().toISOString() : "";
  return { id: snap.id, owner: d.owner, name: d.name, plays: d.plays, updatedAt: at };
}

/** Anyone with the link can read a playbook. */
export async function getBook(id: string): Promise<Playbook | null> {
  // A slash would point at a different path, and an empty id at none.
  if (!/^[a-z0-9]+$/.test(id)) return null;
  try {
    return toBook(await getDoc(doc(db, "playbooks", id)));
  } catch {
    throw new Error("Couldn't load this playbook. Check your connection and try again.");
  }
}
