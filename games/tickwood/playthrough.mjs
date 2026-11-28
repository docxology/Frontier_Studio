// Tickwood's plan for the whole-game playthrough (tools/playthrough/index.mjs): everything the game asks, in the order a
// player would do it, played from above, from behind and in first person. The helpers that walk, talk, fight and rest
// are the studio's and are handed to `goals`; this file is only the list of goals, two goals of its own, and where to rest.
//
// The three shrines are the part that differs between views. Each shrine's answer is easy to read in one view and
// hidden in the other two (README.md says how). The plan reads it in its own view, and in the two other views it
// finds the answer the way a player would who could not read it: it sets a dial, strikes the gong, reads how many notes
// rang true (the counter `<shrine>-hits`) and keeps what rang truer. So every recording reaches the ending, and the
// two that did not read a shrine show that the shrine could be opened by trying.

import { ESCAPEMENT, EYE, HOLLOW, PLAN, SHOULDER } from './build/layout.mjs';

/** The recordings the plan makes, by view. */
export const recordings = { topdown: 'playthrough.json', chase: 'playthrough-chase.json', firstperson: 'playthrough-firstperson.json' };

/** Where to rest on each map that has somewhere to. */
export const rest = { hollow: 'winders-cot' };

/** A counter or flag of the game, read from the state. */
const value = (d, id) => d.state.progress.flags[id] ?? 0;

/** The goal of standing on a plateau by the ladder: walks to the ladder's foot, and is done once the warp has put the player on the plateau. */
function climb() {
  const { x0, y0, x1, y1 } = HOLLOW.plateau;
  const up = d => {
    const [x, y] = d.anchor();
    return d.map === 'hollow' && x >= x0 && x <= x1 && y >= y0 && y <= y1;
  };
  return { label: 'climb the ladder to the plateau', done: up, act: d => { if (d.towards('hollow')) d.walkTo(HOLLOW.ladder); } };
}

/**
 * Open a shrine: set its three dials and strike its gong until the seal opens. In the view that reads the shrine the
 * dials are set to the answer. In the other views the answer is found by trying: strike the gong with the dials as
 * they are, turn one dial to its next number and strike again; the note count says whether that was better, worse or
 * no change, and so which of the three numbers is right.
 */
function open(ctx, map, name, code, readingView) {
  const { talk } = ctx;
  const dial = (d, i) => value(d, `${name}-d${i}`);
  const hits = d => value(d, `${name}-hits`);
  /** Turns dial `i` until it shows `n`: one interaction turns it one number on. */
  const turn = (i, n) => talk(map, `${name}-dial-${i}`, d => dial(d, i) === n);
  const ring = () => talk(map, `${name}-gong`);
  /** The state last seen; the generators below read it after each goal they yield is done. */
  let now = null;
  function* knowing() {
    for (let i = 1; i <= 3; i++) yield turn(i, code[i - 1]);
    yield ring();
  }
  function* trying() {
    yield ring();
    let best = hits(now);
    for (let i = 1; i <= 3; i++) {
      const was = dial(now, i);
      const to = (was % 3) + 1;
      yield turn(i, to);
      yield ring();
      const h = hits(now);
      if (h > best) best = h;
      else if (h < best) {
        // What it showed before was right: put it back.
        yield turn(i, was);
        yield ring();
      } else {
        // Neither was right, so the third number is.
        yield turn(i, [1, 2, 3].find(n => n !== was && n !== to));
        yield ring();
        best = hits(now);
      }
    }
    yield ring();
  }
  let run = null;
  let sub = null;
  return {
    label: `open the ${name} seal`,
    done: d => value(d, `${name}-solved`) === 1,
    act(d) {
      if (!d.towards(map)) return;
      now = d;
      run ??= d.view === readingView ? knowing() : trying();
      for (;;) {
        if (sub === null) {
          const r = run.next();
          if (r.done) throw new Error(`the ${name} shrine did not open after every dial was set`);
          sub = r.value;
        }
        if (!sub.done(d)) return void sub.act(d);
        sub = null;
      }
    },
  };
}

/** The goals, in order. `ctx` holds the game's `maps` and `project`, and the studio's goal builders. */
export function goals(ctx) {
  const { challenge, flagSet, go, level, talk } = ctx;
  return [
    // Mossgear: the elder's key, a rest on the cot, the ferrier, the first lamp.
    talk('hollow', 'elder', flagSet('met-elder')),
    talk('hollow', 'winders-cot'),
    talk('hollow', 'lens-pane'),
    challenge('hollow', 'ferrier', ctx, 5),
    go('hollow', HOLLOW.mossBeacon),
    talk('hollow', 'elder'),
    // The Plan Court is read from above.
    open(ctx, 'plan-court', 'plan', PLAN.code, 'topdown'),
    // Brassfall: the ladder, the gantry lamp, the tallyman (and the loose plate on the way).
    climb(),
    talk('hollow', 'plateau-reader'),
    go('hollow', HOLLOW.gantryBeacon),
    // Brassfall's own fern (zone 2) is the place to train: the nearest fern is the Oilmere's, whose creatures are a level above the party.
    level(6, 'hollow', 2),
    challenge('hollow', 'tallyman', ctx, 6),
    // The Shoulder Garden is read from behind, by the chase camera.
    go('shoulder-garden', SHOULDER.stone),
    open(ctx, 'shoulder-garden', 'shoulder', SHOULDER.code, 'chase'),
    // Oilmere: a warm stove, the drover, the mere lamp.
    talk('hollow', 'stove'),
    // The drover is the hard fight: the garden's fern (zone 5) gives the levels. A first try may still lose, and then two more levels are asked for.
    level(8, 'shoulder-garden', 5),
    challenge('hollow', 'drover', ctx, 9),
    go('hollow', HOLLOW.mereBeacon),
    // The Eye Halls are read in first person.
    open(ctx, 'eye-halls', 'eye', EYE.code, 'firstperson'),
    // The gate, the last lamp, the Escapement.
    talk('hollow', 'gatekeeper', flagSet('gate-open')),
    go('escapement', ESCAPEMENT.beacon),
    talk('escapement', 'escapement', flagSet('journey-complete')),
    // The cable back to the hollow, and a last word with the elder.
    talk('escapement', 'homeward-cable'),
    talk('hollow', 'elder'),
  ];
}
