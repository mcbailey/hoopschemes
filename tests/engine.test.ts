import { describe, expect, it } from "vitest";
import { compile, dist, nextBeat, orderBeats, stateAt, tidy } from "../src/engine";
import { buildPdf } from "../src/pdf";
import { blankPlay, samplePlays } from "../src/samples";
import type { Action } from "../src/types";

describe("sample plays", () => {
  for (const play of samplePlays()) {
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
