import { courtHeight, DISPLAY, drawCourt, INK, loadFonts, SANS, wrap } from "./draw";
import { compile, samplePath, type Step } from "./engine";
import { courtOf, type CourtSpec } from "./shapes";
import { groupPlays, type ActionType, type Play } from "./types";

/** US Letter in points, drawn at 3x for clean printing. */
const PAGE = { w: 612, h: 792, margin: 40, scale: 3 };
const INNER = PAGE.w - PAGE.margin * 2;
const BOTTOM = PAGE.h - 44;
const SOFT = "#6d564b";
const RULE = "#cbbfb4";
const EMBER = "#c2410c";

type Ctx = CanvasRenderingContext2D;
/** Something to draw, and the height it needs. */
type Part = { h: number; draw: (y: number) => void };
type Block = { head: Part; again: Part; rows: Part[] };
type Placed = { part: Part; y: number };

/**
 * Lays plays out on pages. A play that fits in what's left of a page goes there, and otherwise starts a new one. Only
 * a play longer than a whole page is split, between rows, with its name repeated. `starts` is each play's page.
 */
export function paginate(blocks: Block[], top: number, bottom: number, gap: number): { pages: Placed[][]; starts: number[] } {
  const pages: Placed[][] = [[]];
  let y = top;
  const turn = () => {
    pages.push([]);
    y = top;
  };
  const add = (part: Part) => {
    pages[pages.length - 1].push({ part, y });
    y += part.h;
  };
  const starts = blocks.map(({ head, again, rows }) => {
    if (y > top) {
      y += gap;
      if (y + rows.reduce((sum, r) => sum + r.h, head.h) > bottom) turn();
    }
    const start = pages.length - 1;
    add(head);
    rows.forEach((row, i) => {
      if (i && y + row.h > bottom) {
        turn();
        add(again);
      }
      add(row);
    });
    return start;
  });
  return { pages, starts };
}

function text(ctx: Ctx, s: string, x: number, y: number, font: string, color = INK, align: CanvasTextAlign = "left") {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(s, x, y);
}

function rule(ctx: Ctx, x: number, y: number, w: number, color = RULE, h = 0.75) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** A play as a heading and rows of numbered diagrams, each with its full note underneath. */
function playBlock(ctx: Ctx, play: Play, compact: boolean, mirror: boolean): Block {
  const court = courtOf(play);
  const steps = compile(play);
  const columns = compact ? 4 : play.court ? 3 : 2;
  const gap = compact ? 14 : 22;
  const cell = (INNER - gap * (columns - 1)) / columns;
  const size = compact ? 9 : 10.5;
  const leading = size * 1.28;
  const font = `500 ${size}px ${SANS}`;
  const badge = compact ? 7.5 : 9;
  const indent = badge * 2 + 6;
  const picture = courtHeight(court, cell);

  const title = compact ? 17 : 23;
  const heading = (suffix: string, note: string[]): Part => ({
    h: title + 9 + (note.length ? note.length * 13.5 + 3 : 0),
    draw: (y) => {
      text(ctx, play.category, PAGE.w - PAGE.margin, y + title - 2, `600 10px ${SANS}`, SOFT, "right");
      const side = ctx.measureText(play.category).width + 16;
      ctx.font = `${title}px ${DISPLAY}`;
      const [name] = wrap(ctx, play.name || "Untitled play", INNER - side - ctx.measureText(suffix).width, 1);
      text(ctx, name + suffix, PAGE.margin, y + title - 2, `${title}px ${DISPLAY}`);
      note.forEach((l, i) => text(ctx, l, PAGE.margin, y + title + 14 + i * 13.5, `500 10.5px ${SANS}`));
    },
  });
  ctx.font = `500 10.5px ${SANS}`;
  const note = wrap(ctx, play.note, INNER, 99);
  ctx.font = font;
  const notes = play.phases.map((p) => wrap(ctx, p.note, cell - indent, 99));

  const rows: Part[] = [];
  for (let first = 0; first < steps.length; first += columns) {
    const row = steps.slice(first, first + columns);
    const lines = Math.max(1, ...row.map((_, i) => notes[first + i].length));
    rows.push({
      h: picture + 10 + Math.max(badge * 2, lines * leading) + 12,
      draw: (y) => row.forEach((step, i) => {
        const x = PAGE.margin + i * (cell + gap);
        drawCourt(ctx, x, y, cell, { court, step, cones: play.cones ?? [], mirror, print: true });
        ctx.lineWidth = 0.75;
        ctx.strokeStyle = RULE;
        ctx.strokeRect(x, y, cell, picture);
        const middle = y + picture + 8 + badge;
        ctx.beginPath();
        ctx.arc(x + badge, middle, badge, 0, Math.PI * 2);
        ctx.fillStyle = INK;
        ctx.fill();
        text(ctx, String(first + i + 1), x + badge, middle + size * 0.36, `700 ${size}px ${SANS}`, "#fff", "center");
        notes[first + i].forEach((l, j) => text(ctx, l, x + indent, middle + size * 0.36 + j * leading, font));
      }),
    });
  }
  return { head: heading("", note), again: heading(" (continued)", []), rows };
}

