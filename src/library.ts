import { samplePlays } from "./samples";
import type { Action, Phase, Play, Pt } from "./types";

/**
 * Ready-made plays coaches can add to their playbooks. These are widely used basketball actions, with diagrams and
 * wording written for HoopSchemes. Don't paste in another site's text or drawings.
 * tests/engine.test.ts checks that every play runs cleanly and nobody stands on anyone else.
 */
export type Level = "Beginner" | "Intermediate";
export type LibraryPlay = { play: Play; level: Level; /** What it works on. */ focus: string };

type XY = [number, number];
const pt = ([x, y]: XY): Pt => ({ x, y });
let n = 0;
const move = (type: "cut" | "dribble" | "screen") => (from: string, end: XY, mid?: XY): Action => ({
  id: `l${n++}`, type, from, end: pt(end), ...(mid ? { mid: pt(mid) } : {}),
});
const cut = move("cut");
const drib = move("dribble");
const scr = move("screen");
const pass = (from: string, to: string): Action => ({ id: `l${n++}`, type: "pass", from, to });
const hand = (from: string, to: string): Action => ({ id: `l${n++}`, type: "handoff", from, to });
const shot = (from: string): Action => ({ id: `l${n++}`, type: "shot", from });
/** Actions that wait for the ones before them in the same step. */
const then = (...actions: Action[]): Action[] => actions.map((a) => ({ ...a, beat: 2 }));
const step = (note: string, ...actions: Action[]): Phase => ({ note, actions });

const make = (
  category: string, level: Level, focus: string, id: string, name: string, note: string,
  start: Record<string, XY>, ball: string, phases: Phase[], cones: XY[] = [],
): LibraryPlay => ({
  level, focus,
  play: {
    id, name, category, note, ball, phases,
    start: Object.fromEntries(Object.entries(start).map(([k, v]) => [k, pt(v)])),
    ...(Object.values(start).some(([, y]) => y > 47) ? { court: "full" as const } : {}),
    ...(cones.length ? { cones: cones.map((c, i) => ({ id: `c${i}`, ...pt(c) })) } : {}),
  },
});

const samples = samplePlays();
const sample = (id: string, level: Level, focus: string): LibraryPlay => ({ play: samples.find((p) => p.id === id)!, level, focus });

const FIVE_OUT: Record<string, XY> = { "1": [25, 31], "2": [7, 23], "3": [43, 23], "4": [4, 7], "5": [46, 7] };
const ZONE_23: Record<string, XY> = { x1: [19, 22], x2: [31, 22], x3: [11, 11], x5: [25, 11], x4: [39, 11] };

/** Inbounding under pressure, and the 1-2-1-1 press facing it. */
const PRESS: Record<string, XY> = { "3": [16, 96], "1": [14, 80], "2": [36, 80], "4": [25, 62], "5": [25, 34] };
const DIAMOND: Record<string, XY> = { x1: [16, 90.5], x2: [10, 74], x3: [38, 74], x4: [25, 54], x5: [25, 24] };

