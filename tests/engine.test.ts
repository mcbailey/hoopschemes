import { describe, expect, it } from "vitest";
import { compile, dist, nextBeat, orderBeats, stateAt, tidy } from "../src/engine";
import { LIBRARY } from "../src/library";
import { courtOf } from "../src/shapes";
import { buildPdf, paginate } from "../src/pdf";
import { blankPlay, samplePlays } from "../src/samples";
import { CATEGORIES, LIMITS, type Action, type Pt } from "../src/types";

const library = LIBRARY.map((l) => l.play);

describe("sample and library plays", () => {
  for (const play of [...samplePlays().filter((s) => !library.some((l) => l.id === s.id)), ...library]) {
    it(`${play.name} runs cleanly`, () => {
      const steps = compile(play);
      steps.forEach((s, i) => {
        expect(s.acts.length).toBe(play.phases[i].actions.length);
        const end = stateAt(s, s.dur);
        for (const id in s.endPos) expect(dist(end.pos[id], s.endPos[id])).toBeLessThan(0.05);
        expect(end.holder).toBe(s.endBall);
        if (i) expect(s.startBall).toBe(steps[i - 1].endBall);
        for (const a of s.acts) {
          if (a.action.to) expect(dist(stateAt(s, a.t1).pos[a.action.to], a.path[a.path.length - 1])).toBeLessThan(0.1);
        }
        let prev = stateAt(s, 0);
        for (let t = 0.02; t <= s.dur; t += 0.02) {
          const next = stateAt(s, t);
          for (const id in next.pos) expect(dist(next.pos[id], prev.pos[id])).toBeLessThan(1.2);
          prev = next;
        }
      });
      expect(tidy(play)).toEqual({ play, dropped: 0 });
    });
  }
});

describe("library", () => {
  it("has unique ids and names, known types, and text that fits", () => {
    expect(new Set(library.map((p) => p.id)).size).toBe(library.length);
    expect(new Set(library.map((p) => p.name)).size).toBe(library.length);
    for (const p of library) {
      expect(CATEGORIES).toContain(p.category);
      expect(p.name.length).toBeLessThanOrEqual(LIMITS.name);
      for (const text of [p.note, ...p.phases.map((ph) => ph.note)]) {
        expect(text.length).toBeGreaterThan(0);
        expect(text.length).toBeLessThanOrEqual(LIMITS.note);
      }
    }
  });
  it("keeps everyone on the court and off each other's feet", () => {
    const problems: string[] = [];
    const near = (a: Pt, b: Pt) => dist(a, b);
    for (const p of library) {
      compile(p).forEach((s, i) => {
        const check = (when: string, pos: Record<string, Pt>, gap: number) => {
          const ids = Object.keys(pos);
          ids.forEach((a, k) => {
            const { x, y } = pos[a];
            if (x < -1.1 || x > 51.1 || y < -2.4 || y > courtOf(p).maxY) problems.push(`${p.id} step ${i + 1} ${when}: ${a} is off the court`);
            for (const b of ids.slice(k + 1)) {
              if (near(pos[a], pos[b]) < gap) problems.push(`${p.id} step ${i + 1} ${when}: ${a} and ${b} are ${near(pos[a], pos[b]).toFixed(1)} ft apart`);
            }
          });
        };
        check("start", s.startPos, 3 * courtOf(p).k);
        check("end", s.endPos, 3 * courtOf(p).k);
        for (let t = 0.1; t < s.dur; t += 0.1) check(`at ${t.toFixed(1)}s`, stateAt(s, t).pos, 1.2);
      });
    }
    expect(problems).toEqual([]);
  });
});

describe("full court", () => {
  const play = (court?: "full") => ({ ...blankPlay(), court, start: { "1": { x: 25, y: 80 } }, phases: [{ note: "", actions: [{ id: "s", type: "shot" as const, from: "1" }] }] });
  it("shoots at the nearer basket and leaves the ball there", () => {
    const [step] = compile(play("full"));
    expect(step.acts[0].path.at(-1)!.y).toBeCloseTo(88.75);
    expect(stateAt(step, step.dur).ball!.y).toBeCloseTo(87.25);
    expect(compile(play())[0].acts[0].path.at(-1)!.y).toBeCloseTo(5.25);
  });
  it("keeps the court size through edits", () => {
    expect(tidy(play("full")).play.court).toBe("full");
  });
});

describe("order within a step", () => {
  const screen: Action = { id: "a", type: "screen", from: "5", end: { x: 28, y: 29 } };
  const dribble: Action = { id: "b", type: "dribble", from: "1", end: { x: 38, y: 20 } };
  const cut: Action = { id: "c", type: "cut", from: "4", end: { x: 20, y: 9 } };
  const run = (...actions: Action[]) => compile({ ...blankPlay(), phases: [{ note: "", actions }] })[0].acts;

  it("runs the same beat together and later beats after", () => {
    expect(run(screen, dribble).map((a) => a.t0)).toEqual([0, 0]);
    const [s, d, c] = run(screen, { ...dribble, beat: 2 }, { ...cut, beat: 2 });
    expect([d.t0, c.t0]).toEqual([s.t1, s.t1]);
  });
  it("puts new actions after a screen, but screens together", () => {
    expect(nextBeat([screen], "dribble")).toBe(2);
    expect(nextBeat([screen], "screen")).toBe(1);
    expect(nextBeat([dribble], "cut")).toBe(1);
  });
  it("sorts and closes gaps", () => {
    expect(orderBeats([{ ...dribble, beat: 3 }, screen]).map((a) => [a.id, a.beat])).toEqual([["a", undefined], ["b", 2]]);
  });
});

it("drops passes that depended on a deleted one", () => {
  const play = samplePlays()[0];
  play.phases[0].actions.shift();
  const fixed = tidy(play);
  expect(fixed.dropped).toBe(1);
  expect(fixed.play.phases[0].actions[0].type).toBe("dribble");
});

it("writes a PDF whose object offsets are right", () => {
  const img = { jpeg: new Uint8Array([255, 216, 255, 217]), width: 10, height: 10 };
  const text = new TextDecoder("latin1").decode(buildPdf([img, img], "Café 🏀"));
  const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
  expect(text.slice(xref, xref + 4)).toBe("xref");
  const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
  expect(offsets).toHaveLength(9);
  offsets.forEach((o, i) => expect(text.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
});

it("printed plays stay whole when they fit on a page, and long ones repeat their name", () => {
  const part = (h: number) => ({ h, draw: () => undefined });
  const block = (rows: number) => ({ head: part(10), again: part(10), rows: Array.from({ length: rows }, () => part(30)) });
  const blocks = [block(1), block(1), block(2), block(5)];
  const { pages, starts } = paginate(blocks, 0, 100, 5);
  expect(starts).toEqual([0, 0, 1, 2]);
  // Two 40-high plays share the first page; the last play needs two.
  expect(pages.length).toBe(4);
  expect(pages[3][0].part).toBe(blocks[3].again);
  for (const page of pages) for (const { part: p, y } of page) expect(y + p.h).toBeLessThanOrEqual(100);
  expect(pages.flat().map((p) => p.part).filter((p) => !blocks.some((b) => b.again === p))).toEqual(blocks.flatMap((b) => [b.head, ...b.rows]));
});
