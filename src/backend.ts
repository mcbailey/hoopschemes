import type { Playbook } from "./types";

export type Coach = { uid: string; name: string };

/** What backend-local.ts and backend-firebase.ts both provide. Errors have messages fit to show a coach. */
export type Backend = {
  watchCoach(onChange: (coach: Coach | null) => void): () => void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;
  listBooks(uid: string): Promise<Playbook[]>;
  createBook(book: Playbook): Promise<void>;
  updateBook(id: string, change: (book: Playbook) => Playbook): Promise<Playbook>;
  deleteBook(id: string): Promise<void>;
  moveBook(id: string, newId: string): Promise<void>;
};

export const GONE = "That playbook no longer exists.";
