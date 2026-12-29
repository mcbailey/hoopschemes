import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { blankPlay } from "./samples";
import type { Coach } from "./backend";
import { createBook, deleteAccount, deleteBook, listBooks, LOCAL, moveBook, readDraft, readLastBook, rememberCoach, signOut, updateBook, useCoach, useDraft, useSavedBooks, wasCoach, writeDraft, writeLastBook, type Draft } from "./store";
import { categoryOf, DEFAULT_BOOK, groupPlays, LIMITS, newId, type Play, type Playbook } from "./types";
import { Hero } from "./Brand";
import { PrintModal } from "./ExportModal";
import { Confirm, GroupTitle, Modal, playbookUrl, PlayTile, ShareModal, SignInPanel, useTitle } from "./ui";
import { Viewer } from "./Viewer";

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

/** Home: a coach's plays once signed in, and a welcome page for everyone else. */
export function PlaysHome() {
  const coach = useCoach();
  const [returning] = useState(wasCoach);
  useTitle("HoopSchemes");
  useEffect(() => { if (coach !== undefined) rememberCoach(Boolean(coach)); }, [coach]);
  if (coach) return <MyPlays coach={coach} />;
  if (coach === undefined && returning) return <p>Loading your plays…</p>;
  return <Welcome />;
}

function UnsavedDraft() {
  const draft = useDraft();
  if (!draft?.dirty) return null;
  return (
    <section className="panel pl-line">
      <div><strong>{draft.play.name || "Untitled play"}</strong><p className="meta">Not saved yet</p></div>
      <Link className="pl-btn" to="/draw">Continue</Link>
    </section>
  );
}

/** Other people's playbooks, saved on this device with the ☆ button. */
function SavedBooks({ except }: { except: string[] }) {
  const saved = useSavedBooks().filter((b) => !except.includes(b.id));
  if (!saved.length) return null;
  return (
    <section>
      <h2 className="pl-group">Saved playbooks</h2>
      <div className="book-links">
        {saved.map((b) => <Link key={b.id} to={`/playbook?id=${encodeURIComponent(b.id)}`}><strong>{b.name}</strong><span>Open ›</span></Link>)}
      </div>
    </section>
  );
}

const Local = () => (LOCAL ? <p className="pl-demo">Local preview: nothing leaves this computer.</p> : null);

/** An unsaved drawing and saved playbooks, together, for someone who isn't signed in. */
function OnThisDevice() {
  const draft = useDraft();
  const saved = useSavedBooks();
  if (!draft?.dirty && !saved.length) return null;
  return (
    <section>
      <h2 className="pl-group">Pick up where you left off</h2>
      <div className="book-links">
        {draft?.dirty ? <Link to="/draw"><strong>{draft.play.name || "Untitled play"}<small>Unsaved play</small></strong><span>Continue ›</span></Link> : null}
        {saved.map((b) => <Link key={b.id} to={`/playbook?id=${encodeURIComponent(b.id)}`}><strong>{b.name}<small>Saved playbook</small></strong><span>Open ›</span></Link>)}
      </div>
    </section>
  );
}

/** What the app looks like, for people who haven't used it. The pictures are in public/welcome, all one shape. */
const Tour = () => (
  <section>
    <h2 className="pl-group">How it works</h2>
    <div className="tour">
      <figure>
        <img src="/welcome/draw.jpg" alt="The play editor, with players on a court and drawing tools" width={848} height={1000} />
        <figcaption><strong>Draw it</strong>Drag players, then add cuts, passes and screens.</figcaption>
      </figure>
      <figure>
        <img src="/welcome/share.jpg" alt="A team's playbook, with plays grouped by type" width={848} height={1000} />
        <figcaption><strong>Share it</strong>Send one link. Players don't sign in. <Link to="/playbook?id=sample">See a sample</Link></figcaption>
      </figure>
      <figure>
        <picture>
          <source media="(prefers-reduced-motion: reduce)" srcSet="/welcome/run-still.jpg" />
          <img src="/welcome/run.gif" alt="A pick and roll, animated step by step" width={480} height={566} />
        </picture>
        <figcaption><strong>Run it</strong>Everyone sees who moves where, and when.</figcaption>
      </figure>
      <figure>
        <img src="/welcome/3d.jpg" alt="A pick and roll in 3D, seen from over the ball handler's shoulder" width={848} height={1000} />
        <figcaption><strong>See it in 3D</strong>Follow any player through the play. Experimental.</figcaption>
      </figure>
    </div>
  </section>
);

