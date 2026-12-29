import { useEffect, useRef, useState } from "react";
import type { Play } from "./types";
import { Modal } from "./ui";

type Kind = "gif" | "pdf";
type State =
  | { stage: "choose"; error?: string }
  | { stage: "working"; kind: Kind; progress: number }
  | { stage: "ready"; kind: Kind; file: File; url: string };

/** Turns a play into a file on this device. Nothing is uploaded. */
export function ExportModal({ play, mirror, onClose }: { play: Play; mirror: boolean; onClose: () => void }) {
  const [state, setState] = useState<State>({ stage: "choose" });
  const job = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  useEffect(() => () => {
    job.current?.abort();
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  const make = async (kind: Kind) => {
    const { signal } = (job.current = new AbortController());
    setState({ stage: "working", kind, progress: 0 });
    try {
      const blob = kind === "gif"
        ? await (await import("./gif")).makeGif(play, { mirror, signal, onProgress: (progress) => setState({ stage: "working", kind, progress }) })
        : await (await import("./pdf")).makePdf(play, { mirror, signal });
      if (signal.aborted) return;
      const name = (play.name || "play").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "play";
      const file = new File([blob], `${name}.${kind}`, { type: blob.type });
      url.current = URL.createObjectURL(file);
      setState({ stage: "ready", kind, file, url: url.current });
    } catch {
      if (!signal.aborted) setState({ stage: "choose", error: "That didn't work. Please try again." });
    }
  };

  if (state.stage === "working") {
    return (
      <Modal title={state.kind === "gif" ? "Making your GIF" : "Making your PDF"} onClose={onClose}>
        <progress className="export-bar" value={state.kind === "gif" ? state.progress : undefined} max={1} />
        <p className="meta">Keep this open. It only takes a moment.</p>
      </Modal>
    );
  }
  if (state.stage === "ready") {
    const { file, url: href, kind } = state;
    const canShare = Boolean(navigator.canShare?.({ files: [file] }));
    return (
      <Modal title={kind === "gif" ? "GIF ready" : "PDF ready"} onClose={onClose}>
        {kind === "gif" ? <img className="export-preview" src={href} alt={`${play.name || "Play"}, animated`} /> : null}
        <p className="meta">{file.name} · {file.size > 1e6 ? `${(file.size / 1e6).toFixed(1)} MB` : `${Math.ceil(file.size / 1000)} KB`}</p>
        <div className="pl-row">
          {canShare ? <button type="button" className="pl-btn" onClick={() => navigator.share({ files: [file] }).catch(() => undefined)}>Text or share</button> : null}
          <a className={`pl-btn${canShare ? " pl-quiet" : ""}`} href={href} download={file.name}>Save file</a>
          {kind === "pdf" ? <a className="pl-btn pl-quiet" href={href} target="_blank" rel="noreferrer">Open</a> : null}
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Export play" onClose={onClose}>
      {state.error ? <p className="error">{state.error}</p> : null}
      <div className="export-choices">
        <button type="button" onClick={() => make("gif")}><strong>Animated GIF</strong><span>The play in motion. Good for texts and group chats.</span></button>
        <button type="button" onClick={() => make("pdf")}><strong>PDF of the steps</strong><span>Numbered diagrams with notes. Good for printing.</span></button>
      </div>
    </Modal>
  );
}
