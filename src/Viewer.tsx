import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ActionMark, BallMark, ConeMark, Court, PlayerMark } from "./Court";
import { compile, stateAt } from "./engine";
import { ExportModal } from "./ExportModal";
import { courtOf, heldBall } from "./shapes";
import { useViewMode, type ViewMode } from "./store";
import type { Play } from "./types";
import { StepPicture, useFullScreen } from "./ui";

const HOLD = 0.7;
const No3D = () => <p className="stage-msg">3D didn't load. Check your connection, then reload the page. Animate and Steps still work.</p>;
const Court3D = lazy(() => import("./Court3D").catch(() => ({ default: No3D })));
/** Stays on from play to play, but not after a reload, in case a phone struggles with it. */
let last3D = false;

type Props = {
  play: Play;
  onClose: () => void;
  position?: string;
  onPrev?: () => void;
  onNext?: () => void;
  onCopy?: () => void;
  /** Replaces "Copy & edit". */
  copyLabel?: string;
  /** The editor's Watch button always animates and leaves the remembered view alone. */
  preview?: boolean;
};

/** Full-screen play, animated or as a page of step diagrams. Give it key={play.id} so each play starts fresh. */
export function Viewer({ play, onClose, position, onPrev, onNext, onCopy, copyLabel, preview }: Props) {
  useFullScreen();
  const remembered = useViewMode();
  const local = useState<ViewMode>("animate");
  const [mode, setMode] = preview ? local : remembered;
  const [solid, setSolid] = useState(last3D);
  const show = (next: ViewMode, in3D = false) => {
    last3D = in3D;
    setSolid(in3D);
    setMode(next);
  };
  const [mirror, setMirror] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [startAt, setStartAt] = useState<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className={`pl-full pl-viewer pl-viewer-${mode}`} role="dialog" aria-modal="true" aria-label={play.name || "Play"}>
      <header className="pl-bar">
        <button type="button" className="pl-icon" onClick={onClose} aria-label="Close">✕</button>
        <div className="pl-bar-title">
          <strong>{play.name || "Untitled play"}</strong>
          {position ? <span>{position}</span> : null}
        </div>
        <div className="pl-switch" role="group" aria-label="View">
          <button type="button" aria-pressed={mode === "animate" && !solid} onClick={() => { setStartAt(null); show("animate"); }}>Animate</button>
          <button type="button" aria-label="3D (experimental)" aria-pressed={mode === "animate" && solid} onClick={() => { setStartAt(null); show("animate", true); }}>3D</button>
          <button type="button" aria-pressed={mode === "steps"} onClick={() => show("steps", solid)}>Steps</button>
        </div>
      </header>

      {mode === "steps" ? (
        <div className="pl-sheets">
          {play.note ? <p className="pl-sheets-note">{play.note}</p> : null}
          <ol className="pl-sheets-grid">
            {play.phases.map((ph, i) => (
              <li key={i}>
                <button type="button" aria-label={`Animate step ${i + 1}`} onClick={() => { setStartAt(i); setMode("animate"); }}>
                  <StepPicture play={play} index={i} mirror={mirror} />
                </button>
                <p><b>{i + 1}</b><span>{ph.note}</span></p>
              </li>
            ))}
          </ol>
          <div className="pl-row pl-sheets-row">
            <button type="button" className={`pl-mini${mirror ? " on" : ""}`} aria-pressed={mirror} onClick={() => setMirror(!mirror)}>Flip sides</button>
            <button type="button" className="pl-mini" onClick={() => setExporting(true)}>Export</button>
            {onCopy ? <button type="button" className="pl-mini" onClick={onCopy}>{copyLabel ?? "Copy & edit"}</button> : null}
          </div>
          <Between onPrev={onPrev} onNext={onNext} />
        </div>
      ) : (
        <Animation play={play} solid={solid} mirror={mirror} setMirror={setMirror} startAt={startAt} onPrev={onPrev} onNext={onNext} onCopy={onCopy} copyLabel={copyLabel} onExport={() => setExporting(true)} />
      )}
      {exporting ? <ExportModal play={play} mirror={mirror} onClose={() => setExporting(false)} /> : null}
    </div>
  );
}

function Between({ onPrev, onNext, onCopy, copyLabel, onExport }: Pick<Props, "onPrev" | "onNext" | "onCopy" | "copyLabel"> & { onExport?: () => void }) {
  if (!onPrev && !onNext && !onCopy && !onExport) return null;
  const paged = onPrev || onNext;
  return (
    <div className="pl-between">
      {paged ? <button type="button" onClick={onPrev} disabled={!onPrev}>← Previous</button> : null}
      {onCopy ? <button type="button" onClick={onCopy}>{copyLabel ?? "Copy & edit"}</button> : null}
      {onExport ? <button type="button" onClick={onExport}>Export</button> : null}
      {paged ? <button type="button" onClick={onNext} disabled={!onNext}>Next play →</button> : null}
    </div>
  );
}

