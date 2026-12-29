import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { blankPlay } from "./samples";
import { createBook, deleteAccount, deleteBook, getBook, listBooks, LOCAL, moveBook, readDraft, signOut, updateBook, useCoach, useDraft, useSavedBooks, writeDraft, type Draft } from "./store";
import { categoryOf, groupPlays, LIMITS, newId, type Play, type Playbook } from "./types";
import { Hero } from "./Brand";
import { Confirm, Modal, StepPicture, playbookUrl, ShareModal, SignInPanel, useTitle } from "./ui";

const bookPath = (id: string) => `/book?id=${encodeURIComponent(id)}`;

/** Opens the editor, checking first if that would replace an unsaved drawing. */
function useStartDrawing() {
  const navigate = useNavigate();
  const [waiting, setWaiting] = useState<Draft | null>(null);
  const open = (draft: Draft) => {
    writeDraft(draft);
    navigate("/draw");
  };
  const start = (draft: Draft) => (readDraft()?.dirty ? setWaiting(draft) : open(draft));
  const dialog = waiting ? (
    <Confirm
      title="Replace your unsaved play?"
      text="You have a drawing that hasn't been saved. Starting this one discards it."
      action="Discard and continue"
      onConfirm={() => open(waiting)}
      onClose={() => setWaiting(null)}
    />
  ) : null;
  return { start, dialog };
}