const ARROWS: [ActionType, string][] = [
  ["cut", "Cut"], ["dribble", "Dribble"], ["pass", "Pass"], ["screen", "Screen"], ["handoff", "Handoff"], ["shot", "Shot"],
];

/** What the marks mean, listing only those these plays use. */
function keyItems(plays: Play[]): { label: string; step: Partial<Step>; cone?: boolean }[] {
  const mid = { x: 6, y: 3 };
  const used = new Set(plays.flatMap((p) => p.phases.flatMap((f) => f.actions.map((a) => a.type))));
  const ids = plays.flatMap((p) => Object.keys(p.start));
  return [
    { label: "Your team", step: { startPos: { "1": mid } } },
    ...(ids.some((id) => id.startsWith("x")) ? [{ label: "Defender", step: { startPos: { x1: mid } } }] : []),
    { label: "Has the ball", step: { startPos: { "1": mid }, startBall: "1" } },
    ...ARROWS.filter(([type]) => used.has(type)).map(([type, label]) => ({
      label,
      step: { acts: [{ action: { id: type, type, from: "1" }, path: samplePath({ x: -1.5, y: 3 }, { x: type === "screen" ? 10 : 12, y: 3 }), t0: 0, t1: 1 }] },
    })),
    ...(plays.some((p) => p.cones?.length) ? [{ label: "Cone", step: {}, cone: true }] : []),
  ];
}

function drawKey(ctx: Ctx, plays: Play[], y: number) {
  const court: CourtSpec = { view: { x: 0, y: 0, w: 12, h: 6 }, floor: 0, outline: [], k: 1, maxY: 0 };
  const spot = { x: 25, y: 5 };
  const empty: Step = { startPos: {}, startBall: null, startLoose: spot, endLoose: spot, acts: [], endPos: {}, endBall: null, dur: 1 };
  text(ctx, "What the marks mean", PAGE.margin, y, `15px ${DISPLAY}`);
  const width = INNER / 5;
  keyItems(plays).forEach(({ label, step, cone }, i) => {
    const x = PAGE.margin + (i % 5) * width;
    const top = y + 12 + Math.floor(i / 5) * 30;
    drawCourt(ctx, x, top, 42, { court, step: { ...empty, ...step }, cones: cone ? [{ id: "c", x: 6, y: 3 }] : [], bare: true, print: true });
    text(ctx, label, x + 47, top + 14, `600 9.5px ${SANS}`);
  });
}

/** Front page: the team, somewhere to write a name, what's inside and what the marks mean. */
function drawCover(ctx: Ctx, title: string, plays: Play[], pageOf: (p: Play) => number) {
  const { margin } = PAGE;
  rule(ctx, margin, 46, INNER, EMBER, 5);
  ctx.font = `38px ${DISPLAY}`;
  const lines = wrap(ctx, title, INNER, 2);
  lines.forEach((l, i) => text(ctx, l, margin, 100 + i * 44, `38px ${DISPLAY}`));
  let y = 100 + (lines.length - 1) * 44 + 24;
  const date = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  text(ctx, `${plays.length} ${plays.length === 1 ? "play" : "plays"} · Printed ${date}`, margin, y, `500 11px ${SANS}`, SOFT);
  y += 38;
  text(ctx, "Player", margin, y, `700 11px ${SANS}`);
  rule(ctx, margin + 42, y + 2, 270, INK);
  text(ctx, "Number", margin + 340, y, `700 11px ${SANS}`);
  rule(ctx, margin + 390, y + 2, INNER - 390, INK);
  y += 42;

  // Contents in two even columns, keeping a heading with at least its first play.
  const gap = 28;
  const width = (INNER - gap) / 2;
  const groups = groupPlays(plays);
  const total = groups.reduce((sum, g) => sum + 26 + g.plays.length * 16, 0);
  const half = total > 200 ? total / 2 : Infinity;
  let used = 0;
  let deepest = 0;
  let column = 0;
  const full = (h: number) => !column && used > 0 && used + h > half + 21;
  const line = (h: number) => {
    used += h;
    deepest = Math.max(deepest, used);
    return { x: margin + column * (width + gap), y: y + used };
  };
  const turn = () => {
    column = 1;
    used = 0;
  };
  const heading = (name: string) => {
    const at = line(26);
    text(ctx, name, at.x, at.y - 5, `14px ${DISPLAY}`, EMBER);
  };
  for (const g of groups) {
    // A heading brings at least two plays with it, if it has them.
    if (full(26 + 16 * Math.min(2, g.plays.length))) turn();
    heading(g.c);
    for (const p of g.plays) {
      if (full(16)) {
        turn();
        heading(`${g.c} (continued)`);
      }
      const row = line(16);
      const page = String(pageOf(p));
      ctx.font = `500 10.5px ${SANS}`;
      const [name] = wrap(ctx, p.name || "Untitled play", width - 34, 1);
      text(ctx, name, row.x, row.y - 3, `500 10.5px ${SANS}`);
      const from = row.x + ctx.measureText(name).width + 6;
      text(ctx, page, row.x + width, row.y - 3, `700 10.5px ${SANS}`, INK, "right");
      const to = row.x + width - ctx.measureText(page).width - 6;
      if (to > from) rule(ctx, from, row.y - 4, to - from);
    }
  }
  drawKey(ctx, plays, y + deepest + 40);
}

