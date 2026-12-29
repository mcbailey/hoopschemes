import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { getBook, toggleSavedBook, useSavedBooks, writeDraft } from "./store";
import { CATEGORIES, newId, type Playbook } from "./types";
import { StepPicture, useTitle } from "./ui";
import { Viewer } from "./Viewer";

/** What parents and players see from a shared link. No sign-in. */
export function PlaybookPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const id = params.get("id") ?? "";
  const playId = params.get("play");
  const [book, setBook] = useState<Playbook | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const saved = useSavedBooks().some((b) => b.id === id);

  useEffect(() => {
    let live = true;
    setBook(undefined);
    setError(null);
    getBook(id).then((b) => live && setBook(b)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [id]);

  useTitle(book?.name ?? "Playbook");

  if (error) return <p className="error">{error}</p>;
  if (book === undefined) return <p>Loading playbook…</p>;
  if (!book) {
    return (
      <section className="panel">
        <h1>Playbook not found</h1>
        <p className="meta">The coach may have reset this link or removed the playbook. Ask them for the current link.</p>
      </section>
    );
  }

  // The order plays appear on the page, so Next and Previous follow it.
  const groups = CATEGORIES.map((c) => ({ c, plays: book.plays.filter((p) => p.category === c) })).filter((g) => g.plays.length);
  const ordered = groups.flatMap((g) => g.plays);
  const index = ordered.findIndex((p) => p.id === playId);
  const play = ordered[index];
  const open = (next: string | null, replace = true) =>
    setParams(next ? { id, play: next } : { id }, { replace, preventScrollReset: true });

  return (
    <div className="stack">
      <section className="pl-book-head">
        <div>
          <h1>{book.name}</h1>
          <p className="meta">
            {book.plays.length} {book.plays.length === 1 ? "play" : "plays"}
            {book.updatedAt ? ` · Updated ${new Date(book.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}
          </p>
        </div>
        <button type="button" className={`pl-btn${saved ? " pl-quiet" : ""}`} aria-pressed={saved} onClick={() => toggleSavedBook(book)}>
          {saved ? "★ Saved" : "☆ Save"}
        </button>
      </section>
      {saved ? <p className="meta pl-hint">Saved on this device. Find it any time on the <Link to="/">HoopSchemes home page</Link>.</p> : null}
      {!ordered.length ? <section className="panel"><p className="meta">No plays yet. Check back soon.</p></section> : null}
      {groups.map((g) => (
        <section key={g.c}>
          <h2 className="pl-group">{g.c}</h2>
          <div className="pl-grid">
            {g.plays.map((p) => (
              <button type="button" key={p.id} className="pl-card" onClick={() => open(p.id, false)}>
                <StepPicture play={p} />
                <span className="pl-card-text">
                  <strong>{p.name}</strong>
                  <span>{p.phases.length} {p.phases.length === 1 ? "step" : "steps"}</span>
                  {p.note ? <span className="pl-card-note">{p.note}</span> : null}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {play ? (
        <Viewer
          key={play.id}
          play={play}
          position={`Play ${index + 1} of ${ordered.length}`}
          onClose={() => open(null)}
          onPrev={index > 0 ? () => open(ordered[index - 1].id) : undefined}
          onNext={index < ordered.length - 1 ? () => open(ordered[index + 1].id) : undefined}
          onCopy={() => {
            writeDraft({ play: { ...play, id: newId(), name: `${play.name} (copy)` }, bookId: null });
            navigate("/draw");
          }}
        />
      ) : null}
    </div>
  );
}