const OFFENSE = [
  sample("give-and-go", "Beginner", "Pass and cut"),
  make("Offense", "Beginner", "Motion", "pass-cut-fill", "Pass, Cut and Fill", "Three rules: pass, cut to the rim, fill the empty spot. Repeat until someone is open.", FIVE_OUT, "1", [
    step("1 passes to 3 and cuts all the way to the rim.", pass("1", "3"), cut("1", [25, 9], [27, 20])),
    step("Nothing there, so 1 clears out. 2 and 4 each fill up a spot.", cut("1", [4, 7], [14, 4]), cut("2", [25, 30], [15, 29]), cut("4", [7, 23], [3.5, 15])),
    step("The ball comes back to the top, then over to 4.", pass("3", "2"), pass("2", "4")),
    step("Same rule again: 2 passed, so 2 cuts. This time it's open.", cut("2", [23, 9], [21, 20]), pass("4", "2")),
    step("2 finishes. 5 rebounds and 3 gets back.", shot("2"), cut("5", [32, 9]), cut("3", [27, 32])),
  ]),
  make("Offense", "Beginner", "Beating pressure", "backdoor", "Backdoor Cut", "The answer when a defender is cheating into the passing lane.", { ...FIVE_OUT, x3: [38, 25] }, "1", [
    step("1 dribbles toward 3. The defender steps up to deny the pass.", drib("1", [31, 30]), cut("x3", [38.5, 26])),
    step("3 plants the outside foot and cuts behind. 1 throws a bounce pass.", cut("3", [30, 9], [40, 15]), cut("x3", [34.5, 13], [37, 20]), pass("1", "3")),
    step("3 lays it in. 4 comes across to rebound.", shot("3"), cut("4", [19, 8])),
  ]),
  make("Offense", "Beginner", "Screening", "screen-away", "Pass and Screen Away", "Pass one way, screen the other way. Works against any man-to-man.", FIVE_OUT, "1", [
    step("1 passes to 2.", pass("1", "2")),
    step("1 screens away for 3. 3 waits, then curls to the top for the pass.", scr("1", [39.5, 24.5]), ...then(cut("3", [25, 28], [36, 30]), pass("2", "3"))),
    step("After screening, 1 opens to the ball and dives to the rim.", cut("1", [29, 9], [36, 14]), pass("3", "1")),
    step("1 finishes. 5 rebounds the other side of the rim.", shot("1"), cut("5", [35, 6])),
  ]),
  sample("pick-and-roll", "Beginner", "Ball screen"),
  make("Offense", "Beginner", "Ball screen", "pick-and-pop", "Pick and Pop", "For a big who can shoot. The screener steps out instead of rolling.",
    { "1": [25, 31], "2": [4, 8], "3": [46, 8], "4": [8, 23], "5": [32, 19], x1: [25, 27], x5: [31, 15.5] }, "1", [
      step("5 comes up and screens 1's defender.", scr("5", [28.7, 27])),
      step("1 dribbles off the screen and draws both defenders.", drib("1", [37, 20], [33, 30]), cut("x5", [33.5, 17]), cut("x1", [32, 24])),
      step("5 pops back to open space. 1 passes back.", cut("5", [21, 26]), pass("1", "5")),
      step("5 shoots in rhythm. 4 cuts in to rebound.", shot("5"), cut("4", [18, 9])),
    ]),
  make("Offense", "Intermediate", "Handoff", "dribble-handoff", "Dribble Handoff", "Use it when you can't make the first pass. The dribbler goes and gets the teammate.", FIVE_OUT, "1", [
    step("1 dribbles at 2.", drib("1", [14, 26])),
    step("2 runs tight past 1 and takes the handoff.", cut("2", [14.5, 29], [9, 28]), hand("1", "2")),
    step("2 turns the corner while 1 rolls to the rim. Read the help.", drib("2", [25, 19], [22, 29]), cut("1", [18, 9], [13, 17])),
    step("If the help stays home, 2 shoots. 5 rebounds.", shot("2"), cut("5", [32, 8])),
  ]),
  make("Offense", "Intermediate", "Quick score", "ucla-cut", "UCLA Cut", "A quick-hitting way to start your offense from a 1-4 high set.",
    { "1": [25, 32], "2": [5, 20], "3": [45, 20], "4": [18, 19], "5": [32, 19] }, "1", [
      step("1 passes to 3 on the wing.", pass("1", "3")),
      step("5 steps up to screen. 1 cuts off it to the block and gets the ball back.", scr("5", [28, 26]), ...then(cut("1", [32, 8], [33, 20]), pass("3", "1"))),
      step("1 scores inside. 4 comes down to rebound.", shot("1"), cut("4", [18, 9])),
    ]),
  make("Offense", "Intermediate", "Continuity", "flex", "Flex", "A baseline screen, then a down screen. Repeat it from the other side if nothing opens.",
    { "1": [17, 28], "2": [33, 28], "3": [4, 7], "4": [46, 7], "5": [18, 9] }, "1", [
      step("1 passes across to 2.", pass("1", "2")),
      step("5 screens on the block. 3 cuts across the lane, looking for the ball.", scr("5", [13, 10]), ...then(cut("3", [32, 8], [16, 5.5]))),
      step("Not open? 1 screens down for 5, who cuts up for the pass.", scr("1", [14.5, 14]), ...then(cut("5", [18, 26], [19.5, 17]), pass("2", "5"))),
      step("5 shoots from up top. 3 is already inside to rebound.", shot("5")),
    ]),
  make("Offense", "Intermediate", "Getting a shooter open", "floppy", "Floppy", "Two shooters start under the rim and pop out opposite sides. The defense has to guess.",
    { "1": [25, 31], "2": [22.5, 8.5], "3": [27.5, 8.5], "4": [17, 15], "5": [33, 15] }, "1", [
      step("4 and 5 step down to screen. 2 and 3 sprint out to the wings.", scr("4", [15, 11.5]), scr("5", [35, 11.5]), ...then(cut("2", [8, 19], [12, 7]), cut("3", [42, 19], [38, 7]))),
      step("1 passes to whoever is open. Here it's 2.", pass("1", "2")),
      step("2 shoots. 4 and 5 turn inside to rebound.", shot("2"), cut("4", [19, 8]), cut("5", [31, 8])),
    ]),
  make("Offense", "Intermediate", "Post play", "horns-high-low", "Horns High-Low", "Both bigs start at the elbows. One catches, the other dives.",
    { "1": [25, 32], "2": [4, 7], "3": [46, 7], "4": [18, 20], "5": [32, 20] }, "1", [
      step("1 passes to 4 at the elbow and cuts away.", pass("1", "4"), cut("1", [39, 26], [32, 31])),
      step("5 fakes up, then dives and seals in front of the rim. 4 passes over the top.", cut("5", [28, 9], [32, 13]), pass("4", "5")),
      step("5 goes straight up. 4 follows the shot.", shot("5"), cut("4", [20, 9])),
    ]),
  make("Offense", "Beginner", "Full court", "press-break", "Press Break", "Pass, don't dribble. Look up the court, and always keep someone behind the ball.",
    { "1": [18, 80], "2": [34, 80], "3": [16, 96], "4": [25, 60], "5": [25, 36] }, "3", [
      step("1 comes back to the ball. 3 passes in.", cut("1", [11, 87]), pass("3", "1")),
      step("4 flashes to the middle, 2 runs the far sideline, and 3 steps in as the safe pass back.", cut("4", [25, 70]), cut("2", [43, 60], [42, 71]), cut("3", [27, 89]), pass("1", "4")),
      step("4 turns and passes ahead to 2. 1 fills the other lane and 5 slides over.", cut("2", [42, 38]), cut("1", [8, 48]), cut("5", [11, 22]), pass("4", "2")),
      step("2 attacks. When the last defender comes over, 5 cuts to the rim.", drib("2", [35, 19]), ...then(cut("5", [21, 9]), pass("2", "5"))),
      step("5 scores. 4 trails the play and 3 stays back.", shot("5"), cut("4", [31, 35]), cut("3", [20, 62])),
    ]),
  make("Offense", "Intermediate", "Full court", "press-break-zone", "Press Break vs. a Trap", "They want you to dribble into a trap. Pass out of it early and attack before they recover.",
    { ...PRESS, ...DIAMOND }, "3", [
      step("1 catches in the corner. Two defenders come to trap.", cut("1", [8, 88]), pass("3", "1"), cut("x1", [12.5, 85]), cut("x2", [7, 82.5])),
      step("Don't dribble. 3 steps in and gets it right back.", cut("3", [24, 90]), pass("1", "3"), cut("x1", [20, 86]), cut("x3", [32, 84]), cut("2", [43, 68]), cut("x4", [37, 60]), cut("x2", [13, 78])),
      step("4 flashes to the middle, where the press is weakest.", cut("4", [25, 70]), pass("3", "4"), cut("x3", [31, 77])),
      step("4 turns and looks up the sideline to 2. 1 and 5 fill the other side.", cut("2", [42, 44]), cut("1", [8, 48]), cut("5", [11, 22]), pass("4", "2"), cut("x5", [30, 22])),
      step("Two against one. 2 draws the last defender and passes to 5.", drib("2", [37, 19]), cut("x5", [33, 21]), ...then(cut("5", [20, 9]), pass("2", "5"))),
      step("5 scores. 4 trails for the rebound.", shot("5"), cut("4", [25, 34])),
    ]),
  make("Offense", "Beginner", "Full court", "fast-break", "Fast Break", "Rebound, outlet, run wide. The ball goes to the middle and the wings go to the rim.",
    { "1": [12, 78], "2": [42, 72], "3": [6, 68], "4": [33, 84], "5": [22, 84] }, "5", [
      step("5 rebounds and passes out to 1. 2 and 3 are already running wide.", cut("1", [9, 73]), pass("5", "1"), cut("3", [5, 38]), cut("2", [45, 40])),
      step("1 brings it to the middle. 4 and 5 follow.", drib("1", [24, 42]), cut("3", [6, 20]), cut("2", [44, 20]), cut("4", [31, 60]), cut("5", [20, 72])),
      step("1 stops near the foul line. 2 cuts to the rim for the pass.", drib("1", [27, 24]), ...then(cut("2", [31, 9]), pass("1", "2"), cut("4", [19, 30]))),
      step("2 finishes. 3 rebounds, and 5 stays back on defense.", shot("2"), cut("3", [18, 9]), cut("5", [25, 48])),
    ]),
  make("Offense", "Intermediate", "Full court", "last-shot", "Full-Court Last Shot", "Four seconds left and the whole court to go. One long pass, one short one, shoot.",
    { "1": [18, 74], "2": [8, 34], "3": [16, 96], "4": [25, 52], "5": [42, 32] }, "3", [
      step("1 comes to the ball as a decoy. 4 sprints to the far foul line and 3 throws it long.", cut("1", [10, 85]), cut("4", [25, 22]), pass("3", "4")),
      step("4 catches and doesn't dribble. 2 runs right by for the short pass.", cut("2", [16, 17]), pass("4", "2"), cut("5", [35, 10])),
      step("2 shoots. 4 and 5 go for a tip-in.", shot("2"), cut("4", [25, 11]), cut("5", [31, 7])),
    ]),
];

