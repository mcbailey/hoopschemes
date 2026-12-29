import { useEffect, useRef, useState } from "react";
import type { Play, Playbook } from "./types";
import { Modal } from "./ui";

type Job = { signal: AbortSignal; onProgress: (done: number) => void };
type Choice = { kind: "gif" | "pdf"; label: string; detail: string; make: (job: Job) => Promise<Blob> };
type State =
  | { stage: "choose"; error?: string }
  | { stage: "working"; choice: Choice; progress: number }
  | { stage: "ready"; choice: Choice; file: File; url: string };

/** Offers some kinds of file, then makes the chosen one on this device. Nothing is uploaded. */
function FileModal({ title, name, choices, onClose }: { title: string; name: string; choices: Choice[]; onClose: () => void }) {
  const [state, setState] = useState<State>({ stage: "choose" });
  const job = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  useEffect(() => () => {
    job.current?.abort();
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  const make = async (choice: Choice) => {
    const { signal } = (job.current = new AbortController());
    setState({ stage: "working", choice, progress: 0 });
    try {
      const blob = await choice.make({ signal, onProgress: (progress) => { if (!signal.aborted) setState({ stage: "working", choice, progress }); } });
      if (signal.aborted) return;
      const base = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "play";
      const file = new File([blob], `${base}.${choice.kind}`, { type: blob.type });
      url.current = URL.createObjectURL(file);
      setState({ stage: "ready", choice, file, url: url.current });
    } catch {
      if (!signal.aborted) setState({ stage: "choose", error: "That didn't work. Please try again." });
    }
  };

  if (state.stage === "working") {
    return (
      <Modal title={state.choice.kind === "gif" ? "Making your GIF" : "Making your PDF"} onClose={onClose}>
        <progress className="export-bar" value={state.progress} max={1} />
        <p className="meta">Keep this open. It only takes a moment.</p>
      </Modal>
    );
  }
  if (state.stage === "ready") {
    const { file, url: href, choice: { kind } } = state;
    const canShare = Boolean(navigator.canShare?.({ files: [file] }));
    return (
      <Modal title={kind === "gif" ? "GIF ready" : "PDF ready"} onClose={onClose}>
        {kind === "gif" ? <img className="export-preview" src={href} alt={`${name}, animated`} /> : null}
        <p className="meta">{file.name} · {file.size > 1e6 ? `${(file.size / 1e6).toFixed(1)} MB` : `${Math.ceil(file.size / 1000)} KB`}</p>
        <div className="pl-row">
          {kind === "pdf" ? <a className="pl-btn" href={href} target="_blank" rel="noreferrer">Open to print</a> : null}
          {canShare ? <button type="button" className={`pl-btn${kind === "pdf" ? " pl-quiet" : ""}`} onClick={() => navigator.share({ files: [file] }).catch(() => undefined)}>Text or share</button> : null}
          <a className={`pl-btn${canShare || kind === "pdf" ? " pl-quiet" : ""}`} href={href} download={file.name}>Save file</a>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title={title} onClose={onClose}>
      {state.error ? <p className="error">{state.error}</p> : null}
      <div className="export-choices">
        {choices.map((c) => <button key={c.label} type="button" onClick={() => make(c)}><strong>{c.label}</strong><span>{c.detail}</span></button>)}
      </div>
    </Modal>
  );
}

export function ExportModal({ play, mirror, onClose }: { play: Play; mirror: boolean; onClose: () => void }) {
  return (
    <FileModal title="Export play" name={play.name || "Play"} onClose={onClose} choices={[
      { kind: "gif", label: "Animated GIF", detail: "The play in motion. Good for texts and group chats.", make: async (job) => (await import("./gif")).makeGif(play, { mirror, ...job }) },
      { kind: "pdf", label: "PDF of the steps", detail: "Numbered diagrams with notes. Good for printing.", make: async (job) => (await import("./pdf")).makePdf([play], { mirror, ...job }) },
    ]} />
  );
}

/** The whole playbook as a handout. */
export function PrintModal({ book, onClose }: { book: Playbook; onClose: () => void }) {
  const make = (compact: boolean) => async (job: Job) => (await import("./pdf")).makePdf(book.plays, { cover: book.name, compact, ...job });
  return (
    <FileModal title="Print playbook" name={book.name} onClose={onClose} choices={[
      { kind: "pdf", label: "Large diagrams", detail: "Easiest to read. Good for a binder.", make: make(false) },
      { kind: "pdf", label: "Save paper", detail: "Smaller diagrams, with more plays on each page.", make: make(true) },
    ]} />
  );
}