type Options = {
  /** Smaller diagrams, so more plays share a page. */
  compact?: boolean;
  /** Adds a front page with this title, the contents and a key. */
  cover?: string;
  mirror?: boolean;
  signal: AbortSignal;
  onProgress?: (done: number) => void;
};

/** Plays as printable pages, grouped by type when there's a cover. */
export async function makePdf(plays: Play[], { compact = false, cover, mirror = false, signal, onProgress }: Options): Promise<Blob> {
  await loadFonts();
  // One canvas for every page: phones run out of canvas memory on a long playbook otherwise.
  const canvas = document.createElement("canvas");
  canvas.width = PAGE.w * PAGE.scale;
  canvas.height = PAGE.h * PAGE.scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(PAGE.scale, PAGE.scale);

  const ordered = cover ? groupPlays(plays).flatMap((g) => g.plays) : plays;
  const { pages, starts } = paginate(ordered.map((p) => playBlock(ctx, p, compact, mirror)), PAGE.margin, BOTTOM, 20);
  const front = cover ? 1 : 0;
  const count = pages.length + front;
  const title = cover ?? (plays[0].name || "Untitled play");
  const images: PdfImage[] = [];
  for (let n = 0; n < count; n++) {
    signal.throwIfAborted();
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, PAGE.w, PAGE.h);
    if (cover && !n) drawCover(ctx, cover, ordered, (p) => starts[ordered.indexOf(p)] + 1 + front);
    else for (const { part, y } of pages[n - front]) part.draw(y);

    const small = `500 9px ${SANS}`;
    text(ctx, "hoopschemes.com", PAGE.margin, PAGE.h - 22, small, SOFT);
    if (cover && n) {
      ctx.font = small;
      text(ctx, wrap(ctx, cover, 300, 1)[0], PAGE.w / 2, PAGE.h - 22, small, SOFT, "center");
    }
    if (count > 1) text(ctx, `Page ${n + 1} of ${count}`, PAGE.w - PAGE.margin, PAGE.h - 22, small, SOFT, "right");

    const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
    if (!jpeg) throw new Error("Couldn't draw the page.");
    images.push({ jpeg: new Uint8Array(await jpeg.arrayBuffer()), width: canvas.width, height: canvas.height });
    onProgress?.((n + 1) / count);
  }
  return new Blob([buildPdf(images, title) as BlobPart], { type: "application/pdf" });
}

export type PdfImage = { jpeg: Uint8Array; width: number; height: number };

/** A minimal PDF with one full-page picture per page. Pictures keep every language and symbol intact in notes. */
export function buildPdf(images: PdfImage[], title: string): Uint8Array {
  const text = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const put = (data: string | Uint8Array) => {
    const bytes = typeof data === "string" ? text.encode(data) : data;
    parts.push(bytes);
    size += bytes.length;
  };
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = size;
    put(`${id} 0 obj\n${body}\n`);
    if (stream) {
      put("stream\n");
      put(stream);
      put("\nendstream\n");
    }
    put("endobj\n");
  };
  // UTF-16 in hex, so any title is safe.
  const hex = [...`\uFEFF${title}`].flatMap((c) => c.split("")).map((c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("");

  put("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${4 + i * 3} 0 R`).join(" ")}] >>`);
  object(3, `<< /Title <${hex}> /Producer (HoopSchemes) >>`);
  images.forEach(({ jpeg, width, height }, i) => {
    const id = 4 + i * 3;
    const content = text.encode(`q ${PAGE.w} 0 0 ${PAGE.h} 0 0 cm /P Do Q`);
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Resources << /XObject << /P ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    object(id + 1, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
    object(id + 2, `<< /Length ${content.length} >>`, content);
  });
  const xref = size;
  put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const o of offsets.slice(1)) put(`${String(o).padStart(10, "0")} 00000 n \n`);
  put(`trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