function Welcome() {
  const [signingIn, setSigningIn] = useState(false);
  const { start, dialog } = useStartDrawing();
  return (
    <div className="stack">
      <Hero note={<>Already have plays here? <button type="button" className="pl-text" onClick={() => setSigningIn(true)}>Sign in</button></>}>
        <button type="button" className="pl-btn pl-big" onClick={() => start({ play: blankPlay(), bookId: null })}>Draw a play</button>
        <Link className="pl-btn pl-quiet pl-big" to="/library">Browse plays &amp; drills</Link>
      </Hero>
      <OnThisDevice />
      <Tour />
      <Local />
      {dialog}
      {signingIn ? <Modal title="Coach sign in" onClose={() => setSigningIn(false)}><SignInPanel reason="Keep your plays on every device." /></Modal> : null}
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
  | { kind: "share" } | { kind: "print" } | { kind: "sharePlay"; play: Play } | { kind: "rename" } | { kind: "create" } | { kind: "resetLink" } | { kind: "deleteBook" }
  | { kind: "deletePlay"; play: Play } | { kind: "menu"; play: Play } | { kind: "bookMenu" } | { kind: "leave" };

/** /book?id=: home, opened to a particular playbook. */
export function BookPage() {
  const coach = useCoach();
  const [params] = useSearchParams();
  const id = params.get("id") ?? "";
  if (coach === undefined) return <p>Loading your plays…</p>;
  if (coach) return <MyPlays coach={coach} bookId={id} />;
  return (
    <section className="panel">
      <h1>Sign in to edit</h1>
      <SignInPanel reason="This page is for the coach who made the playbook." />
      <p className="meta pl-account">Just watching? <Link to={`/playbook?id=${encodeURIComponent(id)}`}>View the playbook</Link>.</p>
    </section>
  );
}

/** A coach's plays, one playbook at a time, with a tab for each. */
function MyPlays({ coach, bookId }: { coach: Coach; bookId?: string }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const justSaved = Boolean((useLocation().state as { saved?: boolean } | null)?.saved);
  const [books, setBooks] = useState<Playbook[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const drawing = useStartDrawing();

  const load = useCallback(
    () => listBooks(coach.uid).then(setBooks).catch((e: Error) => setError(e.message)),
    [coach.uid]
  );
  useEffect(() => void load(), [load]);

  const book = books?.find((b) => b.id === bookId) ?? (bookId ? undefined : books?.find((b) => b.id === readLastBook()) ?? books?.[0]);
  const id = book?.id ?? null;
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!id) return;
    writeLastBook(id);
    tabs.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [id]);
  useTitle(bookId && book ? book.name : "My plays");

  if (!books) return error ? <p className="error">{error}</p> : <p>Loading your plays…</p>;
  if (bookId && !book) {
    return (
      <section className="panel">
        <h1>That's not one of your playbooks</h1>
        <p className="meta"><Link to={`/playbook?id=${encodeURIComponent(bookId)}`}>View it</Link>, or go to <Link to="/">your plays</Link>.</p>
      </section>
    );
  }

  const close = () => setDialog(null);
  const failed = (e: Error) => {
    setError(e.message);
    close();
  };
  /** Edits the latest saved copy, so changes made on another device are kept. */
  const update = async (change: (b: Playbook) => Playbook) => {
    try {
      const next = await updateBook(id!, change);
      setBooks((all) => all!.map((b) => (b.id === id ? next : b)));
      setError(null);
      close();
    } catch (e) {
      failed(e as Error);
    }
  };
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

  const plays = book?.plays ?? [];
  const groups = groupPlays(plays);
  const ordered = groups.flatMap((g) => g.plays);
  const index = ordered.findIndex((p) => p.id === params.get("play"));
  const watching = ordered[index];
  const watch = (play: Play | null, replace = true) => {
    const next = new URLSearchParams(params);
    if (play) next.set("play", play.id);
    else next.delete("play");
    setParams(next, { replace, preventScrollReset: true });
  };
  const full = plays.length >= LIMITS.plays;
  const canCreate = books.length < LIMITS.books;
  const newPlay = () => drawing.start({ play: blankPlay(), bookId: id });
  const edit = (play: Play) => drawing.start({ play, bookId: id });
  const library = id ? `/library?book=${encodeURIComponent(id)}` : "/library";

  return (
    <div className="stack">
      <nav ref={tabs} className="book-tabs" aria-label="Playbooks">
        {book ? books.map((b) => (
          <Link key={b.id} to={bookPath(b.id)} aria-current={b.id === id ? "page" : undefined}>{b.name} <span>{b.plays.length}</span></Link>
        )) : <Link to="/" aria-current="page">{DEFAULT_BOOK} <span>0</span></Link>}
        {canCreate ? <button type="button" onClick={() => setDialog({ kind: "create" })}>+ New playbook</button> : null}
      </nav>

      <section>
        <h1 className="sr-only">{book?.name ?? DEFAULT_BOOK}</h1>
        {justSaved ? <p className="pl-ok" role="status">Saved. Anyone with your team link sees it.</p> : null}
        {error ? <p className="error">{error}</p> : null}
        {book ? (
          <div className="book-actions">
            {plays.length ? (
              <>
                <button type="button" className="pl-btn" disabled={full} onClick={newPlay}>+ Draw a play</button>
                <Link className="pl-btn pl-quiet" to={library}>+ From library</Link>
                <button type="button" className="pl-btn pl-quiet" onClick={() => setDialog({ kind: "share" })}>Share with team</button>
                <button type="button" className="pl-btn pl-quiet" onClick={() => setDialog({ kind: "print" })}>Print</button>
              </>
            ) : null}
            <button type="button" className="pl-btn pl-quiet" onClick={() => setDialog({ kind: "bookMenu" })}>Playbook options</button>
          </div>
        ) : null}
        {full ? <p className="meta">This playbook is full ({LIMITS.plays} plays).</p> : null}
      </section>

      <UnsavedDraft />

      {!plays.length ? (
        <section className="start-choices" aria-label="Add your first play">
          <button type="button" onClick={newPlay}><strong>Draw a play</strong><span>Drag players around the court.</span></button>
          <Link to={library}><strong>Pick from the library</strong><span>Ready-made plays and drills you can change.</span></Link>
        </section>
      ) : null}

      {groups.map((g) => (
        <section key={g.c}>
          <GroupTitle name={g.c} count={g.plays.length} />
          <div className="tiles">
            {g.plays.map((p) => (
              <PlayTile key={p.id} play={p} onOpen={() => watch(p, false)}>
                <button type="button" className="pl-mini" aria-label={`Edit ${p.name}`} onClick={() => edit(p)}>Edit</button>
                <button type="button" className="pl-mini" aria-label={`More for ${p.name}`} onClick={() => setDialog({ kind: "menu", play: p })}>More</button>
              </PlayTile>
            ))}
          </div>
        </section>
      ))}

      <SavedBooks except={books.map((b) => b.id)} />
      <p className="meta pl-account">Signed in as {coach.name}. <button type="button" className="pl-text" onClick={() => signOut()}>Sign out</button>{" · "}
        <button type="button" className="pl-text" onClick={() => setDialog({ kind: "leave" })}>Delete account</button></p>
      <Local />

      {watching ? (
        <Viewer
          key={watching.id}
          play={watching}
          position={`Play ${index + 1} of ${ordered.length}`}
          onClose={() => watch(null)}
          onPrev={index > 0 ? () => watch(ordered[index - 1]) : undefined}
          onNext={index < ordered.length - 1 ? () => watch(ordered[index + 1]) : undefined}
          onCopy={() => edit(watching)}
          copyLabel="Edit"
        />
      ) : null}
      {drawing.dialog}
      {dialog?.kind === "create" ? (
        <NameModal title="New playbook" label="Playbook name" action="Create" onClose={close} onSubmit={async (name) => {
          const next = newId();
          await createBook({ id: next, owner: coach.uid, name, plays: [], updatedAt: "" });
          await load();
          close();
          navigate(bookPath(next));
        }} />
      ) : null}
      {dialog?.kind === "leave" ? (
        <Confirm title="Delete your account?" text="This deletes your account and every playbook in it, and your team's links stop working. It can't be undone." action="Delete everything" onClose={close}
          onConfirm={() => deleteAccount().catch(failed)} />
      ) : null}
      {book && dialog?.kind === "bookMenu" ? (
        <Modal title={book.name} onClose={close}>
          <div className="pl-menu">
            <button type="button" onClick={() => setDialog({ kind: "rename" })}>Rename</button>
            <button type="button" onClick={() => navigate(`/playbook?id=${encodeURIComponent(book.id)}`)}>See what players see</button>
            <button type="button" onClick={() => setDialog({ kind: "resetLink" })}>Reset team link</button>
            <button type="button" className="pl-menu-danger" onClick={() => setDialog({ kind: "deleteBook" })}>Delete playbook</button>
          </div>
        </Modal>
      ) : null}
      {book && dialog?.kind === "print" ? <PrintModal book={book} onClose={close} /> : null}
      {book && dialog?.kind === "share" ? (
        <ShareModal title={book.name} text="Send this once. It always shows your latest plays, and nobody needs to sign in." url={playbookUrl(book.id)} onClose={close} />
      ) : null}
      {book && dialog?.kind === "sharePlay" ? (
        <ShareModal title={dialog.play.name} text="Opens straight to this play. The rest of the playbook is one tap away." url={playbookUrl(book.id, dialog.play.id)} onClose={close} />
      ) : null}
      {dialog?.kind === "menu" ? (
        <Modal title={dialog.play.name} onClose={close}>
          <div className="pl-menu">
            <button type="button" onClick={() => setDialog({ kind: "sharePlay", play: dialog.play })}>Share this play</button>
            <button type="button" disabled={full} onClick={() => update((b) => ({ ...b, plays: [...b.plays, { ...dialog.play, id: newId(), name: `${dialog.play.name} (copy)`.slice(0, LIMITS.name) }] }))}>Duplicate</button>
            <button type="button" onClick={() => move(dialog.play, -1)}>Move earlier</button>
            <button type="button" onClick={() => move(dialog.play, 1)}>Move later</button>
            <button type="button" className="pl-menu-danger" onClick={() => setDialog({ kind: "deletePlay", play: dialog.play })}>Delete</button>
          </div>
        </Modal>
      ) : null}
      {book && dialog?.kind === "rename" ? (
        <NameModal title="Rename playbook" label="Playbook name" action="Save" initial={book.name} onClose={close} onSubmit={(name) => update((b) => ({ ...b, name }))} />
      ) : null}
      {book && dialog?.kind === "resetLink" ? (
        <Confirm title="Reset the link?" text="The current link stops working for everyone. You'll need to send the new one to your team." action="Reset link" onClose={close}
          onConfirm={async () => {
            try {
              const next = newId();
              await moveBook(book.id, next);
              await load();
              close();
              navigate(bookPath(next), { replace: true });
            } catch (e) {
              failed(e as Error);
            }
          }} />
      ) : null}
      {book && dialog?.kind === "deleteBook" ? (
        <Confirm title={`Delete ${book.name}?`} text="This deletes every play in it, and the team's link stops working. It can't be undone." action="Delete playbook" onClose={close}
          onConfirm={() => deleteBook(book.id).then(async () => {
            navigate("/", { replace: true });
            await load();
            close();
          }).catch(failed)} />
      ) : null}
      {dialog?.kind === "deletePlay" ? (
        <Confirm title={`Delete ${dialog.play.name}?`} text="It disappears from the team's playbook. It can't be undone." action="Delete play" onClose={close}
          onConfirm={() => update((b) => ({ ...b, plays: b.plays.filter((p) => p.id !== dialog.play.id) }))} />
      ) : null}
    </div>
  );
}
