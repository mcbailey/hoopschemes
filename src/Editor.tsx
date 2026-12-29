import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ActionMark, BallMark, ConeMark, Court, PlayerMark } from "./Court";
import { alongPath, beatOf, compile, dist, HOOP, isDefender, isMove, nextBeat, orderBeats, pathLength, samplePath, tidy } from "./engine";
import { courtOf, heldBall, orderIn, ordinal } from "./shapes";
import { blankPlay, FORMATIONS, FULL_FORMATIONS } from "./samples";
import { createBook, listBooks, readDraft, savePlay, useCoach, writeDraft, type Draft } from "./store";
import { CATEGORIES, categoryOf, LIMITS, newId, type Action, type ActionType, type Play, type Playbook, type Pt } from "./types";
import { Confirm, Modal, SignInPanel, StepPicture, useFullScreen, useTitle } from "./ui";
import { Viewer } from "./Viewer";

/** Fingers are imprecise: anything within this many feet of a player counts as touching them. */
const REACH = 3.6;
const DRAG_START = 0.8;

const round = (p: Pt): Pt => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });

type MoveType = "cut" | "dribble" | "screen";
type Tool = "move" | MoveType | "pass" | "handoff" | "erase";
const isMoveTool = (t: Tool): t is MoveType => t === "cut" || t === "dribble" || t === "screen";

const TOOLS: { id: Tool | "shot"; label: string; icon: ReactNode }[] = [
  { id: "move", label: "Move", icon: <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /> },
  { id: "cut", label: "Cut", icon: <path d="M4 20L20 4M11 4h9v9" /> },
  { id: "dribble", label: "Dribble", icon: <path d="M2 13q2-6 4 0t4 0 4 0 3-1h5M18 8l4 4-4 4" /> },
  { id: "pass", label: "Pass", icon: <path d="M2 12h4M9 12h4M16 12h5M17 7l5 5-5 5" /> },
  { id: "handoff", label: "Handoff", icon: <path d="M2 12h20M10 6v12M14 6v12" /> },
  { id: "screen", label: "Screen", icon: <path d="M3 12h16M19 5v14" /> },
  { id: "shot", label: "Shoot", icon: <><circle cx="12" cy="12" r="8" /><path d="M12 1v6M12 17v6M1 12h6M17 12h6" /></> },
  { id: "erase", label: "Erase", icon: <path d="M8 20l-5-5L14 4l7 7-9 9zM8.500 9.500l7 7M8 20h13" /> },
];

type Drag =
  | { kind: "draw"; from: string; origin: Pt; at: Pt }
  | { kind: "pass"; from: string; at: Pt }
  | { kind: "move"; id: string; which: "start" | "end" | "cone"; base: Play; origin: Pt; moved: boolean }
  | { kind: "bend"; actionId: string; base: Play }
  | { kind: "tap" };

/** Moves a player at the start or end of a step, by changing whatever put them there. */
function reposition(play: Play, step: number, id: string, which: "start" | "end" | "cone", to: Pt): Play {
  if (which === "cone") return { ...play, cones: (play.cones ?? []).map((c) => (c.id === id ? { id, ...to } : c)) };
  for (let i = which === "end" ? step : step - 1; i >= 0; i--) {
    const actions = play.phases[i].actions;
    const last = actions.map((a) => a.from === id && isMove(a)).lastIndexOf(true);
    if (last < 0) continue;
    const phases = play.phases.map((ph, j) =>
      j === i ? { ...ph, actions: actions.map((a, k) => (k === last ? { ...a, end: to } : a)) } : ph
    );
    return { ...play, phases };
  }
  return { ...play, start: { ...play.start, [id]: to } };
}

function withoutPlayers(play: Play, gone: string[]): Play {
  const start = Object.fromEntries(Object.entries(play.start).filter(([id]) => !gone.includes(id)));
  return { ...play, start, ball: start[play.ball] ? play.ball : Object.keys(start).find((id) => !isDefender(id)) ?? "" };
}

