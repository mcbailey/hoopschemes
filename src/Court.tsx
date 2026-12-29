import type { ReactNode, Ref, SVGProps } from "react";
import { isDefender, type Timed } from "./engine";
import { actionShape, COURT_LINES, DASH, LANE_ARC, ordinal, tagSpot, VIEW } from "./shapes";
import type { Pt } from "./types";

/** Half court with the basket at the top. `mirror` flips left and right; numbers stay readable. */
export function Court({
  mirror = false,
  children,
  svgRef,
  ...rest
}: { mirror?: boolean; children?: ReactNode; svgRef?: Ref<SVGSVGElement> } & SVGProps<SVGSVGElement>) {
  return (
    <svg ref={svgRef} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} className="court" {...rest}>
      <rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} className="court-out" />
      <rect x={0} y={0} width={50} height={47.5} className="court-floor" />
      <rect x={19} y={0} width={12} height={19} className="court-lane" />
      <g className="court-lines">
        {COURT_LINES.map((l) => <path key={l} d={l} />)}
        <path d={LANE_ARC} strokeDasharray={DASH.lane.join(" ")} />
      </g>
      <g className="court-hoop">
        <path d="M22 4H28" />
        <circle cx={25} cy={5.25} r={0.95} />
      </g>
      <g transform={mirror ? "matrix(-1 0 0 1 50 0)" : undefined}>{children}</g>
    </svg>
  );
}

export function PlayerMark({ id, at, mirror, ghost, ring }: { id: string; at: Pt; mirror?: boolean; ghost?: boolean; ring?: boolean }) {
  const defender = isDefender(id);
  return (
    <g
      transform={`translate(${at.x} ${at.y})${mirror ? " scale(-1 1)" : ""}`}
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
  return (
    <g transform={`translate(${at.x} ${at.y})`} className="cone">
      {ring ? <circle r={2.4} className="player-ring" /> : null}
      <path d="M0 -1.5L1.05 1H-1.05Z" />
      <path d="M-1.6 1.15H1.6" />
    </g>
  );
}

export function BallMark({ at }: { at: Pt }) {
  return <circle cx={at.x} cy={at.y} r={0.95} className="ball" />;
}

const d = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("");

export function ActionMark({ timed, faded, selected, order, mirror }: {
  timed: Timed; faded?: boolean; selected?: boolean; /** Shown as "1st", "2nd"… beside the arrow. */ order?: number; mirror?: boolean;
}) {
  const { line, dashed, marks } = actionShape(timed);
  const tag = order ? tagSpot(timed) : null;
  return (
    <g className={`action${faded ? " action-faded" : ""}${selected ? " action-selected" : ""}`}>
      <path d={d(line)} strokeDasharray={dashed ? DASH.ball.join(" ") : undefined} />
      <path d={marks.map(d).join("")} />
      {tag ? (
        <g className="order-tag" transform={`translate(${tag.x} ${tag.y})${mirror ? " scale(-1 1)" : ""}`}>
          <rect x={-1.75} y={-1.1} width={3.5} height={2.2} rx={0.6} />
          <text textAnchor="middle" dy="0.36em" fontSize={1.6}>{ordinal(order!)}</text>
        </g>
      ) : null}
    </g>
  );
}
