import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActionMark, BallMark, ConeMark, Court, PlayerMark } from "./Court";
import { compile } from "./engine";
import { courtOf, heldBall, orderIn } from "./shapes";
import { LOCAL, signIn } from "./store";
import type { Play } from "./types";

export function useTitle(title: string): void {
  useEffect(() => {
    document.title = title === "HoopSchemes" ? "HoopSchemes: draw, share and run your plays" : `${title} | HoopSchemes`;
  }, [title]);
}

/** `sheet` sits at the bottom and leaves the court visible above it. */
export function Modal({ title, onClose, children, sheet }: { title: string; onClose: () => void; children: ReactNode; sheet?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`pl-modal${sheet ? " pl-sheet" : ""}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="pl-modal-body">
        <div className="pl-modal-head">
          <h2>{title}</h2>
          <button type="button" className="pl-icon" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Confirm({ title, text, action, onConfirm, onClose }: {
  title: string; text: string; action: string; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <p>{text}</p>
      <div className="pl-row">
        <button type="button" className="pl-btn pl-danger" onClick={onConfirm}>{action}</button>
        <button type="button" className="pl-btn pl-quiet" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}

export function SignInPanel({ reason }: { reason: string }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <p>{reason}</p>
      {error ? <p className="error">{error}</p> : null}
      <button
        type="button"
        className="pl-btn pl-google"
        onClick={() => {
          setError(null);
          signIn().catch((e: Error) => setError(e.message));
        }}
      >
        <span aria-hidden="true">G</span> Continue with Google
      </button>
      {LOCAL ? <p className="pl-demo">Local preview: this is a pretend sign-in. Google isn't contacted.</p> : null}
    </>
  );
}

export const playbookUrl = (id: string, play?: string) =>
  `${window.location.origin}/playbook?id=${encodeURIComponent(id)}${play ? `&play=${encodeURIComponent(play)}` : ""}`;

export function ShareModal({ title, text, url, onClose }: { title: string; text: string; url: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard access needs https or localhost; select the text and use the older command instead.
      input.current?.select();
      if (!document.execCommand("copy")) return;
    }
    setCopied(true);
  };
  return (
    <Modal title={title} onClose={onClose}>
      <p>{text}</p>
      <input ref={input} className="pl-input" readOnly value={url} aria-label="Link" onFocus={(e) => e.target.select()} />
      <div className="pl-row">
        {"share" in navigator ? (
          <button type="button" className="pl-btn" onClick={() => navigator.share({ title, url }).catch(() => undefined)}>
            Text or share
          </button>
        ) : null}
        <button type="button" className={`pl-btn${"share" in navigator ? " pl-quiet" : ""}`} onClick={copy}>
          {copied ? "Copied ✓" : "Copy link"}
        </button>
      </div>
      {window.location.hostname === "localhost" ? (
        <p className="pl-demo">Local preview: this link only opens on this computer.</p>
      ) : null}
    </Modal>
  );
}

/** Still diagram of one step: where players start it, and what they do. */
export function StepPicture({ play, index = 0, mirror = false }: { play: Play; index?: number; mirror?: boolean }) {
  const steps = useMemo(() => compile(play), [play]);
  const step = steps[Math.min(index, steps.length - 1)];
  const order = orderIn(step.acts);
  return (
    <Court play={play} mirror={mirror} aria-hidden="true">
      {(play.cones ?? []).map((c) => <ConeMark key={c.id} at={c} />)}
      {step.acts.map((t) => <ActionMark key={t.action.id} timed={t} order={order(t)} mirror={mirror} />)}
      {Object.entries(step.startPos).map(([id, p]) => <PlayerMark key={id} id={id} at={p} mirror={mirror} />)}
      {step.startBall && step.startPos[step.startBall] ? <BallMark at={heldBall(step.startPos[step.startBall], courtOf(play).k)} /> : null}
    </Court>
  );
}

/** A play in a list. The picture and name open it; `children` are its buttons underneath. */
export function PlayTile({ play, detail, onOpen, on, children }: { play: Play; detail?: string; onOpen: () => void; on?: boolean; children?: ReactNode }) {
  return (
    <div className={`tile${on ? " tile-on" : ""}`}>
      <button type="button" className="tile-open" onClick={onOpen}>
        <span className="tile-picture">
          <StepPicture play={play} />
          <svg className="tile-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
        </span>
        <span className="tile-text">
          <strong>{play.name}</strong>
          <span>{detail ?? `${play.phases.length} ${play.phases.length === 1 ? "step" : "steps"}`}</span>
          {play.note ? <span className="tile-note">{play.note}</span> : null}
        </span>
      </button>
      {children ? <div className="tile-actions">{children}</div> : null}
    </div>
  );
}

export function GroupTitle({ name, count }: { name: string; count: number }) {
  return <h2 className="pl-group">{name} <span>{count}</span></h2>;
}

/** The viewer can open on top of the editor, so count them. */
let fullScreens = 0;

/** Stops the page behind a full-screen view from scrolling. */
export function useFullScreen(): void {
  useEffect(() => {
    fullScreens += 1;
    document.documentElement.classList.add("pl-locked");
    return () => {
      fullScreens -= 1;
      if (!fullScreens) document.documentElement.classList.remove("pl-locked");
    };
  }, []);
}
