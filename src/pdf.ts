import { courtHeight, DISPLAY, drawCourt, INK, loadFonts, SANS, wrap } from "./draw";
import { compile } from "./engine";
import { courtOf } from "./shapes";
import type { Play } from "./types";

/** US Letter in points, drawn at 2.5x for clean printing. */
const PAGE = { w: 612, h: 792, margin: 40, scale: 2.5 };

/** Every step as a numbered diagram with its note: four to a page, or two for a full court. */
export async function makePdf(play: Play, { mirror, signal }: { mirror: boolean; signal: AbortSignal }): Promise<Blob> {
  await loadFonts();
  const steps = compile(play);
  const court = courtOf(play);
  const perPage = play.court ? 2 : 4;
  const pages = Math.ceil(steps.length / perPage);
  const images: PdfImage[] = [];
  const inner = PAGE.w - PAGE.margin * 2;
  const gap = 22;
  const cell = (inner - gap) / 2;

  for (let page = 0; page < pages; page++) {
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    canvas.width = PAGE.w * PAGE.scale;
    canvas.height = PAGE.h * PAGE.scale;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(PAGE.scale, PAGE.scale);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, PAGE.w, PAGE.h);

    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `25px ${DISPLAY}`;
    ctx.fillText(wrap(ctx, play.name || "Untitled play", inner - 90, 1)[0], PAGE.margin, 60);
    ctx.textAlign = "right";
    ctx.font = `600 10.5px ${SANS}`;
    ctx.fillText(play.category, PAGE.w - PAGE.margin, 58);
    ctx.textAlign = "left";
    ctx.font = `500 10.5px ${SANS}`;
    wrap(ctx, play.note, inner, 3).forEach((l, i) => ctx.fillText(l, PAGE.margin, 78 + i * 13.5));

    steps.slice(page * perPage, (page + 1) * perPage).forEach((step, i) => {
      const n = page * perPage + i;
      const x = PAGE.margin + (i % 2) * (cell + gap);
      const y = 118 + Math.floor(i / 2) * 322;
      drawCourt(ctx, x, y, cell, { court, step, cones: play.cones ?? [], mirror });
      const textY = y + courtHeight(court, cell) + 18;
      ctx.beginPath();
      ctx.arc(x + 9, textY - 4, 9, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.font = `700 10.5px ${SANS}`;
      ctx.fillText(String(n + 1), x + 9, textY - 0.3);
      ctx.fillStyle = INK;
      ctx.textAlign = "left";
      ctx.font = `500 10.5px ${SANS}`;
      wrap(ctx, play.phases[n].note, cell - 26, 5).forEach((l, j) => ctx.fillText(l, x + 26, textY + j * 13));
    });

    ctx.fillStyle = "#6d564b";
    ctx.font = `500 9px ${SANS}`;
    ctx.fillText("Made with HoopSchemes · hoopschemes.com", PAGE.margin, PAGE.h - 22);
    ctx.textAlign = "right";
    if (pages > 1) ctx.fillText(`Page ${page + 1} of ${pages}`, PAGE.w - PAGE.margin, PAGE.h - 22);

    const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
    if (!jpeg) throw new Error("Couldn't draw the page.");
    images.push({ jpeg: new Uint8Array(await jpeg.arrayBuffer()), width: canvas.width, height: canvas.height });
  }
  return new Blob([buildPdf(images, play.name || "Untitled play") as BlobPart], { type: "application/pdf" });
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