const ZONE = [
  sample("swing", "Beginner", "Ball movement"),
  make("Zone offense", "Beginner", "Overload", "overload", "Overload the Side", "Put more players on one side than the zone can guard.",
    { "1": [25, 31], "2": [7, 21], "3": [43, 21], "4": [25, 17], "5": [33, 6.5], ...ZONE_23, x1: [19, 23], x2: [31, 23] }, "1", [
      step("1 passes to 3. The zone slides over.", pass("1", "3"), cut("4", [32, 15]), cut("x2", [39.5, 18.5]), cut("x1", [27, 19]), cut("x5", [29, 10]), cut("x3", [19, 10])),
      step("5 steps out to the corner. The low defender has to follow.", cut("5", [46, 7]), pass("3", "5"), cut("x4", [42.5, 9])),
      step("That leaves a gap. 4 dives into it.", cut("4", [34.5, 8], [35.5, 12]), pass("5", "4")),
      step("4 scores over one defender. 2 rebounds the back side.", shot("4"), cut("2", [15, 7])),
    ]),
  make("Zone offense", "Beginner", "Ball movement", "skip-pass", "Skip Pass", "Shift the zone to one side, then throw over the top of it.",
    { "1": [25, 31], "2": [7, 21], "3": [42, 23], "4": [4, 7], "5": [33, 17], ...ZONE_23 }, "1", [
      step("1 passes to 2 and the whole zone shifts.", pass("1", "2"), cut("x1", [11, 19.5]), cut("x2", [22, 19]), cut("x3", [8, 10]), cut("x5", [20, 9]), cut("x4", [30, 10])),
      step("3 slides into the open space. 2 skips it across.", cut("3", [43.5, 17]), pass("2", "3"), cut("x4", [38, 14])),
      step("3 catches ready to shoot. 5 seals for the rebound.", shot("3"), cut("5", [28, 8])),
    ]),
  make("Zone offense", "Intermediate", "Post play", "short-corner", "Short Corner", "Attack behind the zone, where nobody is looking.",
    { "1": [25, 31], "2": [7, 21], "3": [43, 21], "4": [25, 16.5], "5": [39, 4], ...ZONE_23, x1: [19, 23], x2: [31, 23] }, "1", [
      step("1 passes to 2. 5 runs the baseline behind the zone.", pass("1", "2"), cut("5", [12, 3.5], [25, 1]), cut("x1", [10.5, 18.5]), cut("x2", [23, 21]), cut("x3", [10.5, 11]), cut("x5", [21, 9.5]), cut("x4", [31, 10])),
      step("2 passes to 5 in the short corner. Two defenders turn to look.", pass("2", "5"), cut("x3", [13.5, 7.5]), cut("x5", [21, 6])),
      step("4 dives into the gap. 5 drops it off.", cut("4", [18.5, 11]), pass("5", "4")),
      step("4 shoots a short one. 3 crashes the far side.", shot("4"), cut("3", [33, 14])),
    ]),
  make("Zone offense", "Beginner", "Dribble penetration", "gap-attack", "Draw Two and Kick", "Dribble into a gap until two defenders step up, then pass to who they left.",
    { "1": [17, 29], "2": [35, 28], "3": [46, 9], "4": [4, 9], "5": [17, 7], ...ZONE_23 }, "1", [
      step("1 dribbles between the top two defenders. Both step in.", drib("1", [25, 24.5]), cut("x1", [22.5, 21]), cut("x2", [28, 21])),
      step("Now 2 is open. The low defender has to come up.", cut("2", [39, 23]), pass("1", "2"), cut("x4", [39, 17.5])),
      step("That opens the corner. One more pass to 3.", pass("2", "3"), cut("x5", [31, 9])),
      step("3 shoots. 5 rebounds weak side.", shot("3"), cut("5", [22, 7])),
    ]),
  make("Zone offense", "Intermediate", "Screening", "screen-the-zone", "Screen the Zone", "Zones can be screened too. Pin the low defender inside and shoot over the top.",
    { "1": [25, 31], "2": [7, 21], "3": [43, 21], "4": [25, 16], "5": [36, 6], ...ZONE_23, x1: [19, 23], x2: [31, 23] }, "1", [
      step("1 passes to 2 to pull the zone over.", pass("1", "2"), cut("x1", [10.5, 18.5]), cut("x2", [23, 20.5]), cut("x3", [8, 11]), cut("x5", [20, 9]), cut("x4", [30, 11])),
      step("Back to 1. 5 screens the low defender from the outside.", pass("2", "1"), scr("5", [33.5, 11.5]), cut("x1", [21, 26]), cut("x2", [27, 22])),
      step("3 drops to the corner behind the screen.", cut("3", [45, 8], [46.5, 15]), pass("1", "3")),
      step("3 shoots. 4 and 5 rebound.", shot("3"), cut("4", [28.5, 7.5])),
    ]),
];

