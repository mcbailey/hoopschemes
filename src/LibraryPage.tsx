import { useMemo, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LIBRARY, type LibraryPlay } from "./library";
import { useBookChoice } from "./BookField";
import { readDraft, useCoach, writeDraft } from "./store";
import { CATEGORIES, LIMITS, newId, type Play } from "./types";
import { Confirm, GroupTitle, Modal, PlayTile, SignInPanel, useTitle } from "./ui";
import { Viewer } from "./Viewer";

const TABS = CATEGORIES.map((c) => ({ c, count: LIBRARY.filter((l) => l.play.category === c).length })).filter((t) => t.count);
const LABELS: Record<string, string> = { "Baseline inbounds": "Baseline inbounds (BLOB)", "Sideline inbounds": "Sideline inbounds (SLOB)", Drill: "Drills" };
const label = (c: string) => LABELS[c] ?? c;

/** /library: ready-made plays anyone can watch, and coaches can add to a playbook. */
export function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Play | null>(null);
  useTitle("Plays and drills");

  const type = params.get("type");
  const set = (changes: Record<string, string | null>, replace = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) v ? next.set(k, v) : next.delete(k);
    setParams(next, { replace, preventScrollReset: true });
  };

  const groups = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = ({ play, focus, level }: LibraryPlay) => {
      const text = `${play.name} ${play.note} ${label(play.category)} ${focus} ${level}`.toLowerCase();
      return words.every((w) => text.includes(w));
    };
    return TABS.filter((t) => !type || t.c === type).map((t) => ({ c: t.c, items: LIBRARY.filter((l) => l.play.category === t.c && matches(l)) })).filter((g) => g.items.length);
  }, [search, type]);

  const shown = groups.flatMap((g) => g.items);
  const index = shown.findIndex((l) => l.play.id === params.get("play"));
  // A shared link opens its play even if the page is filtered to something else.
  const open = shown[index] ?? LIBRARY.find((l) => l.play.id === params.get("play"));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const edit = (play: Play) => {
    writeDraft({ play: { ...play, id: newId() }, bookId: params.get("book"), dirty: true });
    navigate("/draw");
  };

  return (
    <div className={`stack${picked.length ? " lib-has-bar" : ""}`}>
      <section>
        <h1>Plays and drills</h1>
        <p className="meta">Watch any of them. Pick the ones you want, then add them to your playbook and change anything.</p>
        <input className="pl-input lib-search" type="search" placeholder="Search, e.g. zone, layup, beginner" aria-label="Search plays and drills" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="lib-tabs" role="group" aria-label="Type">
          <button type="button" className={`pl-mini${type ? "" : " on"}`} aria-pressed={!type} onClick={() => set({ type: null })}>All {LIBRARY.length}</button>
          {TABS.map((t) => (
            <button key={t.c} type="button" className={`pl-mini${type === t.c ? " on" : ""}`} aria-pressed={type === t.c} onClick={() => set({ type: t.c })}>{label(t.c)} {t.count}</button>
          ))}
        </div>
      </section>

      {!groups.length ? <section className="panel"><p>Nothing matches that. Try a shorter search{type ? ", or choose All" : ""}.</p></section> : null}
      {groups.map((g) => (
        <section key={g.c}>
          <GroupTitle name={label(g.c)} count={g.items.length} />
          <div className="tiles">
            {g.items.map(({ play, level, focus }) => {
              const on = picked.includes(play.id);
              return (
                <PlayTile key={play.id} play={play} detail={`${focus} · ${level}`} on={on} onOpen={() => set({ play: play.id }, false)}>
                  <button type="button" className={`pl-mini${on ? " on" : ""}`} aria-pressed={on} aria-label={`Pick ${play.name}`} onClick={() => toggle(play.id)}>{on ? "✓ Picked" : "+ Pick"}</button>
                </PlayTile>
              );
            })}
          </div>
        </section>
      ))}

      {picked.length ? (
        <div className="lib-bar">
          <strong>{picked.length} picked</strong>
          <button type="button" className="pl-text" onClick={() => setPicked([])}>Clear</button>
          <button type="button" className="pl-btn" onClick={() => setAdding(true)}>Add to playbook</button>
        </div>
      ) : null}

      {open ? (
        <Viewer
          key={open.play.id}
          play={open.play}
          position={`${open.focus} · ${open.level}`}
          onClose={() => set({ play: null })}
          onPrev={index > 0 ? () => set({ play: shown[index - 1].play.id }) : undefined}
          onNext={index >= 0 && index < shown.length - 1 ? () => set({ play: shown[index + 1].play.id }) : undefined}
          onCopy={() => toggle(open.play.id)}
          copyLabel={picked.includes(open.play.id) ? "✓ Picked" : "+ Pick"}
        />
      ) : null}
      {adding ? (
        <AddModal
          plays={LIBRARY.filter((l) => picked.includes(l.play.id)).map((l) => l.play)}
          preferred={params.get("book")}
          onEdit={(play) => {
            setAdding(false);
            if (readDraft()?.dirty) setEditing(play);
            else edit(play);
          }}
          onClose={() => setAdding(false)}
          onAdded={(id) => navigate(`/book?id=${encodeURIComponent(id)}`, { state: { saved: true } })}
        />
      ) : null}
      {editing ? (
        <Confirm title="Replace your unsaved play?" text="You have a drawing that hasn't been saved. Starting this one discards it." action="Discard and continue" onConfirm={() => edit(editing)} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function AddModal({ plays, preferred, onEdit, onClose, onAdded }: {
  plays: Play[]; preferred: string | null; onEdit: (play: Play) => void; onClose: () => void; onAdded: (bookId: string) => void;
}) {
  const coach = useCoach();
  const { books, error: loadError, field, save } = useBookChoice(coach, preferred);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const title = `Add ${plays.length} ${plays.length === 1 ? "play" : "plays"}`;

  if (coach === undefined) return <Modal title={title} onClose={onClose}><p>Loading…</p></Modal>;
  if (!coach) {
    return (
      <Modal title={title} onClose={onClose}>
        <SignInPanel reason="Sign in once to keep these in your own playbook. Your picks will still be here." />
        {plays.length === 1 ? <p className="lib-or">Or <button type="button" className="pl-text" onClick={() => onEdit(plays[0])}>try changing it first</button>, no sign-in needed.</p> : null}
      </Modal>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const copies = plays.map((p) => ({ ...p, id: newId() }));
    try {
      onAdded(await save((b) => {
        const room = LIMITS.plays - b.plays.length;
        if (copies.length > room) throw new Error(`${b.name} has room for ${room} more. A playbook holds ${LIMITS.plays} plays.`);
        return { ...b, plays: [...b.plays, ...copies] };
      }));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      {!books ? <p>{loadError ?? "Loading your playbooks…"}</p> : (
        <form className="pl-form" onSubmit={submit}>
          {field}
          <p className="meta">You get your own copies, so you can rename or change them.</p>
          {error ? <p className="error">{error}</p> : null}
          <button className="pl-btn" disabled={busy}>{busy ? "Adding…" : "Add"}</button>
        </form>
      )}
    </Modal>
  );
}
