import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { courtHeight, CREAM, DISPLAY, drawCourt, loadFonts, NIGHT, SANS, wrap } from "./draw";
import { compile, stateAt } from "./engine";
import { courtOf, heldBall } from "./shapes";
import type { Play } from "./types";

const HEAD = 46;
const FOOT = 74;
/** GIF timing is in hundredths of a second, and many players slow down anything faster than this. */
const FRAME = 0.08;
const HOLD = 700;
const END_HOLD = 2200;

type Options = { mirror: boolean; onProgress: (fraction: number) => void; signal: AbortSignal };

/** The animation as a looping GIF, with the play's name on top and each step's note below. */
export async function makeGif(play: Play, { mirror, onProgress, signal }: Options): Promise<Blob> {
  await loadFonts();
  const steps = compile(play);
  const court = courtOf(play);
  const W = play.court ? 400 : 480;
  const height = Math.round(HEAD + courtHeight(court, W) + FOOT);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

  const frames = steps.flatMap((s, step) => {
    const n = Math.max(1, Math.round(s.dur / FRAME));
    return Array.from({ length: n + 1 }, (_, i) => ({
      step,
      t: (s.dur * i) / n,
      delay: i < n ? FRAME * 1000 : step === steps.length - 1 ? END_HOLD : HOLD,
    }));
  });

  const paint = (index: number, t: number): Uint8ClampedArray => {
    ctx.fillStyle = NIGHT;
    ctx.fillRect(0, 0, W, height);
    ctx.fillStyle = CREAM;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `22px ${DISPLAY}`;
    ctx.fillText(wrap(ctx, play.name || "Untitled play", W - 170, 1)[0], 14, HEAD / 2 + 1);
    ctx.textAlign = "right";
    ctx.font = `14px ${DISPLAY}`;
    ctx.fillStyle = "#ffa64d";
    ctx.fillText("HOOPSCHEMES.COM", W - 14, HEAD / 2 + 1);

    const step = steps[index];
    const now = stateAt(step, t);
    drawCourt(ctx, 0, HEAD, W, {
      court, step, cones: play.cones ?? [], mirror,
      now: { t, pos: now.pos, ball: now.holder ? heldBall(now.pos[now.holder], court.k) : now.ball },
    });

    const top = HEAD + courtHeight(court, W);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffa64d";
    ctx.font = `700 15px ${SANS}`;
    ctx.fillText(`${index + 1}/${steps.length}`, 14, top + 20);
    ctx.fillStyle = CREAM;
    ctx.font = `500 15px ${SANS}`;
    wrap(ctx, play.phases[index].note, W - 66, 3).forEach((l, i) => ctx.fillText(l, 52, top + 20 + i * 19));
    return ctx.getImageData(0, 0, W, height).data;
  };

  // One palette for the whole GIF, from a few frames across it, keeps colors steady and the file small.
  const picks = [0, 0.5, 1].map((f) => frames[Math.round((frames.length - 1) * f)]);
  const sample = new Uint8ClampedArray(W * height * 4 * picks.length);
  picks.forEach((f, i) => sample.set(paint(f.step, f.t), W * height * 4 * i));
  const colors = quantize(sample, 127);
  const clear = colors.length;
  const palette = [...colors, [0, 0, 0]];

  const gif = GIFEncoder();
  let before: Uint8Array | null = null;
  for (let i = 0; i < frames.length; i++) {
    const { step, t, delay } = frames[i];
    const pixels = applyPalette(paint(step, t), colors);
    // Only store what changed since the last frame.
    const changes = before ? pixels.map((c, j) => (c === before![j] ? clear : c)) : pixels;
    gif.writeFrame(changes, W, height, { palette: i ? undefined : palette, delay, transparent: i > 0, transparentIndex: clear, dispose: 1 });
    before = pixels;
    if (i % 4 === 3) {
      onProgress((i + 1) / frames.length);
      await new Promise((r) => setTimeout(r));
      signal.throwIfAborted();
    }
  }
  gif.finish();
  return new Blob([gif.bytes() as BlobPart], { type: "image/gif" });
}