const BLOB = [
  sample("box-blue", "Beginner", "Quick score"),
  sample("stack", "Beginner", "Safe entry"),
  make("Baseline inbounds", "Beginner", "Quick score", "blob-cross-screen", "Box Cross Screen", "One screen, one cut, one pass. A good first inbounds play for young teams.",
    { "1": [14, -1.8], "2": [18.5, 18], "3": [31.5, 18], "4": [18.5, 8], "5": [32, 8] }, "1", [
      step("4 goes across the lane to screen for 5. 2 and 3 clear out to the wings.", scr("4", [28.5, 8]), cut("2", [8, 21]), cut("3", [42, 21])),
      step("5 cuts over the screen to the ball side. 1 passes.", cut("5", [19.5, 7.5], [26, 12]), pass("1", "5")),
      step("5 goes up. 4 has inside position for the rebound.", shot("5"), cut("1", [10, 5])),
    ]),
  make("Baseline inbounds", "Intermediate", "Getting a shooter open", "blob-screen-screener", "Screen the Screener", "The defense helps on the first cut, which leaves the screener open.",
    { "1": [14, -1.8], "2": [18.5, 17], "3": [31.5, 17], "4": [18.5, 8], "5": [31.5, 7] }, "1", [
      step("4 pops to the corner. 3 comes down and screens for 5, who cuts to the ball.", cut("4", [4, 8]), scr("3", [28, 11]), ...then(cut("5", [19.5, 7], [26, 6]))),
      step("Now 2 screens for 3, who comes up to the open side.", scr("2", [23, 14]), ...then(cut("3", [15, 19], [23.5, 20]), pass("1", "3"))),
      step("3 shoots. 5 is under the rim and 1 steps in.", shot("3"), cut("1", [12, 5])),
    ]),
  make("Baseline inbounds", "Beginner", "Quick score", "blob-stack-split", "Stack Split and Dive", "Everyone in front leaves, and the third player walks into a layup.",
    { "1": [14, -1.8], "2": [19, 8], "3": [19, 12], "4": [19, 16], "5": [19, 20] }, "1", [
      step("2 sprints to the corner and 3 goes across the lane.", cut("2", [4, 9]), cut("3", [36, 11], [28, 14])),
      step("4 dives down the empty lane. 5 steps back for safety.", cut("4", [20, 6.5]), cut("5", [21, 29]), pass("1", "4")),
      step("4 lays it in. 3 rebounds.", shot("4"), cut("3", [30, 7])),
    ]),
  make("Baseline inbounds", "Beginner", "Isolation", "blob-four-across", "Four Across", "Spread everyone along the foul line and leave the space at the rim empty.",
    { "1": [14, -1.8], "2": [7, 17], "3": [43, 17], "4": [20, 18], "5": [31, 18] }, "1", [
      step("2 runs to the corner and calls for it. 5 steps out to pull a defender away.", cut("2", [4, 7]), cut("5", [35, 25])),
      step("4 takes two steps up, then turns and cuts hard to the rim.", cut("4", [21, 24]), ...then(cut("4", [20, 7], [23.5, 15]), pass("1", "4"))),
      step("4 finishes. 3 comes in to rebound.", shot("4"), cut("3", [30, 9])),
    ]),
  make("Baseline inbounds", "Intermediate", "Getting a shooter open", "blob-inbounder", "Shot for the Inbounder", "Defenders relax after the pass comes in. That's when the inbounder gets open.",
    { "1": [14, -1.8], "2": [40, 21], "3": [20, 18], "4": [18.5, 8], "5": [32, 9] }, "1", [
      step("4 pops to the corner for an easy pass. 3 goes to the wing.", cut("4", [4, 7]), cut("3", [8, 21]), pass("1", "4")),
      step("Swing it: 4 to 3 to 2 at the top.", cut("2", [27, 29]), pass("4", "3"), pass("3", "2")),
      step("5 sets a screen. 1 runs the baseline to the far corner.", scr("5", [37, 9]), ...then(cut("1", [45, 7.5], [32, 1]), pass("2", "1"))),
      step("1 shoots. 5 rebounds.", shot("1"), cut("5", [31, 8])),
    ]),
  make("Baseline inbounds", "Intermediate", "Beating a zone", "blob-zone", "Zone Middle Screen", "Most youth teams play zone on inbounds. Screen the middle player and cut behind.",
    { "1": [14, -1.8], "2": [32, 22], "3": [20, 11], "4": [25, 20], "5": [29.5, 11], x3: [16, 6.5], x5: [25, 7], x4: [35, 7], x1: [20, 15], x2: [31, 16] }, "1", [
      step("3 runs to the corner and pulls two defenders. 5 screens the middle.", cut("3", [4, 9], [12, 11]), cut("x3", [8.5, 7]), cut("x1", [12, 13]), scr("5", [25.5, 10.5]), cut("2", [27, 29])),
      step("4 cuts into the space they left.", cut("4", [19, 7.5], [19.5, 15]), pass("1", "4")),
      step("4 goes up quickly. 5 is ready for the rebound.", shot("4")),
    ]),
];

