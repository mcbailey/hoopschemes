import { useEffect, useState, type ReactNode } from "react";
import type { Coach } from "./backend";
import { createBook, listBooks, readLastBook, updateBook } from "./store";
import { DEFAULT_BOOK, LIMITS, newId, type Playbook } from "./types";

/**
 * Which playbook to save into. A coach with none isn't asked: their first save makes one, which they can rename.
 * `books` is null until loaded.
 */
export function useBookChoice(coach: Coach | null | undefined, preferred: string | null) {
  const [books, setBooks] = useState<Playbook[] | null>(null);
  const [target, setTarget] = useState("new");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!coach) return;
    listBooks(coach.uid)
      .then((list) => {
        const pick = [preferred, readLastBook()].find((id) => list.some((b) => b.id === id));
        setTarget(pick ?? list[0]?.id ?? "new");
        setBooks(list);
      })
      .catch((e: Error) => setError(e.message));
  }, [coach, preferred]);

  const field: ReactNode = !books ? null : !books.length ? (
    <p className="meta">Goes in “{DEFAULT_BOOK}”. You can rename it any time.</p>
  ) : (
    <>
      <label>Playbook
        <select className="pl-input" value={target} onChange={(e) => setTarget(e.target.value)}>
          {books.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          {books.length < LIMITS.books ? <option value="new">New playbook…</option> : null}
        </select>
      </label>
      {target === "new" ? (
        <label>Playbook name
          <input className="pl-input" required pattern=".*\S.*" maxLength={LIMITS.name} value={name} placeholder="e.g. Natick 6th Girls" onChange={(e) => setName(e.target.value)} />
        </label>
      ) : null}
    </>
  );

  /** Applies a change to the chosen playbook, making it first if it's new. Returns its id. */
  const save = async (change: (book: Playbook) => Playbook): Promise<string> => {
    if (target !== "new") {
      await updateBook(target, change);
      return target;
    }
    const id = newId();
    await createBook(change({ id, owner: coach!.uid, name: books?.length ? name.trim() : DEFAULT_BOOK, plays: [], updatedAt: "" }));
    return id;
  };
  return { books, error, field, save };
}
