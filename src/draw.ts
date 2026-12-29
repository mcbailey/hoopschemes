import { isDefender, type Step } from "./engine";
import { actionShape, ballDash, END_LINES, heldBall, LANE_ARC, LANE_DASH, orderIn, ordinal, tagSpot, type CourtSpec } from "./shapes";
import type { Cone, Pt } from "./types";

/** Draws the court on a canvas for GIF and PDF export. Matches Court.tsx and the court colors in styles.css. */
export const INK = "#231714";
export const NIGHT = "#1b1210";
export const CREAM = "#f7ead2";
const CHALK = "#fffaf0";
const RED = "#a81c1c";
/** Print is on white with dark lines, so it reads on a black-and-white printer and uses little ink. */
const SCREEN = { out: "#d9b27a", floor: "#f4deb6", lane: "#eeb483", line: CHALK };
const PRINT = { out: "#ffffff", floor: "#ffffff", lane: "#f3eee6", line: "#94867c" };
export const SANS = '"Archivo Variable", Helvetica, Arial, sans-serif';
export const DISPLAY = 'Anton, Impact, sans-serif';

export const courtHeight = ({ view }: CourtSpec, width: number) => (width * view.h) / view.w;

/** Canvas text silently falls back if a web font hasn't loaded, so wait for both. */
export async function loadFonts(): Promise<void> {
  await Promise.all([document.fonts.load(`700 20px ${SANS}`), document.fonts.load(`20px ${DISPLAY}`)]).catch(() => undefined);
}

type Scene = {
  court: CourtSpec;
  step: Step;
  cones: Cone[];
  mirror?: boolean;
  print?: boolean;
  /** Leaves out the court, for the key to the symbols. */
  bare?: boolean;
  /** Mid-animation: where everyone is now, and the time, so finished arrows fade. Omit for a still diagram. */
  now?: { t: number; pos: Record<string, Pt>; ball: Pt | null };
};

export function drawCourt(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, { court, step, cones, mirror, print, bare, now }: Scene): void {
  const { view, k } = court;
  const colors = print ? PRINT : SCREEN;
  const scale = width / view.w;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, width, courtHeight(court, width));
  ctx.clip();
  ctx.scale(scale, scale);
  ctx.translate(-view.x, -view.y);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  const box = (color: string, ...r: [number, number, number, number]) => {
    ctx.fillStyle = color;
    ctx.fillRect(...r);
  };
  if (!bare) {
    box(colors.out, view.x, view.y, view.w, view.h);
    box(colors.floor, 0, 0, 50, court.floor);
  }
  const end = () => {
    box(colors.lane, 19, 0, 12, 19);
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = colors.line;
    for (const l of END_LINES) ctx.stroke(new Path2D(l));
    ctx.setLineDash(LANE_DASH);
    ctx.stroke(new Path2D(LANE_ARC));
    ctx.setLineDash([]);
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = "#c2330a";
    ctx.stroke(new Path2D("M22 4H28M25.95 5.25A.95 .95 0 1 1 24.05 5.25A.95 .95 0 1 1 25.95 5.25"));
  };
  if (!bare) end();
  if (court.floor === 94) {
    ctx.save();
    ctx.transform(1, 0, 0, -1, 0, 94);
    end();
    ctx.restore();
  }
  ctx.lineWidth = 0.45;
  ctx.strokeStyle = colors.line;
  for (const l of court.outline) ctx.stroke(new Path2D(l));

  if (mirror) ctx.transform(-1, 0, 0, 1, 50, 0);
  /** Runs `draw` centered on a point, unflipped so text stays readable. */
  const at = (p: Pt, draw: () => void) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(mirror ? -k : k, k);
    draw();
    ctx.restore();
  };
  const trace = (pts: Pt[]) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  };
  const disc = (r: number, fill: string, stroke: string, line: number) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = line;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };
  const label = (text: string, size: number, color: string) => {
    ctx.font = `800 ${size}px ${SANS}`;
    ctx.fillStyle = color;
    ctx.fillText(text, 0, size * 0.36);
  };

  for (const c of cones) {
    at(c, () => {
      const cone = new Path2D("M0 -1.5L1.05 1H-1.05ZM-1.6 1.15H1.6");
      ctx.fillStyle = "#f2600c";
      ctx.fill(cone);
      ctx.lineWidth = 0.28;
      ctx.strokeStyle = "#5a1f06";
      ctx.stroke(cone);
    });
  }

  const order = orderIn(step.acts);
  for (const timed of step.acts) {
    const { line, dashed, marks } = actionShape(timed, k);
    ctx.globalAlpha = now && now.t >= timed.t1 ? 0.2 : 1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.48 * k;
    if (dashed) ctx.setLineDash(ballDash(k));
    trace(line);
    ctx.setLineDash([]);
    marks.forEach(trace);
    ctx.globalAlpha = 1;
    const n = now ? undefined : order(timed);
    if (n) {
      at(tagSpot(timed, k), () => {
        ctx.beginPath();
        ctx.roundRect(-1.75, -1.1, 3.5, 2.2, 0.6);
        ctx.fillStyle = CHALK;
        ctx.fill();
        ctx.lineWidth = 0.2;
        ctx.stroke();
        label(ordinal(n), 1.6, INK);
      });
    }
  }

  const pos = now?.pos ?? step.startPos;
  for (const [id, p] of Object.entries(pos)) {
    at(p, () => {
      const defender = isDefender(id);
      disc(1.95, defender ? CHALK : NIGHT, defender ? RED : CHALK, defender ? 0.45 : 0.3);
      label(id.toUpperCase(), defender ? 1.9 : 2.5, defender ? RED : CHALK);
    });
  }
  const holder = step.startBall && pos[step.startBall];
  const ball = now ? now.ball : holder ? heldBall(holder, k) : null;
  if (ball) at(ball, () => disc(0.95, "#f97316", "#5a1f06", 0.28));
  ctx.restore();
}

/** Breaks text to fit a width, ending with "…" if it needs more than `max` lines. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (line && ctx.measureText(`${line} ${word}`).width > width) {
      lines.push(line);
      line = "";
    }
    // A single word wider than the line, like a pasted link.
    while (ctx.measureText(word).width > width && word.length > 1) {
      let n = word.length;
      while (n > 1 && ctx.measureText(word.slice(0, n)).width > width) n--;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.length > max ? [...lines.slice(0, max - 1), `${lines[max - 1].replace(/.{0,2}$/, "")}…`] : lines;
}