const SLOB = [
  make("Sideline inbounds", "Beginner", "Safe entry", "slob-safe", "Safe Stack Entry", "The first job on the sideline is keeping the ball. Get it in, then run your offense.",
    { "3": [-1, 21], "1": [17, 21], "4": [20.5, 21], "2": [44, 20], "5": [32, 9] }, "3", [
      step("4 screens for 1, who pops out to the ball.", scr("4", [18, 18]), ...then(cut("1", [11, 28], [16.5, 26]), pass("3", "1"))),
      step("1 brings it to the middle. 3 steps in and fills the corner.", drib("1", [25, 30]), cut("3", [4, 8])),
      step("4 comes up to the elbow and you're into your offense.", cut("4", [19, 20.5]), cut("5", [32, 19]), pass("1", "4")),
    ]),
  make("Sideline inbounds", "Beginner", "Quick score", "slob-give-go", "Inbound Give and Go", "Nobody guards the inbounder. Make them pay for it.",
    { "3": [-1, 20], "4": [19, 13], "1": [25, 30], "2": [44, 20], "5": [39, 7] }, "3", [
      step("4 flashes to the ball. 3 passes in.", cut("4", [11, 21]), pass("3", "4")),
      step("3 cuts straight to the rim and gets it back.", cut("3", [20, 8], [7, 12]), pass("4", "3")),
      step("3 lays it in. 5 rebounds the far side.", shot("3"), cut("5", [30, 7])),
    ]),
  make("Sideline inbounds", "Intermediate", "Quick score", "slob-back-screen", "Back Screen to the Rim", "Everyone looks at the ball while the real cut happens behind them.",
    { "3": [-1, 20], "1": [17, 28], "4": [19, 18], "2": [31, 20], "5": [33, 8] }, "3", [
      step("1 calls for the ball and 5 clears the lane.", cut("1", [14, 32]), cut("5", [45, 9])),
      step("4 sets a back screen. 2 cuts to the rim for the pass.", scr("4", [28, 17]), ...then(cut("2", [22, 8], [23.5, 17]), pass("3", "2"))),
      step("2 finishes. 4 follows for the rebound.", shot("2"), cut("4", [29, 9])),
    ]),
  make("Sideline inbounds", "Intermediate", "Ball screen", "slob-zipper", "Zipper into a Ball Screen", "Gets the ball to your point guard and goes straight into a pick and roll.",
    { "3": [-1, 20], "1": [18, 8], "4": [17, 19], "5": [32, 19], "2": [46, 8] }, "3", [
      step("4 screens down. 1 zips up to the top and catches.", scr("4", [15, 12]), ...then(cut("1", [20, 29], [21, 18]), pass("3", "1"))),
      step("5 comes up and screens on the ball.", scr("5", [23.5, 26.5]), cut("3", [4, 10])),
      step("1 turns the corner while 5 rolls.", drib("1", [35, 20], [29, 30.5]), ...then(cut("5", [28, 9], [25, 17]), pass("1", "5"))),
      step("5 scores. If the help came from the corner, 2 was open.", shot("5"), cut("4", [19, 8])),
    ]),
  make("Sideline inbounds", "Intermediate", "Late-game three", "slob-stagger", "Staggered Three", "For the last few seconds. Two screens for your best shooter.",
    { "3": [-1, 20], "1": [24, 29], "2": [32, 8], "4": [27, 17], "5": [16, 14] }, "3", [
      step("1 runs away from the ball and takes a defender along.", cut("1", [41, 27])),
      step("4 and 5 set two screens in a row. 2 runs off both.", scr("4", [22.5, 15]), scr("5", [16.5, 19]), ...then(cut("2", [14.5, 27.5], [24, 21]), pass("3", "2"))),
      step("2 squares up and shoots. 4 and 5 rebound.", shot("2"), cut("4", [28, 9]), cut("5", [20, 9])),
    ]),
];