/** Where a new defender goes: between their player and the basket. */
function guardSpot(play: Play, n: string): Pt {
  const p = play.start[n] ?? FORMATIONS[0].start[n];
  const f = Math.min(0.6, 4.5 / (dist(p, HOOP) || 1));
  return round({ x: p.x + (HOOP.x - p.x) * f, y: Math.max(1.5, p.y + (HOOP.y - p.y) * f) });
}

export function Editor() {
  useFullScreen();
  useTitle("Draw a play");
  const navigate = useNavigate();
  const [initial] = useState<Draft>(() => readDraft() ?? { play: blankPlay(), bookId: null });
  const [play, setPlay] = useState(initial.play);
  const [past, setPast] = useState<Play[]>([]);
  const [future, setFuture] = useState<Play[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [tool, setTool] = useState<Tool>("move");
  /** The selected arrow, or the picked player or cone. At most one is set. */
  const [selected, setSelected] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [dialog, setDialog] = useState<"watch" | "save" | "leave" | "add" | null>(null);
  const [dirty, setDirty] = useState(Boolean(initial.dirty));
  const [toast, setToast] = useState<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const { k, maxY } = courtOf(play);
  const full = play.court === "full";
  const clamp = (p: Pt): Pt => ({ x: Math.min(52, Math.max(-2, p.x)), y: Math.min(maxY, Math.max(-3.2, p.y)) });
  const steps = useMemo(() => compile(play), [play]);
  const si = Math.min(stepIndex, steps.length - 1);
  const step = steps[si];
  const actions = play.phases[si].actions;
  const cones = play.cones ?? [];
  const chosen = step.acts.find((t) => t.action.id === selected);
  const empty = play.phases.every((ph) => !ph.actions.length);

  useEffect(() => {
    strip.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [si, steps.length]);

  const show = (next: Play) => {
    setPlay(next);
    setDirty(true);
    writeDraft({ play: next, bookId: initial.bookId, dirty: true });
  };
  /** Applies an edit as one undo step. `before` is the play as it was before a drag began. */
  const commit = (next: Play, before = play) => {
    const { play: clean, dropped } = tidy(next);
    setPast((p) => [...p.slice(-60), before]);
    setFuture([]);
    show(clean);
    if (dropped) setToast(`Also removed ${dropped} ${dropped === 1 ? "arrow" : "arrows"} that no longer fit. Undo brings ${dropped === 1 ? "it" : "them"} back.`);
  };
  const clearPick = () => {
    setSelected(null);
    setPicked(null);
  };
  const undo = () => {
    setFuture((f) => [play, ...f]);
    show(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
    clearPick();
  };
  const redo = () => {
    setPast((p) => [...p, play]);
    show(future[0]);
    setFuture((f) => f.slice(1));
    clearPick();
  };
  const setActions = (next: Action[]) =>
    commit({ ...play, phases: play.phases.map((ph, i) => (i === si ? { ...ph, actions: next } : ph)) });

  const goStep = (i: number) => {
    setStepIndex(i);
    clearPick();
  };
  const addStep = () => {
    const last = play.phases.length - 1;
    if (!play.phases[last].actions.length) {
      goStep(last);
      return setToast("Draw something in this step first.");
    }
    if (last + 1 >= LIMITS.phases) return setToast(`A play can have up to ${LIMITS.phases} steps.`);
    commit({ ...play, phases: [...play.phases, { note: "", actions: [] }] });
    goStep(last + 1);
  };
  const removeStep = () => {
    commit({ ...play, phases: play.phases.filter((_, i) => i !== si) });
    goStep(Math.max(0, si - 1));
  };

  // --- Adding actions ------------------------------------------------------------------------------------------------

  const add = (action: Action) => {
    setActions([...actions, { ...action, beat: nextBeat(actions, action.type) }]);
    setPicked(null);
    setSelected(action.id);
  };

  /** Each player moves once per step, so diagrams stay readable. A second move starts the next step. */
  const addMove = (from: string, wanted: MoveType, to: Pt) => {
    const hasBall = step.endBall === from;
    const type: MoveType = hasBall ? "dribble" : wanted === "dribble" ? "cut" : wanted;
    const action: Action = { id: newId(), type, from, end: round(clamp(to)) };
    const why = type === wanted ? "" : hasBall ? `${from} has the ball, so this is a dribble.` : `${from.toUpperCase()} doesn't have the ball, so this is a cut.`;
    if (!actions.some((a) => a.from === from && isMove(a))) {
      add(action);
      if (why) setToast(why);
      return;
    }
    if (si < play.phases.length - 1) {
      return setToast(`${from.toUpperCase()} already moves in this step. Add this to step ${si + 2}, or erase the first arrow.`);
    }
    if (play.phases.length >= LIMITS.phases) return setToast(`A play can have up to ${LIMITS.phases} steps.`);
    commit({ ...play, phases: [...play.phases, { note: "", actions: [action] }] });
    setStepIndex(si + 1);
    setPicked(null);
    setSelected(action.id);
    setToast(`Started step ${si + 2}. Each player makes one move per step.`);
  };

  const beats = Math.max(1, ...actions.map(beatOf));
  /** Changes when an arrow runs, unless that would have someone use the ball before they get it. */
  const setBeat = (id: string, beat: number) => {
    const reordered = orderBeats(actions.map((a) => (a.id === id ? { ...a, beat } : a)));
    const next = { ...play, phases: play.phases.map((ph, i) => (i === si ? { ...ph, actions: reordered } : ph)) };
    const checked = tidy(next);
    const same = checked.play.phases.every((ph, i) => ph.actions.every((a, j) => a.type === next.phases[i].actions[j]?.type));
    if (checked.dropped || !same) return setToast("That order doesn't work: someone would need the ball before they get it.");
    commit(next);
  };

  const noBall = () => setToast("Nobody has the ball at this point in the play.");
  const shoot = () => {
    if (!step.endBall) return noBall();
    add({ id: newId(), type: "shot", from: step.endBall });
  };
  const chooseTool = (id: Tool | "shot") => {
    if (id === "shot") return shoot();
    if ((id === "pass" || id === "handoff") && !step.endBall) return noBall();
    setTool(id);
    clearPick();
  };

  // --- Players and cones ---------------------------------------------------------------------------------------------

  const togglePlayer = (id: string) => {
    if (play.start[id]) return removePlayer(id);
    const spot = isDefender(id) ? guardSpot(play, id.slice(1)) : FORMATIONS[0].start[id];
    const taken = Object.values(step.endPos).some((p) => dist(p, spot) < 3);
    commit({ ...play, start: { ...play.start, [id]: taken && !isDefender(id) ? { x: 20 + Number(id) * 2, y: 40 } : spot }, ball: play.ball || (isDefender(id) ? "" : id) });
  };
  const removePlayer = (id: string) => {
    commit(withoutPlayers(play, [id]));
    clearPick();
  };
  const defenders = Object.keys(play.start).filter(isDefender);
  const setDefense = (on: boolean) => {
    if (!on) return commit(withoutPlayers(play, defenders));
    const start = { ...play.start };
    for (const n of Object.keys(play.start).filter((id) => !isDefender(id))) start[`x${n}`] ??= guardSpot(play, n);
    commit({ ...play, start });
  };
  const addCone = () => {
    if (cones.length >= LIMITS.cones) return setToast(`A play can have up to ${LIMITS.cones} cones.`);
    const spots = [36, 30, 24].flatMap((y) => [13, 19, 31, 37].map((x) => ({ x, y })));
    const used = [...cones, ...Object.values(step.endPos)];
    const spot = spots.find((s) => used.every((u) => dist(u, s) > 3)) ?? { x: 25, y: 38 };
    commit({ ...play, cones: [...cones, { id: newId(), ...spot }] });
    setTool("move");
  };
  const removeCone = (id: string) => {
    commit({ ...play, cones: cones.filter((c) => c.id !== id) });
    clearPick();
  };
  const setCourt = (toFull: boolean) => {
    if (toFull === full) return;
    if (toFull) return commit({ ...play, court: "full" });
    const { court: _, ...half } = play;
    const spots = [...Object.values(play.start), ...cones, ...play.phases.flatMap((ph) => ph.actions.flatMap((a) => [a.end, a.mid]))];
    const limit = courtOf({}).maxY;
    if (spots.some((p) => p && p.y > limit)) return setToast("Something is still in the far half. Move or remove it first, then switch to half court.");
    commit(half);
  };
  const applyFormation = ({ start, ball }: (typeof FORMATIONS)[number]) =>
    commit({ ...play, start: { ...Object.fromEntries(Object.entries(play.start).filter(([id]) => isDefender(id))), ...start }, ball: ball ?? (play.ball || "1") });

  // --- Touching the court --------------------------------------------------------------------------------------------

  const point = (e: PointerEvent): Pt => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };
  const nearest = (p: Pt, spots: [string, Pt][], reach = REACH * k) => {
    let best: { id: string; d: number } | null = null;
    for (const [id, at] of spots) {
      const d = dist(p, at);
      if (d <= reach && (!best || d < best.d)) best = { id, d };
    }
    return best;
  };
  const order = orderIn(step.acts);
  const starts = Object.entries(step.startPos);
  const ends = Object.entries(step.endPos);
  const moved = ends.filter(([id, p]) => dist(p, step.startPos[id]) > 0.1);
  const coneSpots = cones.map((c): [string, Pt] => [c.id, c]);
  const nearArrow = (p: Pt) => {
    let best: { id: string; d: number } | null = null;
    for (const t of step.acts) {
      const d = Math.min(...t.path.map((q) => dist(p, q)));
      if (d < 2.4 * k && (!best || d < best.d)) best = { id: t.action.id, d };
    }
    return best?.id ?? null;
  };
  const bendPoint = chosen && tool !== "erase" && isMove(chosen.action) ? alongPath(chosen.path, pathLength(chosen.path) / 2) : null;
  const mates = (tool === "pass" || tool === "handoff") && step.endBall ? ends.filter(([id]) => id !== step.endBall && !isDefender(id)) : [];
  /** A receiver can be touched where they start or where they end up. */
  const receiverAt = (p: Pt) => nearest(p, [...mates, ...starts.filter(([id]) => mates.some(([m]) => m === id))])?.id;
  /** Touching a player where they end the step, or where they start it. */
  const moverAt = (p: Pt) => (nearest(p, ends) ?? nearest(p, starts))?.id;

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (drag || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    if (chosen && bendPoint && dist(p, bendPoint) < 2.2 * k) return setDrag({ kind: "bend", actionId: chosen.action.id, base: play });
    if (tool === "move") {
      const start = nearest(p, starts);
      const end = nearest(p, moved);
      const cone = nearest(p, coneSpots, 2.8 * k);
      const best = [start && { ...start, which: "start" as const }, end && { ...end, which: "end" as const }, cone && { ...cone, which: "cone" as const }]
        .filter((h) => h !== null)
        .sort((a, b) => a.d - b.d)[0];
      if (best) return setDrag({ kind: "move", id: best.id, which: best.which, base: play, origin: p, moved: false });
    } else if (isMoveTool(tool)) {
      const id = moverAt(p);
      if (id) return setDrag({ kind: "draw", from: id, origin: p, at: p });
    } else if (step.endBall && (tool === "pass" || tool === "handoff")) {
      return setDrag({ kind: "pass", from: step.endBall, at: p });
    }
    setDrag({ kind: "tap" });
  };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const p = point(e);
    if (drag.kind === "draw" || drag.kind === "pass") setDrag({ ...drag, at: p });
    else if (drag.kind === "bend") {
      const mid = round(clamp(p));
      setPlay({ ...drag.base, phases: drag.base.phases.map((ph, i) => (i === si ? { ...ph, actions: ph.actions.map((a) => (a.id === drag.actionId ? { ...a, mid } : a)) } : ph)) });
    } else if (drag.kind === "move" && (drag.moved || dist(p, drag.origin) > DRAG_START)) {
      setDrag({ ...drag, moved: true });
      setPlay(reposition(drag.base, si, drag.id, drag.which, round(clamp(p))));
    }
  };

  const eraseAt = (p: Pt) => {
    const cone = nearest(p, coneSpots, 2.2 * k);
    if (cone) return removeCone(cone.id);
    const player = nearest(p, starts, 2.3 * k);
    if (player) {
      removePlayer(player.id);
      return setToast(`Removed ${player.id.toUpperCase()} from the whole play. Undo brings them back.`);
    }
    const arrow = nearArrow(p);
    if (arrow) setActions(actions.filter((a) => a.id !== arrow));
  };

  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const p = point(e);
    setDrag(null);
    if (drag.kind === "bend") return play === drag.base ? undefined : commit(play, drag.base);
    if (drag.kind === "move") {
      if (drag.moved) return commit(play, drag.base);
      setSelected(null);
      return setPicked(drag.id);
    }
    if (drag.kind === "pass") {
      const to = receiverAt(p);
      if (to) return add({ id: newId(), type: tool === "handoff" ? "handoff" : "pass", from: drag.from, to });
    } else if (drag.kind === "draw") {
      if (dist(p, drag.origin) > 2.2) return addMove(drag.from, tool as MoveType, p);
      setSelected(null);
      return setPicked(drag.from);
    } else if (tool === "erase") {
      return eraseAt(p);
    } else if (picked && isMoveTool(tool) && step.endPos[picked]) {
      return addMove(picked, tool, p);
    }
    setPicked(null);
    setSelected(nearArrow(p));
  };
  const onCancel = () => {
    if (drag && "base" in drag) setPlay(drag.base);
    setDrag(null);
  };

  // What letting go now would draw.
  let live: Action | null = null;
  let livePath: Pt[] = [];
  if (drag?.kind === "draw" && dist(drag.at, drag.origin) > 2.2 && isMoveTool(tool)) {
    const type = step.endBall === drag.from ? "dribble" : tool === "dribble" ? "cut" : tool;
    live = { id: "live", type, from: drag.from };
    livePath = samplePath(step.endPos[drag.from], clamp(drag.at));
  } else if (drag?.kind === "pass") {
    const to = receiverAt(drag.at);
    const end = to ? step.endPos[to] : drag.at;
    if (dist(end, step.endPos[drag.from]) > 4) {
      live = { id: "live", type: tool === "handoff" ? "handoff" : "pass", from: drag.from, to };
      livePath = samplePath(step.endPos[drag.from], end);
    }
  }

  const hint = {
    move: "Drag players, cones or arrow tips to move them. Tap one for options.",
    cut: "Drag a player to where they cut.",
    dribble: `Drag ${step.endBall ?? "the ball handler"} to where they dribble.`,
    screen: "Drag a player to where they set the screen.",
    pass: `Tap who ${step.endBall ?? "the ball handler"} passes to.`,
    handoff: `Tap who ${step.endBall ?? "the ball handler"} hands off to.`,
    erase: "Tap a player, cone or arrow to remove it.",
  }[tool];

  const pickedCone = cones.find((c) => c.id === picked);
  const switchType = (type: ActionType) => {
    if (chosen) setActions(actions.map((a) => (a.id === chosen.action.id ? { ...a, type } : a)));
  };
  const options: [ActionType, string][] = !chosen ? []
    : chosen.action.to ? [["pass", "Pass"], ["handoff", "Handoff"]]
    : chosen.action.type === "cut" || chosen.action.type === "screen" ? [["cut", "Cut"], ["screen", "Screen"]]
    : [];

  const leave = () => navigate(initial.bookId ? `/book?id=${encodeURIComponent(initial.bookId)}` : "/");
  const close = () => {
    if (dirty) return setDialog("leave");
    writeDraft(null);
    leave();
  };

  const courtSize = (
    <div className="when court-size" role="group" aria-label="Court size">
      <button type="button" aria-pressed={!full} onClick={() => setCourt(false)}>Half</button>
      <button type="button" aria-pressed={full} onClick={() => setCourt(true)}>Full</button>
    </div>
  );
  const addPanel = (
    <div className="add-panel">
      <h3>Court</h3>
      <div className="pl-row">{courtSize}</div>
      <h3>Players <span>tap to add or remove</span></h3>
      <div className="chips">
        {["1", "2", "3", "4", "5"].map((id) => (
          <button type="button" key={id} className="chip-o" aria-pressed={Boolean(play.start[id])} aria-label={`Player ${id}`} onClick={() => togglePlayer(id)}>{id}</button>
        ))}
      </div>
      <h3>Defenders</h3>
      <div className="chips">
        {["x1", "x2", "x3", "x4", "x5"].map((id) => (
          <button type="button" key={id} className="chip-o chip-x" aria-pressed={Boolean(play.start[id])} aria-label={`Defender ${id.toUpperCase()}`} onClick={() => togglePlayer(id)}>{id.toUpperCase()}</button>
        ))}
        <button type="button" className="pl-mini" aria-label={defenders.length ? "Remove all defenders" : "Add all defenders"} onClick={() => setDefense(defenders.length === 0)}>{defenders.length ? "None" : "All"}</button>
      </div>
      <h3>Cones</h3>
      <div className="pl-row">
        <button type="button" className="pl-mini" onClick={addCone}>+ Add cone</button>
        {cones.length ? <button type="button" className="pl-mini pl-mini-danger" onClick={() => { commit({ ...play, cones: [] }); clearPick(); }}>Clear {cones.length}</button> : null}
      </div>
      <h3>Starting spots</h3>
      <div className="pl-row">
        {(full ? [...FULL_FORMATIONS, ...FORMATIONS] : FORMATIONS).map((f) => <button type="button" key={f.name} className="pl-mini" onClick={() => applyFormation(f)}>{f.name}</button>)}
      </div>
    </div>
  );

  return (
    <div className="pl-full pl-editor">
      <header className="pl-bar">
        <button type="button" className="pl-icon" onClick={close} aria-label="Close">✕</button>
        <input
          className="pl-title-input"
          value={play.name}
          maxLength={LIMITS.name}
          placeholder="Name this play"
          aria-label="Play name"
          onChange={(e) => show({ ...play, name: e.target.value })}
        />
        <button type="button" className="pl-btn pl-quiet" disabled={empty} onClick={() => setDialog("watch")}>▶ Watch</button>
        <button type="button" className="pl-btn" onClick={() => (empty && !cones.length ? setToast("Draw something first.") : setDialog("save"))}>Save</button>
      </header>

      <div className="strip" ref={strip} role="group" aria-label="Steps">
        {steps.map((_, i) => (
          <button type="button" key={i} className="strip-step" aria-label={`Step ${i + 1}`} aria-current={i === si ? "step" : undefined} onClick={() => goStep(i)}>
            <StepPicture play={play} index={i} />
            <b>{i + 1}</b>
            <span>{play.phases[i].note}</span>
          </button>
        ))}
        <button type="button" className="strip-add" onClick={addStep}>+ Next step</button>
        {steps.length > 1 ? <button type="button" className="strip-del" onClick={removeStep}>Delete step {si + 1}</button> : null}
      </div>

      <div className="tools" role="toolbar" aria-label="Drawing tools">
        {TOOLS.map((t) => (
          <button type="button" key={t.id} aria-pressed={t.id === "shot" ? undefined : tool === t.id} onClick={() => chooseTool(t.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{t.icon}</svg>
            {t.label}
          </button>
        ))}
      </div>

      <div className={`pl-court-area tool-${tool}`}>
        <Court
          play={play}
          svgRef={svg}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onCancel}
          role="application"
          aria-label={`Court. ${hint}`}
        >
          {cones.map((c) => <ConeMark key={c.id} at={c} ring={c.id === picked} />)}
          {step.acts.map((t) => <ActionMark key={t.action.id} timed={t} selected={t.action.id === selected} order={order(t)} />)}
          {mates.map(([id, p]) => <circle key={id} cx={p.x} cy={p.y} r={3 * k} className={`pl-target${live?.to === id ? " on" : ""}`} />)}
          {live ? <ActionMark timed={{ action: live, path: livePath, t0: 0, t1: 1 }} selected /> : null}
          {starts.map(([id, p]) => <PlayerMark key={id} id={id} at={p} ring={id === picked || (drag?.kind === "draw" && drag.from === id)} />)}
          {moved.map(([id, p]) => <PlayerMark key={`end-${id}`} id={id} at={p} ghost />)}
          {step.endBall && step.endPos[step.endBall] ? <BallMark at={heldBall(step.endPos[step.endBall], k)} /> : null}
          {bendPoint && !live ? <circle cx={bendPoint.x} cy={bendPoint.y} r={1.1 * k} className="pl-bend" /> : null}
        </Court>
      </div>

      <div className="context">
        {chosen ? (
          <>
            <span className="context-label">{chosen.action.from.toUpperCase()}</span>
            {options.map(([id, label]) => (
              <button type="button" key={id} className={`pl-mini${id === chosen.action.type ? " on" : ""}`} onClick={() => switchType(id)}>{label}</button>
            ))}
            {actions.length > 1 ? (
              <div className="when" role="group" aria-label="When this happens in the step">
                {Array.from({ length: Math.min(actions.length, beats + 1) }, (_, i) => i + 1).map((n) => (
                  <button type="button" key={n} aria-pressed={beatOf(chosen.action) === n} onClick={() => setBeat(chosen.action.id, n)}>{ordinal(n)}</button>
                ))}
              </div>
            ) : null}
            <button type="button" className="pl-mini pl-mini-danger" onClick={() => { setActions(actions.filter((a) => a.id !== chosen.action.id)); clearPick(); }}>Delete</button>
            <span className="tip">{actions.length > 1 ? "Same number = same time" : bendPoint ? "Drag dot to curve" : ""}</span>
          </>
        ) : tool === "move" && pickedCone ? (
          <>
            <span className="tip">Cone</span>
            <button type="button" className="pl-mini pl-mini-danger" onClick={() => removeCone(pickedCone.id)}>Remove</button>
          </>
        ) : tool === "move" && picked && play.start[picked] ? (
          <>
            <span className="context-label">{picked.toUpperCase()}</span>
            {isDefender(picked) ? null : play.ball === picked ? <span className="tip">Starts with the ball</span> : (
              <button type="button" className="pl-mini" onClick={() => { commit({ ...play, ball: picked }); setPicked(null); }}>Start with ball</button>
            )}
            <button type="button" className="pl-mini pl-mini-danger" onClick={() => removePlayer(picked)}>Remove</button>
          </>
        ) : (
          <>
            {empty ? courtSize : null}
            <span className="tip">{picked && isMoveTool(tool) ? `Now tap where ${picked.toUpperCase()} goes.` : hint}</span>
          </>
        )}
      </div>

      <div className="editor-foot">
        <button type="button" className="pl-icon" aria-label="Undo" disabled={!past.length} onClick={undo}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3" /></svg>
        </button>
        <button type="button" className="pl-icon" aria-label="Redo" disabled={!future.length} onClick={redo}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l5 5-5 5M20 11H10a5 5 0 0 0 0 10h3" /></svg>
        </button>
        <input
          className="pl-input"
          value={play.phases[si].note}
          maxLength={LIMITS.note}
          placeholder={`Note for step ${si + 1}`}
          aria-label={`Note for step ${si + 1}`}
          onChange={(e) => show({ ...play, phases: play.phases.map((ph, i) => (i === si ? { ...ph, note: e.target.value } : ph)) })}
        />
        <button type="button" className="pl-btn open-add" onClick={() => setDialog("add")}>+ Add</button>
      </div>

      <aside className="editor-side" aria-label="Add to the court">{addPanel}</aside>

      {toast ? <div className="pl-toast" role="status">{toast}</div> : null}
      {dialog === "add" ? <Modal sheet title="On the court" onClose={() => setDialog(null)}>{addPanel}</Modal> : null}
      {dialog === "watch" ? <Viewer preview play={play} position="Preview" onClose={() => setDialog(null)} /> : null}
      {dialog === "leave" ? (
        <Confirm
          title="Leave without saving?"
          text="Your drawing stays on this device as a draft, so you can come back to it from the home page."
          action="Leave"
          onConfirm={leave}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "save" ? (
        <SaveModal
          play={play}
          bookId={initial.bookId}
          onClose={() => setDialog(null)}
          onSaved={(id) => {
            writeDraft(null);
            navigate(`/book?id=${encodeURIComponent(id)}`, { replace: true, state: { saved: true } });
          }}
        />
      ) : null}
    </div>
  );
}

function SaveModal({ play, bookId, onClose, onSaved }: { play: Play; bookId: string | null; onClose: () => void; onSaved: (bookId: string) => void }) {
  const coach = useCoach();
  const [books, setBooks] = useState<Playbook[] | null>(null);
  const [target, setTarget] = useState("");
  const [newName, setNewName] = useState("");
  const [name, setName] = useState(play.name);
  const [category, setCategory] = useState(categoryOf(play));
  const [note, setNote] = useState(play.note);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!coach) return;
    listBooks(coach.uid)
      .then((list) => {
        setBooks(list);
        setTarget(list.some((b) => b.id === bookId) ? bookId! : list[0]?.id ?? "new");
      })
      .catch((e: Error) => setError(e.message));
  }, [coach, bookId]);

  if (coach === undefined) return <Modal title="Save play" onClose={onClose}><p>Loading…</p></Modal>;
  if (!coach) {
    return (
      <Modal title="Save your play" onClose={onClose}>
        <SignInPanel reason="Sign in once so your plays are on every device. Parents and players never need to." />
      </Modal>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const finished = { ...play, name: name.trim(), category, note: note.trim() };
      if (target === "new") {
        const id = newId();
        await createBook({ id, owner: coach.uid, name: newName.trim(), plays: [finished], updatedAt: "" });
        onSaved(id);
      } else {
        await savePlay(target, finished);
        onSaved(target);
      }
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Save play" onClose={onClose}>
      {!books ? <p>{error ?? "Loading your playbooks…"}</p> : (
        <form className="pl-form" onSubmit={submit}>
          <label>Play name
            <input className="pl-input" required pattern=".*\S.*" maxLength={LIMITS.name} value={name} placeholder="e.g. Blue" onChange={(e) => setName(e.target.value)} />
          </label>
          <label>Type
            <select className="pl-input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Coaching note (optional)
            <textarea className="pl-input" rows={2} maxLength={LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label>Playbook
            <select className="pl-input" value={target} onChange={(e) => setTarget(e.target.value)}>
              {books.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              {books.length < LIMITS.books ? <option value="new">New playbook…</option> : null}
            </select>
          </label>
          {target === "new" ? (
            <label>Playbook name
              <input className="pl-input" required pattern=".*\S.*" maxLength={LIMITS.name} value={newName} placeholder="e.g. Natick 6th Girls" onChange={(e) => setNewName(e.target.value)} />
            </label>
          ) : null}
          <p className="meta">Anyone with the link can view a playbook, so leave out kids' names.</p>
          {error ? <p className="error">{error}</p> : null}
          <button className="pl-btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </form>
      )}
    </Modal>
  );
}