function Animation({ play, solid, mirror, setMirror, startAt, onPrev, onNext, onCopy, copyLabel, onExport }: Pick<Props, "play" | "onPrev" | "onNext" | "onCopy" | "copyLabel"> & {
  solid: boolean; mirror: boolean; setMirror: (m: boolean) => void; startAt: number | null; onExport: () => void;
}) {
  const steps = useMemo(() => compile(play), [play]);
  const [at, setAt] = useState({ step: startAt ?? 0, t: 0 });
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  /** Set while showing a single step; playback stops at its end. */
  const single = useRef(startAt !== null);
  const now = useRef(at);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const go = (step: number, t: number) => {
    now.current = { step, t };
    setAt(now.current);
  };

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(time) {
      const dt = Math.min(0.1, Math.max(0, time - last) / 1000) * (slow ? 0.5 : 1);
      last = time;
      let { step, t } = now.current;
      t += dt;
      const end = steps[step].dur;
      if (t >= end && (single.current || step === steps.length - 1)) {
        go(step, end);
        setPlaying(false);
        return;
      }
      if (t >= end + HOLD) {
        step += 1;
        t = 0;
      }
      go(step, t);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, slow, steps]);

  const finished = at.step === steps.length - 1 && at.t >= steps[at.step].dur;
  const toggle = () => {
    if (playing) return setPlaying(false);
    if (finished) go(0, 0);
    else if (at.t >= steps[at.step].dur) go(at.step + 1, 0);
    single.current = false;
    setPlaying(true);
  };
  const showStep = (i: number) => {
    single.current = true;
    go(i, 0);
    setPlaying(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowRight" && at.step < steps.length - 1) showStep(at.step + 1);
      else if (e.key === "ArrowLeft") showStep(Math.max(0, at.step - 1));
      else if (e.key === " " && !(e.target as HTMLElement).closest("button")) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const step = steps[at.step];
  const state = stateAt(step, at.t);
  const ball = state.holder ? heldBall(state.pos[state.holder], courtOf(play).k) : state.ball;
  const note = play.phases[at.step].note;

  const label = `Step ${at.step + 1}. ${note}`;

  return (
    <>
      {solid ? (
        <div className="pl-court-area is-3d">
          <span className="stage-tag">Experimental</span>
          <Suspense fallback={<p className="stage-msg">Loading 3D…</p>}>
            <Court3D play={play} mirror={mirror} step={step} t={at.t} label={label} onTap={toggle} />
          </Suspense>
        </div>
      ) : <div
        className="pl-court-area"
        onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY }; }}
        onPointerCancel={() => { swipe.current = null; }}
        onPointerUp={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? onNext : onPrev)?.();
          else if (Math.hypot(dx, dy) < 10) toggle();
        }}
      >
        <Court play={play} mirror={mirror} role="img" aria-label={label}>
          {(play.cones ?? []).map((c) => <ConeMark key={c.id} at={c} />)}
          {step.acts.map((t) => <ActionMark key={t.action.id} timed={t} faded={at.t >= t.t1} />)}
          {Object.entries(state.pos).map(([id, p]) => <PlayerMark key={id} id={id} at={p} mirror={mirror} />)}
          {ball ? <BallMark at={ball} /> : null}
        </Court>
      </div>}

      <div className="pl-below">
        <div className="pl-segments">
          {steps.map((s, i) => (
            <button key={i} type="button" onClick={() => showStep(i)} aria-label={`Show step ${i + 1}`} aria-current={i === at.step ? "step" : undefined}>
              <i style={{ width: `${i < at.step ? 100 : i > at.step ? 0 : Math.min(100, (at.t / s.dur) * 100)}%` }} />
            </button>
          ))}
        </div>
        <p className="pl-note">
          <strong>Step {at.step + 1} of {steps.length}</strong>
          {note || (at.step === 0 ? play.note : "")}
        </p>
        <div className="pl-controls">
          <button type="button" className={`pl-side${slow ? " on" : ""}`} aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow</button>
          <button type="button" className="pl-skip" aria-label="Previous step" onClick={() => showStep(Math.max(0, at.step - 1))}>‹</button>
          <button type="button" className="pl-play" aria-label={playing ? "Pause" : finished ? "Replay" : "Play"} onClick={toggle}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : finished ? (
                <path d="M12 5V1.5L6.5 6 12 10.500V7.500a5 5 0 1 1-5 5H4.500A7.500 7.500 0 1 0 12 5z" />
              ) : <path d="M8 4.500v15l12-7.500z" />}
            </svg>
          </button>
          <button type="button" className="pl-skip" aria-label="Next step" disabled={at.step === steps.length - 1} onClick={() => showStep(at.step + 1)}>›</button>
          <button type="button" className={`pl-side${mirror ? " on" : ""}`} aria-pressed={mirror} onClick={() => setMirror(!mirror)}>Flip</button>
        </div>
        <Between onPrev={onPrev} onNext={onNext} onCopy={onCopy} copyLabel={copyLabel} onExport={onExport} />
      </div>
    </>
  );
}
