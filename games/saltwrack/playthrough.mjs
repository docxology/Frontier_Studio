// The plan for the scripted playthrough of Saltwrack (tools/playthrough/index.mjs). It is a list of goals in
// the order a player would meet them; the studio's player walks, talks, fights and rests to reach each one.
// Every coordinate below is a tile of the map named beside it. Run it with
//   node tools/frontier.mjs playthrough saltwrack

/** The recording each view's playthrough is written to, under recordings/. */
export const recordings = { topdown: 'playthrough.json', chase: 'playthrough-chase.json', firstperson: 'playthrough-firstperson.json' };

/** The one place to rest: the bench on the strand (an entity of maps/strand.json). */
export const rest = { strand: 'bench' };

export function goals(ctx) {
  const { challenge, flagSet, go, talk } = ctx;
  return [
    talk('strand', 'marl'),
    talk('strand', 'bench'), // the one rest point
    talk('strand', 'washed-stone'), // the end of the sandbar spur, (13, 2)
    talk('strand', 'stake-a', flagSet('stake-a')),
    talk('strand', 'stake-b', flagSet('stake-b')),
    challenge('strand', 'ketta', ctx, 5),
    talk('strand', 'stake-c', flagSet('stake-c')),
    talk('strand', 'marl', flagSet('key-given')),
    talk('strand', 'sluice', flagSet('sluice-open')),
    challenge('saltpans', 'orrin', ctx, 8),
    go('saltpans', [10, 2]), // the pans' marker
    go('saltpans', [8, 12]), // the foot of the tall stake
    talk('headland', 'head-sign'),
    go('headland', [12, 7]), // the end of the planks on the Heron Line
    go('headland', [15, 11]), // the sea-mark
    talk('headland', 'heron-bell', flagSet('coast-awake')),
  ];
}
