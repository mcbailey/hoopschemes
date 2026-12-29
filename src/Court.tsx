import { createContext, useContext, type CSSProperties, type ReactNode, type Ref, type SVGProps } from "react";
import { isDefender, type Timed } from "./engine";
import { actionShape, ballDash, courtOf, END_LINES, LANE_ARC, LANE_DASH, ordinal, tagSpot } from "./shapes";
import type { Play, Pt } from "./types";

/** How much bigger to draw players and arrows than on a half court. */
const Scale = createContext(1);

function End() {
  return (
    <>
      <rect x={19} y={0} width={12} height={19} className="court-lane" />
      <g className="court-lines">
        {END_LINES.map((l) => <path key={l} d={l} />)}
        <path d={LANE_ARC} strokeDasharray={LANE_DASH.join(" ")} />
      </g>
      <g className="court-hoop">
        <path d="M22 4H28" />
        <circle cx={25} cy={5.25} r={0.95} />
      </g>
    </>
  );
}

/** The play's court, half or full, attacking the basket at the top. `mirror` flips left and right; numbers stay readable. */
export function Court({
  play,
  mirror = false,
  children,
  svgRef,
  ...rest
}: { play: Pick<Play, "court">; mirror?: boolean; children?: ReactNode; svgRef?: Ref<SVGSVGElement> } & SVGProps<SVGSVGElement>) {
  const { view, floor, outline, k } = courtOf(play);
  const full = play.court === "full";
  return (
    <svg ref={svgRef} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className={`court${full ? " court-full" : ""}`} style={{ "--k": k } as CSSProperties} {...rest}>
      <rect x={view.x} y={view.y} width={view.w} height={view.h} className="court-out" />
      <rect x={0} y={0} width={50} height={floor} className="court-floor" />
      <End />
      {full ? <g transform="matrix(1 0 0 -1 0 94)"><End /></g> : null}
      <g className="court-lines">{outline.map((l) => <path key={l} d={l} />)}</g>
      <Scale.Provider value={k}>
        <g transform={mirror ? "matrix(-1 0 0 1 50 0)" : undefined}>{children}</g>
      </Scale.Provider>
    </svg>
  );
}

export function PlayerMark({ id, at, mirror, ghost, ring }: { id: string; at: Pt; mirror?: boolean; ghost?: boolean; ring?: boolean }) {
  const defender = isDefender(id);
  const k = useContext(Scale);
  return (
    <g
      transform={`translate(${at.x} ${at.y}) scale(${mirror ? -k : k} ${k})`}
      className={`player${defender ? " player-x" : ""}${ghost ? " player-ghost" : ""}`}
    >
      {ring ? <circle r={2.7} className="player-ring" /> : null}
      <circle r={1.95} className="player-body" />
      <text textAnchor="middle" dy="0.36em" fontSize={defender ? 1.9 : 2.5}>
        {id.toUpperCase()}
      </text>
    </g>
  );
}

export function ConeMark({ at, ring }: { at: Pt; ring?: boolean }) {
  const k = useContext(Scale);
  return (
    <g transform={`translate(${at.x} ${at.y}) scale(${k})`} className="cone">
      {ring ? <circle r={2.4} className="player-ring" /> : null}
      <path d="M0 -1.5L1.05 1H-1.05Z" />
      <path d="M-1.6 1.15H1.6" />
    </g>
  );
}

export function BallMark({ at }: { at: Pt }) {
  const k = useContext(Scale);
  return <circle transform={`translate(${at.x} ${at.y}) scale(${k})`} r={0.95} className="ball" />;
}

const d = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("");

export function ActionMark({ timed, faded, selected, order, mirror }: {
  timed: Timed; faded?: boolean; selected?: boolean; /** Shown as "1st", "2nd"… beside the arrow. */ order?: number; mirror?: boolean;
}) {
  const k = useContext(Scale);
  const { line, dashed, marks } = actionShape(timed, k);
  const tag = order ? tagSpot(timed, k) : null;
  return (
    <g className={`action${faded ? " action-faded" : ""}${selected ? " action-selected" : ""}`}>
      <path d={d(line)} strokeDasharray={dashed ? ballDash(k).join(" ") : undefined} />
      <path d={marks.map(d).join("")} />
      {tag ? (
        <g className="order-tag" transform={`translate(${tag.x} ${tag.y}) scale(${mirror ? -k : k} ${k})`}>
          <rect x={-1.75} y={-1.1} width={3.5} height={2.2} rx={0.6} />
          <text textAnchor="middle" dy="0.36em" fontSize={1.6}>{ordinal(order!)}</text>
        </g>
      ) : null}
    </g>
  );
}
