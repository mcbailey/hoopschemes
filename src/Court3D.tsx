import { useEffect, useRef, useState } from "react";
import { loadFonts } from "./draw";
import { isDefender, type Step } from "./engine";
import { Stage, type View } from "./stage3d";
import type { Play } from "./types";

/** The 3D court. Loaded only when someone picks 3D, because the 3D library is large. */
export default function Court3D({ play, mirror, step, t, label, onTap }: {
  play: Play; mirror: boolean; step: Step; t: number; label: string; onTap: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const latest = useRef({ step, t });
  const press = useRef<{ x: number; y: number } | null>(null);
  const [view, setView] = useState<View>("coach");
  const viewNow = useRef(view);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    let resized: ResizeObserver | undefined;
    void loadFonts().then(() => {
      if (gone || !host.current) return;
      try {
        const s = new Stage(host.current, play, mirror);
        stage.current = s;
        s.setView(viewNow.current);
        s.show(latest.current);
        resized = new ResizeObserver(() => s.resize());
        resized.observe(host.current);
      } catch {
        setFailed(true);
      }
    });
    return () => {
      gone = true;
      resized?.disconnect();
      stage.current?.dispose();
      stage.current = null;
    };
  }, [play, mirror]);

  useEffect(() => {
    latest.current = { step, t };
    stage.current?.show(latest.current);
  }, [step, t]);

  const pick = (v: View) => {
    viewNow.current = v;
    setView(v);
    stage.current?.setView(v);
  };
  const following = typeof view === "object" ? view.player : null;

  if (failed) return <p className="stage-msg">This browser can't show 3D. Animate and Steps still work.</p>;
  return (
    <>
      <div
        ref={host}
        className="stage"
        role="img"
        aria-label={label}
        onPointerDown={(e) => { press.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => {
          const p = press.current;
          press.current = null;
          if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) return;
          const id = stage.current?.pick(e.clientX, e.clientY);
          if (id && id !== following) pick({ player: id });
          else onTap();
        }}
      />
      <div className="stage-views" role="group" aria-label="Camera">
        <button type="button" aria-pressed={view === "coach"} onClick={() => pick("coach")}>Behind</button>
        <button type="button" aria-pressed={view === "side"} onClick={() => pick("side")}>Sideline</button>
        <span>Follow</span>
        {Object.keys(play.start).sort().map((id) => (
          <button key={id} type="button" className={`stage-id${isDefender(id) ? " x" : ""}`} aria-label={`Follow ${id.toUpperCase()}`} aria-pressed={following === id} onClick={() => pick({ player: id })}>{id.toUpperCase()}</button>
        ))}
      </div>
    </>
  );
}