/** Home: a coach's playbooks, plus playbooks saved on this device. */
export function PlaysHome() {
  const coach = useCoach();
  const draft = useDraft();
  const saved = useSavedBooks();
  const [books, setBooks] = useState<Playbook[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const { start, dialog } = useStartDrawing();

  useTitle("HoopSchemes");

  const load = useCallback(() => {
    if (!coach) return setBooks(null);
    listBooks(coach.uid).then(setBooks).catch((e: Error) => setError(e.message));
  }, [coach]);
  useEffect(load, [load]);
  useEffect(() => { if (coach) setSigningIn(false); }, [coach]);

  return (
    <div className="stack">
      <Hero>
        <button type="button" className="pl-btn pl-big" onClick={() => start({ play: blankPlay(), bookId: null })}>Draw a play</button>
        <Link className="pl-btn pl-quiet pl-big" to="/library">Browse plays &amp; drills</Link>
      </Hero>

      {draft?.dirty ? (
        <section className="panel pl-line">
          <div><strong>{draft.play.name || "Untitled play"}</strong><p className="meta">Unsaved drawing on this device</p></div>
          <Link className="pl-btn" to="/draw">Continue</Link>
        </section>
      ) : null}

      {saved.length ? (
        <section className="panel">
          <h2>Saved playbooks</h2>
          <ul className="pl-list">
            {saved.map((b) => <li key={b.id}><Link to={`/playbook?id=${encodeURIComponent(b.id)}`}><strong>{b.name}</strong><span>View ›</span></Link></li>)}
          </ul>
        </section>
      ) : null}

      <section className="panel">
        <div className="pl-line">
          <h2>My playbooks</h2>
          {coach && books && books.length < LIMITS.books ? <button type="button" className="pl-mini" onClick={() => setCreating(true)}>+ New playbook</button> : null}
        </div>
        {error ? <p className="error">{error}</p> : null}
        {coach === undefined ? <p className="meta">Loading…</p> : !coach ? (
          <>
            <p className="meta">Coaches: sign in to see your playbooks on any device. Or <Link to="/playbook?id=sample">see what players get</Link>.</p>
            <div className="pl-row"><button type="button" className="pl-btn pl-quiet" onClick={() => setSigningIn(true)}>Coach sign in</button></div>
          </>
        ) : !books ? <p className="meta">Loading…</p> : !books.length ? (
          <p className="meta">None yet. Draw a play, or pick some from the <Link to="/library">library</Link>.</p>
        ) : (
          <ul className="pl-list">
            {books.map((b) => (
              <li key={b.id}><Link to={bookPath(b.id)}><strong>{b.name}</strong><span>{b.plays.length} {b.plays.length === 1 ? "play" : "plays"} ›</span></Link></li>
            ))}
          </ul>
        )}
        {coach ? (
          <p className="meta pl-account">Signed in as {coach.name}. <button type="button" className="pl-text" onClick={() => signOut()}>Sign out</button>{" · "}
            <button type="button" className="pl-text" onClick={() => setLeaving(true)}>Delete account</button></p>
        ) : null}
      </section>

      {LOCAL ? <p className="pl-demo">Local preview: nothing leaves this computer.</p> : null}

      {dialog}
      {signingIn ? <Modal title="Coach sign in" onClose={() => setSigningIn(false)}><SignInPanel reason="Keep your playbooks on every device." /></Modal> : null}
      {leaving ? (
        <Confirm
          title="Delete your account?"
          text="This deletes your account and every playbook in it, and your team's links stop working. It can't be undone."
          action="Delete everything"
          onClose={() => setLeaving(false)}
          onConfirm={() => deleteAccount().catch((e: Error) => setError(e.message)).finally(() => setLeaving(false))}
        />
      ) : null}
      {creating && coach ? (
        <NameModal title="New playbook" label="Playbook name" action="Create" onClose={() => setCreating(false)} onSubmit={async (name) => {
          await createBook({ id: newId(), owner: coach.uid, name, plays: [], updatedAt: "" });
          setCreating(false);
          load();
        }} />
      ) : null}
    </div>
  );
}

function NameModal({ title, label, action, initial = "", onSubmit, onClose }: {
  title: string; label: string; action: string; initial?: string; onSubmit: (name: string) => Promise<void>; onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(name.trim()).catch((err: Error) => setError(err.message));
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form className="pl-form" onSubmit={submit}>
        <label>{label}
          <input className="pl-input" required pattern=".*\S.*" maxLength={LIMITS.name} value={name} placeholder="e.g. Natick 6th Girls" onChange={(e) => setName(e.target.value)} />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button className="pl-btn">{action}</button>
      </form>
    </Modal>
  );
}

type Dialog =
  | { kind: "share" } | { kind: "sharePlay"; play: Play } | { kind: "rename" } | { kind: "resetLink" } | { kind: "deleteBook" }
  | { kind: "deletePlay"; play: Play } | { kind: "menu"; play: Play };

/** /book: a coach manages one playbook. */
export function BookPage() {
  const coach = useCoach();
  const [params] = useSearchParams();
  const id = params.get("id") ?? "";
  const navigate = useNavigate();
  const justSaved = Boolean((useLocation().state as { saved?: boolean } | null)?.saved);
  const [book, setBook] = useState<Playbook | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const drawing = useStartDrawing();

  useEffect(() => {
    setBook(undefined);
    getBook(id).then(setBook).catch((e: Error) => setError(e.message));
  }, [id]);

  useTitle(book?.name ?? "Playbook");

  /** Edits the latest saved copy, so changes made on another device are kept. */
  const update = async (change: (b: Playbook) => Playbook) => {
    try {
      setBook(await updateBook(id, change));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setDialog(null);
  };

  if (error && !book) return <p className="error">{error}</p>;
  if (book === undefined || coach === undefined) return <p>Loading playbook…</p>;
  if (!book || !coach || book.owner !== coach.uid) {
    return (
      <section className="panel">
        <h1>{book && !coach ? "Sign in to edit" : "Playbook not found"}</h1>
        <p className="meta">Go to <Link to="/">your playbooks</Link>{book ? <> or <Link to={`/playbook?id=${id}`}>view this playbook</Link></> : null}.</p>
      </section>
    );
  }

  const full = book.plays.length >= LIMITS.plays;
  const newPlay = () => drawing.start({ play: blankPlay(), bookId: id });
  const move = (play: Play, by: -1 | 1) =>
    update((b) => {
      // Swap with the neighbor of the same type, which is how plays are grouped on the page.
      const plays = [...b.plays];
      const same = plays.map((p, i) => ({ p, i })).filter(({ p }) => categoryOf(p) === categoryOf(play));
      const k = same.findIndex(({ p }) => p.id === play.id);
      const other = same[k + by];
      if (k < 0 || !other) return b;
      [plays[same[k].i], plays[other.i]] = [plays[other.i], plays[same[k].i]];
      return { ...b, plays };
    });

  return (
    <div className="stack">
      <section className="panel">
        <p><Link to="/" className="method-link">‹ My playbooks</Link></p>
        <h1>{book.name}</h1>
        {justSaved ? <p className="pl-ok" role="status">Saved. Your team sees it at the same link.</p> : null}
        {error ? <p className="error">{error}</p> : null}
        <div className="pl-row">
          <button type="button" className="pl-btn" onClick={() => setDialog({ kind: "share" })}>Share with team</button>
          <button type="button" className="pl-btn pl-quiet" disabled={full} onClick={newPlay}>+ Draw a play</button>
          <Link className="pl-btn pl-quiet" to={`/library?book=${encodeURIComponent(id)}`}>+ From library</Link>
          <Link className="pl-btn pl-quiet" to={`/playbook?id=${encodeURIComponent(id)}`}>View as parent</Link>
        </div>
        <p className="meta compact">{book.plays.length} of {LIMITS.plays} plays</p>
      </section>

      {groupPlays(book.plays).map((g) => (
        <section key={g.c}>
          <h2 className="pl-group">{g.c}</h2>
          <div className="pl-grid">
            {g.plays.map((p) => (
              <div key={p.id} className="pl-card">
                <StepPicture play={p} />
                <div className="pl-card-text">
                  <strong>{p.name}</strong>
                  <span>{p.phases.length} {p.phases.length === 1 ? "step" : "steps"}</span>
                  <div className="pl-row">
                    <button type="button" className="pl-mini" onClick={() => drawing.start({ play: p, bookId: id })}>Edit</button>
                    <button type="button" className="pl-mini" onClick={() => setDialog({ kind: "menu", play: p })} aria-label={`More for ${p.name}`}>More</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="panel">
        <h3>Playbook settings</h3>
        <div className="pl-row">
          <button type="button" className="pl-mini" onClick={() => setDialog({ kind: "rename" })}>Rename</button>
          <button type="button" className="pl-mini" onClick={() => setDialog({ kind: "resetLink" })}>Reset link</button>
          <button type="button" className="pl-mini pl-mini-danger" onClick={() => setDialog({ kind: "deleteBook" })}>Delete playbook</button>
        </div>
      </section>

      {drawing.dialog}
      {dialog?.kind === "share" ? (
        <ShareModal title={book.name} text="Send this once. It always shows your latest plays, and nobody needs to sign in." url={playbookUrl(id)} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "sharePlay" ? (
        <ShareModal title={dialog.play.name} text="Opens straight to this play. The rest of the playbook is one tap away." url={playbookUrl(id, dialog.play.id)} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "menu" ? (
        <Modal title={dialog.play.name} onClose={() => setDialog(null)}>
          <div className="pl-menu">
            <button type="button" onClick={() => setDialog({ kind: "sharePlay", play: dialog.play })}>Share this play</button>
            <button type="button" disabled={full} onClick={() => update((b) => ({ ...b, plays: [...b.plays, { ...dialog.play, id: newId(), name: `${dialog.play.name} (copy)`.slice(0, LIMITS.name) }] }))}>Duplicate</button>
            <button type="button" onClick={() => move(dialog.play, -1)}>Move up</button>
            <button type="button" onClick={() => move(dialog.play, 1)}>Move down</button>
            <button type="button" className="pl-menu-danger" onClick={() => setDialog({ kind: "deletePlay", play: dialog.play })}>Delete</button>
          </div>
        </Modal>
      ) : null}
      {dialog?.kind === "rename" ? (
        <NameModal title="Rename playbook" label="Playbook name" action="Save" initial={book.name} onClose={() => setDialog(null)} onSubmit={(name) => update((b) => ({ ...b, name }))} />
      ) : null}
      {dialog?.kind === "resetLink" ? (
        <Confirm title="Reset the link?" text="The current link stops working for everyone. You'll need to send the new one to your team." action="Reset link" onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              const next = newId();
              await moveBook(id, next);
              setDialog(null);
              navigate(bookPath(next), { replace: true });
            } catch (e) {
              setError((e as Error).message);
              setDialog(null);
            }
          }} />
      ) : null}
      {dialog?.kind === "deleteBook" ? (
        <Confirm title={`Delete ${book.name}?`} text="This deletes every play in it, and the team's link stops working. It can't be undone." action="Delete playbook" onClose={() => setDialog(null)}
          onConfirm={() => deleteBook(id).then(() => navigate("/", { replace: true })).catch((e: Error) => { setError(e.message); setDialog(null); })} />
      ) : null}
      {dialog?.kind === "deletePlay" ? (
        <Confirm title={`Delete ${dialog.play.name}?`} text="It disappears from the team's playbook. It can't be undone." action="Delete play" onClose={() => setDialog(null)}
          onConfirm={() => update((b) => ({ ...b, plays: b.plays.filter((p) => p.id !== dialog.play.id) }))} />
      ) : null}
    </div>
  );
}