const DEFENSE = [
  make("Defense", "Beginner", "Man-to-man", "shell-positions", "Man-to-Man: Where to Be", "On the ball, one pass away, or helping. Everyone moves while the ball is in the air.",
    { "1": [17, 29], "2": [33, 29], "3": [45, 12], "4": [5, 12], x1: [18, 25], x2: [28.5, 24.5], x3: [31, 13], x4: [10.5, 15.5] }, "1", [
      step("Ball at 1: x1 pressures, x2 and x4 are a step off, x3 helps. On the pass to 2, all four shift.", pass("1", "2"), cut("x2", [32, 25]), cut("x1", [21.5, 24.5]), cut("x3", [39.5, 15.5]), cut("x4", [19, 13])),
      step("Ball to the corner. x3 closes out, and the far side drops into the lane.", pass("2", "3"), cut("x3", [41, 11]), cut("x2", [35, 21]), cut("x1", [26, 18]), cut("x4", [23, 10])),
      step("Back to the top. Everyone recovers together.", pass("3", "2"), cut("x2", [32, 25]), cut("x1", [21.5, 24.5]), cut("x3", [39.5, 15.5]), cut("x4", [19, 13])),
      step("And across. Now x3 is the helper again.", pass("2", "1"), cut("x1", [18, 25]), cut("x2", [28.5, 24.5]), cut("x3", [31, 13]), cut("x4", [10.5, 15.5])),
    ]),
  make("Defense", "Intermediate", "Man-to-man", "baseline-help", "Help on a Baseline Drive", "The low helper stops the ball. The next player covers for the helper.",
    { "1": [25, 30], "2": [6, 21], "3": [43, 20], "4": [4, 7], x1: [28.5, 24], x2: [19, 18], x3: [39.5, 18], x4: [21, 9] }, "3", [
      step("3 beats x3 along the baseline. x4 steps across to stop it outside the lane.", drib("3", [38, 5], [44, 11]), cut("x3", [40, 9], [41, 14]), cut("x4", [33.5, 6])),
      step("x2 drops to protect the rim. x1 covers two on the weak side.", cut("x2", [19, 8]), cut("x1", [22, 19])),
      step("3 throws to the far corner. x2 sprints out and x4 gets back.", pass("3", "4"), cut("x2", [8, 7.5]), cut("x1", [11, 19]), cut("x4", [21, 9])),
    ]),
  make("Defense", "Beginner", "Zone", "zone-2-3", "2-3 Zone Slides", "Guard an area, not a player. All five shift on every pass.",
    { "1": [25, 31], "2": [6, 21], "3": [44, 21], "4": [25, 16], "5": [46, 6], x1: [21, 24.5], x2: [30, 23], x3: [12, 11], x5: [25, 9.5], x4: [38, 11] }, "1", [
      step("Ball to the wing. The near guard takes it, the other covers the high post.", pass("1", "3"), cut("x2", [40, 19]), cut("x1", [27, 19.5]), cut("x4", [39, 10]), cut("x5", [30, 9]), cut("x3", [20, 9])),
      step("Ball to the corner. The low player goes out and the middle takes the block.", pass("3", "5"), cut("x4", [42, 7]), cut("x2", [38.5, 15]), cut("x5", [33, 7.5]), cut("x3", [24, 8])),
      step("Back out to the wing.", pass("5", "3"), cut("x2", [40, 19]), cut("x4", [39, 10]), cut("x5", [30, 9]), cut("x3", [20, 9])),
      step("Up top. The far guard steps up to the ball.", pass("3", "1"), cut("x1", [24, 27]), cut("x2", [31, 20]), cut("x4", [37, 11]), cut("x5", [25, 9.5]), cut("x3", [13, 11])),
      step("Other wing. Same slides, opposite side.", pass("1", "2"), cut("x1", [10, 19]), cut("x2", [23, 19.5]), cut("x3", [11, 10]), cut("x5", [20, 9]), cut("x4", [30, 9])),
    ]),
  make("Defense", "Intermediate", "Zone", "zone-1-3-1", "1-3-1 Corner Trap", "Long arms and quick feet. Trap the corner and make them throw over you.",
    { "1": [25, 32], "2": [6, 22], "3": [44, 22], "4": [16, 11], "5": [46, 6], x1: [25, 28], x2: [12, 20], x5: [25, 17], x3: [38, 20], x4: [25, 7] }, "1", [
      step("Ball to the wing. The near wing steps out and x4 runs the baseline.", pass("1", "3"), cut("x3", [40.5, 19.5]), cut("x1", [36, 24.5]), cut("x5", [31, 14]), cut("x2", [21, 14]), cut("x4", [37, 7])),
      step("Ball to the corner: trap it. The other three cover the nearest passes.", pass("3", "5"), cut("x4", [42.5, 4.5]), cut("x3", [44, 10]), cut("x1", [39.5, 19]), cut("x5", [34, 8]), cut("x2", [24, 10])),
      step("If they escape the trap, sprint back to your spots.", pass("5", "3"), cut("x3", [40.5, 18.5]), cut("x1", [35, 25]), cut("x5", [31, 14]), cut("x2", [21, 14]), cut("x4", [37, 7])),
    ]),
  make("Defense", "Intermediate", "Ball screens", "hedge", "Hedge a Ball Screen", "The big steps out just long enough for the guard to get back in front.",
    { "1": [25, 31], "5": [32, 18], "2": [6, 20], x1: [25, 27], x5: [31, 14.5], x2: [14, 17] }, "1", [
      step("5 comes to screen. x5 follows and calls it out.", scr("5", [28.7, 27]), cut("x5", [31, 23])),
      step("x5 jumps out to turn the dribbler back. x1 fights over the screen.", drib("1", [35, 29.5], [30, 32]), cut("x5", [36, 25.5]), cut("x1", [30.5, 30.5], [26.5, 30.5])),
      step("5 rolls. x2 bumps the roller, x1 is back on the ball and x5 recovers.", cut("5", [28, 8.5]), cut("x2", [23, 10]), cut("x1", [33.5, 26]), cut("x5", [30, 12.5])),
      step("x5 has 5 again, so x2 goes back to 2.", cut("x5", [27.5, 12]), cut("x2", [13, 17])),
    ]),
  make("Defense", "Beginner", "Rebounding", "box-out", "Box Out on the Shot", "Find them, hit them, then go get it. The defense isn't finished until you have the ball.",
    { "1": [25, 30], "2": [7, 20], "3": [43, 20], "5": [34, 9], x1: [25, 26], x2: [14, 17], x3: [36, 17], x5: [30.5, 9.5] }, "1", [
      step("The shot goes up. Every defender finds a player, not the ball.", shot("1"), cut("x2", [10.5, 17.5]), cut("x3", [39.5, 17.5])),
      step("Get low and make contact. Keep them behind you.", cut("2", [14, 14]), cut("x2", [17, 12]), cut("3", [36.5, 14.5]), cut("x3", [34, 12.5]), cut("5", [32, 8.5]), cut("x5", [29, 7.5]), cut("1", [25, 21]), cut("x1", [25, 17.5])),
      step("Now go to the ball with two hands.", cut("x5", [27.5, 7]), cut("x2", [20, 9])),
    ]),
  make("Defense", "Intermediate", "Full court", "press-1-2-1-1", "1-2-1-1 Press", "Trap the first pass in the corner. Gamble in the backcourt, never near your own basket.",
    { ...PRESS, ...DIAMOND }, "3", [
      step("Let the pass go to the corner, then x1 and x2 trap. x3 takes the middle and x4 the sideline.", cut("1", [8, 88]), pass("3", "1"), cut("x1", [12.5, 85]), cut("x2", [7, 82.5]), cut("x3", [24, 78]), cut("x4", [10, 62]), cut("x5", [25, 41], [19, 33])),
      step("The ball goes back to 3. x1 chases and everyone slides over.", cut("3", [24, 91]), pass("1", "3"), cut("x1", [20, 87]), cut("x3", [30, 84]), cut("x2", [15, 77]), cut("x4", [25, 67]), cut("x5", [25, 45])),
      step("Over to 2: x3 and x1 trap this side, with the same jobs behind them.", cut("2", [42, 84]), pass("3", "2"), cut("x3", [38, 80.5]), cut("x1", [37, 88.5]), cut("x4", [41, 64]), cut("x2", [25, 76])),
      step("If they beat the trap, stop pressing. Everyone sprints back to the lane.", cut("4", [31, 58]), pass("2", "4"), cut("x5", [25, 9], [31, 28]), cut("x4", [30, 46]), cut("x2", [18, 15]), cut("x1", [31, 28]), cut("x3", [36, 14], [42, 48])),
    ]),
  make("Defense", "Beginner", "Full court", "press-2-2-1", "2-2-1 Press", "A safer press. It slows them down and steers the ball to the sideline.",
    { "3": [16, 96], "1": [14, 85], "2": [36, 86], "4": [25, 64], "5": [25, 36], x1: [16, 76], x2: [34, 76], x3: [14, 56], x4: [36, 56], x5: [25, 24] }, "3", [
      step("Let them pass it in. x1 stays in front and x2 guards the middle.", cut("1", [11, 89]), pass("3", "1"), cut("x1", [13, 81]), cut("x2", [27, 78])),
      step("x1 steers 1 up the sideline. No reaching.", drib("1", [6, 66]), cut("x1", [9.5, 61]), cut("x2", [19, 67]), cut("x3", [12, 46]), cut("x4", [26, 53]), cut("3", [18, 90])),
      step("Just past half court, x3 steps up and x1 closes in. Trap!", drib("1", [5, 43]), cut("x3", [8, 38]), cut("x1", [9.5, 48]), cut("x2", [18, 51]), cut("x4", [20, 40]), cut("x5", [13, 23])),
      step("They pass out of it, so drop into your 2-3 zone.", pass("1", "4"), cut("x3", [12, 12]), cut("x1", [18, 25]), cut("x5", [25, 10]), cut("x4", [38, 12], [30, 24]), cut("x2", [32, 27], [31, 42])),
    ]),
];

