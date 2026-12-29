import { newId, type Action, type Phase, type Play, type Pt } from "./types";

const at = (x: number, y: number): Pt => ({ x, y });

export const FORMATIONS: { name: string; start: Record<string, Pt>; /** Who gets the ball. Missing keeps it where it is. */ ball?: string }[] = [
  { name: "5-Out", start: { "1": at(25, 31), "2": at(7, 23), "3": at(43, 23), "4": at(4, 7), "5": at(46, 7) } },
  { name: "4-Out 1-In", start: { "1": at(18, 30), "2": at(33, 30), "3": at(45, 16), "4": at(5, 16), "5": at(33, 9) } },
  { name: "1-4 High", start: { "1": at(25, 32), "2": at(5, 20), "3": at(45, 20), "4": at(18, 19), "5": at(32, 19) } },
  { name: "Horns", start: { "1": at(25, 32), "2": at(4, 7), "3": at(46, 7), "4": at(18, 20), "5": at(32, 20) } },
  { name: "Box", start: { "1": at(25, 32), "2": at(18, 9), "3": at(32, 9), "4": at(18, 19), "5": at(32, 19) } },
  { name: "Inbounds box", start: { "1": at(14, -1.8), "2": at(18.5, 17), "3": at(31.5, 17), "4": at(18.5, 8), "5": at(31.5, 8) } },
];

/** Offered on a full court, along with the ones above. */
export const FULL_FORMATIONS: typeof FORMATIONS = [
  { name: "Press break", start: { "1": at(18, 80), "2": at(34, 80), "3": at(16, 96), "4": at(25, 60), "5": at(25, 36) }, ball: "3" },
  { name: "Fast break", start: { "1": at(12, 78), "2": at(42, 72), "3": at(6, 68), "4": at(33, 84), "5": at(22, 84) }, ball: "5" },
];

export function blankPlay(): Play {
  return {
    id: newId(),
    name: "",
    category: "Offense",
    note: "",
    start: { ...FORMATIONS[0].start },
    ball: "1",
    phases: [{ note: "", actions: [] }],
  };
}

let n = 0;
const move = (type: "cut" | "dribble" | "screen", from: string, end: Pt, mid?: Pt): Action => ({
  id: `s${n++}`, type, from, end, ...(mid ? { mid } : {}),
});
const pass = (from: string, to: string, type: "pass" | "handoff" = "pass"): Action => ({ id: `s${n++}`, type, from, to });
const shot = (from: string): Action => ({ id: `s${n++}`, type: "shot", from });
const step = (note: string, ...actions: Action[]): Phase => ({ note, actions });

export function samplePlays(): Play[] {
  return [
    {
      id: "give-and-go", name: "Give and Go", category: "Offense",
      note: "Our first option every time. Pass, then cut hard to the basket.",
      start: { ...FORMATIONS[0].start }, ball: "1",
      phases: [
        step("1 passes to 2, then takes a step away.", pass("1", "2"), move("cut", "1", at(29, 28))),
        step("1 cuts hard to the basket. Hands up, ready for the ball.", move("cut", "1", at(23, 9), at(23, 19)), pass("2", "1")),
        step("1 lays it in. 5 crashes the board, 3 gets back.", shot("1"), move("cut", "5", at(33, 8)), move("cut", "3", at(27, 32))),
      ],
    },
    {
      id: "pick-and-roll", name: "Fist (Pick and Roll)", category: "Offense",
      note: "Call “Fist”. Wait for the screen to be set before you go.",
      start: { ...FORMATIONS[3].start, x1: at(25, 28), x5: at(31, 16.5) }, ball: "1",
      phases: [
        step("5 sprints up and screens 1's defender. Stand still, feet wide.", move("screen", "5", at(28.6, 28))),
        step("1 dribbles right off the screen, shoulder to shoulder.", move("dribble", "1", at(37, 21), at(33, 30)), move("cut", "x5", at(35, 18)), move("cut", "x1", at(31, 25))),
        step("5 rolls to the basket. 1 passes if the defense stays with the ball.", move("cut", "5", at(28, 9), at(27, 18)), pass("1", "5")),
        step("5 finishes.", shot("5")),
      ],
    },
    {
      id: "swing", name: "Swing vs. Zone", category: "Zone offense",
      note: "The ball moves faster than the zone. No dribbling until there's a gap.",
      start: { ...FORMATIONS[1].start }, ball: "1",
      phases: [
        step("Quick swing: 1 to 2 to 3.", pass("1", "2"), pass("2", "3")),
        step("4 flashes to the middle of the zone. 3 hits 4.", move("cut", "4", at(25, 18), at(14, 20)), pass("3", "4")),
        step("4 turns and looks. 5 seals and gets the pass.", move("cut", "5", at(29.5, 8)), pass("4", "5")),
        step("5 goes up strong.", shot("5")),
      ],
    },
    {
      id: "box-blue", name: "Blue (Box Inbounds)", category: "Baseline inbounds",
      note: "Under our own basket. Everyone moves when 1 slaps the ball.",
      start: { ...FORMATIONS[5].start }, ball: "1",
      phases: [
        step("4 and 5 step up and screen for 2 and 3.", move("screen", "4", at(20.5, 14)), move("screen", "5", at(29.5, 14))),
        step("2 cuts to the corner, 3 cuts down the lane.", move("cut", "2", at(4, 9), at(11, 17)), move("cut", "3", at(25, 9.5), at(25.5, 15))),
        step("1 looks for 3 first. 4 pops back for safety.", pass("1", "3"), move("cut", "4", at(18, 28))),
        step("3 shoots. 1 steps in to rebound.", shot("3"), move("cut", "1", at(18.5, 6))),
      ],
    },
    {
      id: "stack", name: "Red (Stack Inbounds)", category: "Baseline inbounds",
      note: "Safe way to get the ball in when they're pressuring.",
      start: { "1": at(14, -1.8), "2": at(20, 8), "3": at(20, 12), "4": at(20, 16), "5": at(20, 20) }, ball: "1",
      phases: [
        step("Break out one at a time: 2 to the corner, 3 across the lane.", move("cut", "2", at(4, 10)), move("cut", "3", at(33, 9)), move("cut", "5", at(24, 32))),
        step("4 comes straight to the ball. Pass to whoever is open. Here it's 2.", move("cut", "4", at(19, 9)), pass("1", "2")),
        step("2 passes out to 5 and we set up our offense.", pass("2", "5"), move("cut", "1", at(6, 20))),
      ],
    },
    {
      id: "cone-weave", name: "Cone Weave Layup", category: "Drill",
      note: "Two lines. Go at game speed and switch hands at every cone.",
      start: { "1": at(8, 40), "2": at(42, 40) }, ball: "1",
      cones: [{ id: "c1", ...at(12, 31) }, { id: "c2", ...at(18, 24) }, { id: "c3", ...at(16, 14) }],
      phases: [
        step("1 dribbles outside the first cone.", move("dribble", "1", at(15.5, 28), at(8.5, 31))),
        step("Cross over and go around the second.", move("dribble", "1", at(16, 19), at(22.5, 24))),
        step("Around the last cone and finish. 2 runs in to rebound.", move("dribble", "1", at(21, 9), at(12, 13)), shot("1"), move("cut", "2", at(30, 9), at(38, 20))),
        step("1 jogs to the other line. 2 takes the ball back to the first line.", move("cut", "1", at(44, 38), at(29, 25))),
      ],
    },
  ];
}