const DRILLS = [
  make("Drill", "Beginner", "Shooting", "two-line-layups", "Two-Line Layups", "Go at game speed. Switch sides after two minutes so everyone uses both hands.",
    { "1": [40, 32], "3": [44, 36], "2": [10, 32], "4": [6, 36] }, "1", [
      step("1 dribbles in for a layup. 2 runs in from the other line.", drib("1", [28.5, 8], [35, 19]), cut("2", [19, 10], [13, 20])),
      step("1 finishes off the board. 2 rebounds before it hits the floor.", shot("1"), cut("2", [23, 9])),
      step("Join the end of the other line. 3 and 4 step up.", cut("1", [6, 36], [9, 11]), cut("2", [44, 36], [38, 22]), cut("3", [40, 32]), cut("4", [10, 32])),
    ]),
  make("Drill", "Beginner", "Shooting", "mikan", "Mikan Drill", "Thirty seconds without stopping. Keep the ball above your shoulders.",
    { "1": [25, 12] }, "1", [
      step("Step to the right side, off the left foot.", drib("1", [28.5, 7.5])),
      step("Lay it off the board with the right hand.", shot("1")),
      step("Catch it out of the net, step across, and finish with the left. Repeat.", cut("1", [21.5, 7.5], [25, 10])),
    ]),
  make("Drill", "Beginner", "Shooting", "five-spot", "Five-Spot Shooting", "Make three at each cone before you move on. Feet set before the ball arrives.",
    { "1": [29, 9], "2": [25, 17] }, "2", [
      step("1 sprints to the first spot. 2 passes on time.", cut("1", [43.5, 8]), pass("2", "1")),
      step("1 shoots. 2 rebounds.", shot("1"), cut("2", [25, 9.5])),
      step("On to the next spot, all the way around.", cut("1", [38.5, 19], [43, 14.5]), cut("2", [25, 17])),
    ], [[46.5, 7], [41, 21], [25, 28], [9, 21], [3.5, 7]]),
  make("Drill", "Beginner", "Passing", "give-go-lines", "Give and Go Lines", "Pass, cut, finish, change lines. Call for the ball every time.",
    { "1": [25, 29], "3": [25, 34], "2": [42, 20], "4": [46, 23] }, "1", [
      step("1 passes to 2.", pass("1", "2")),
      step("1 takes a step away, then cuts to the rim for the return pass.", cut("1", [28, 8], [23, 18]), pass("2", "1")),
      step("1 finishes. 2 rebounds.", shot("1"), cut("2", [31, 10])),
      step("Switch lines. 3 and 4 are next.", cut("1", [46, 23], [44, 9]), cut("2", [25, 34], [17, 24]), cut("3", [25, 29]), cut("4", [42, 20])),
    ]),
  make("Drill", "Beginner", "Passing", "triangle-passing", "Pass and Follow", "Follow your pass to the next line. Step into every pass.",
    { "1": [14, 27], "4": [10, 30], "2": [36, 27], "3": [25, 11] }, "1", [
      step("1 passes to 2 and follows it.", pass("1", "2"), cut("1", [32.5, 29], [23, 31])),
      step("2 passes to 3 and follows. 4 steps up.", pass("2", "3"), cut("2", [28.5, 13]), cut("4", [14, 27])),
      step("3 passes to 4 and follows. Keep it going, then add a second ball.", pass("3", "4"), cut("3", [16, 23.5])),
    ]),
  make("Drill", "Beginner", "Passing", "monkey-middle", "Pass Around a Defender", "Fake a pass to make a pass. No lobs over the top.",
    { "1": [14, 22], "2": [36, 22], x1: [18, 22] }, "1", [
      step("x1 pressures with active hands. 1 fakes high and passes low.", pass("1", "2"), cut("x1", [32, 22], [25, 19.5])),
      step("x1 sprints to pressure 2. 2 fakes and passes back.", pass("2", "1"), cut("x1", [18, 22], [25, 24.5])),
      step("If x1 touches the ball, whoever threw it goes in the middle.", pass("1", "2"), cut("x1", [32, 22], [25, 19.5])),
    ]),
  make("Drill", "Intermediate", "Passing", "three-man-weave", "Three-Man Weave", "Pass and go behind the player you passed to. No dribbles.",
    { "1": [25, 43], "2": [10, 43], "3": [40, 43] }, "1", [
      step("1 passes to 3 and runs behind.", cut("3", [30, 34]), pass("1", "3"), cut("1", [42, 29], [37, 40])),
      step("3 passes to 2 and runs behind.", cut("2", [23, 26], [11, 32]), pass("3", "2"), cut("3", [9, 19], [16, 32])),
      step("2 finds 1 cutting in for the layup.", cut("1", [29, 9], [38, 18]), pass("2", "1")),
      step("1 finishes and 3 rebounds. Go again the other way.", shot("1"), cut("3", [20, 9])),
    ]),
  sample("cone-weave", "Beginner", "Dribbling"),
  make("Drill", "Beginner", "Defense", "zig-zag", "Zig-Zag Slides", "Offense goes half speed. Defense stays in front and never crosses their feet.",
    { "1": [5, 43], x1: [8, 40] }, "1", [
      step("1 dribbles to the first cone. x1 slides and stays a step ahead.", drib("1", [19, 34]), cut("x1", [21, 30.5])),
      step("1 changes hands. x1 drops the back foot and slides the other way.", drib("1", [6, 25]), cut("x1", [6, 21], [15, 25])),
      step("Change again. Then switch offense and defense.", drib("1", [19, 16]), cut("x1", [20.5, 12.3])),
    ], [[22, 35], [3, 26.5], [22.5, 16.5]]),
  make("Drill", "Beginner", "Defense", "closeout", "Closeout and Contain", "Sprint halfway, then short choppy steps with a hand up.",
    { "1": [25, 29], "2": [42, 20], x1: [25, 9] }, "1", [
      step("1 passes to 2. x1 sprints out on the pass.", pass("1", "2"), cut("x1", [38.5, 17.5])),
      step("2 drives. x1 slides to cut off the lane.", drib("2", [38, 9], [42, 14]), cut("x1", [34, 9], [36.5, 14])),
      step("Play it out, then rotate: offense to defense, defense to the line.", cut("x1", [34.5, 7.5])),
    ]),
  make("Drill", "Beginner", "1-on-1", "wing-one-on-one", "1-on-1 from the Wing", "Three dribbles at most. Winner stays on.",
    { "2": [25, 29], "1": [42, 21], x1: [38, 18.5] }, "2", [
      step("2 passes to 1 and the game is live.", pass("2", "1")),
      step("1 attacks the front foot of the defender.", drib("1", [32, 9], [35, 20.5]), cut("x1", [28.5, 11], [33, 16])),
      step("1 finishes through contact. x1 contests with a hand straight up.", shot("1"), cut("x1", [28.5, 8.5])),
    ]),
  make("Drill", "Intermediate", "Post play", "post-entry", "Post Entry and Move", "Pass to the hand away from the defender. The post reads and goes.",
    { "1": [42, 18], "5": [32, 11], x5: [28.5, 10.5] }, "1", [
      step("5 seals and shows a target hand. 1 passes in.", cut("5", [33, 8.5]), cut("x5", [29.5, 9.5]), pass("1", "5")),
      step("1 cuts through. 5 drop steps to the baseline.", cut("1", [15, 12], [27, 19]), drib("5", [28, 5.5])),
      step("5 finishes with two hands. Add a kick-out pass next time.", shot("5")),
    ]),
  make("Drill", "Beginner", "Fast break", "two-on-one", "2-on-1 Fast Break", "Make the defender choose. If they stay, score. If they come, pass.",
    { "1": [17, 42], "2": [33, 42], x1: [25, 13] }, "1", [
      step("1 and 2 attack with wide spacing.", drib("1", [17, 22]), cut("2", [34, 22])),
      step("1 drives at the defender, who has to step over.", drib("1", [18, 12]), cut("x1", [21, 9.5]), cut("2", [34, 13])),
      step("1 bounces it to 2 for the layup.", cut("2", [29, 8]), pass("1", "2")),
      step("2 finishes. Next group goes right away.", shot("2")),
    ]),
  make("Drill", "Intermediate", "Fast break", "three-on-two", "3-on-2 Fast Break", "Stop the ball at the foul line, then make two quick passes.",
    { "1": [25, 40], "2": [10, 40], "3": [40, 40], x1: [25, 17], x2: [25, 9] }, "1", [
      step("Fill three lanes. 1 stops at the foul line.", drib("1", [25, 21.5]), cut("2", [8, 19]), cut("3", [42, 19])),
      step("1 passes to 3. The low defender goes out and the top one drops.", pass("1", "3"), cut("x2", [38, 15.5]), cut("x1", [24, 10])),
      step("1 steps to the open elbow and gets it back.", cut("1", [30, 18]), pass("3", "1")),
      step("1 shoots. 2 rebounds.", shot("1"), cut("2", [18, 8])),
    ]),
  make("Drill", "Intermediate", "Full court", "full-weave", "Full-Court Weave", "Pass and go behind, baseline to baseline. The ball never touches the floor.",
    { "1": [25, 92], "2": [9, 92], "3": [41, 92] }, "1", [
      step("1 passes to 3 and runs behind.", cut("3", [31, 76]), pass("1", "3"), cut("1", [42, 64], [40, 82])),
      step("3 passes to 2 and runs behind.", cut("2", [20, 58], [9, 74]), pass("3", "2"), cut("3", [8, 46], [15, 67])),
      step("2 passes to 1 and runs behind.", cut("1", [30, 38], [42, 50]), pass("2", "1"), cut("2", [42, 26], [36, 48])),
      step("1 finds 3 cutting in for the layup.", cut("3", [21, 9], [9, 22]), pass("1", "3")),
      step("3 finishes and 2 rebounds. Turn around and weave back.", shot("3"), cut("2", [31, 9]), cut("1", [25, 26])),
    ]),
  make("Drill", "Beginner", "Full court", "full-zig-zag", "Full-Court Zig-Zag", "Up one side and back the other. Stay low, turn the dribbler, and don't reach.",
    { "1": [6, 90], x1: [9, 85] }, "1", [
      step("1 dribbles to the first cone at half speed. x1 slides in front.", drib("1", [20, 76]), cut("x1", [21, 71])),
      step("Change hands. x1 drops the back foot and slides the other way.", drib("1", [6, 62]), cut("x1", [7.5, 57], [15, 65])),
      step("Same again. Beat the dribbler to the spot.", drib("1", [20, 48]), cut("x1", [21, 43], [13, 51])),
      step("One more turn, then switch jobs and come back on the other side.", drib("1", [6, 34]), cut("x1", [7.5, 29], [15, 37])),
    ], [[24.5, 77], [2, 63], [24.5, 49], [2, 35]]),
];

export const LIBRARY: LibraryPlay[] = [...OFFENSE, ...ZONE, ...BLOB, ...SLOB, ...DEFENSE, ...DRILLS];
