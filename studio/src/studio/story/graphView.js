// Drawing the story graph (S-21): one SVG, a box for each node and an arrow for each edge. The arithmetic is graph.ts;
// this file only makes elements, so a test can drive it through the stand-in page (tests/support/fakedom.ts).
//
// A node is a button: it takes focus, and Enter or Space or a click selects it, which opens its editor. What the
// doctor found can never happen is drawn with a dashed outline and a leading "!" as well as a colour, so it reads
// without colour, and its label says so.

import {                                                 NODE_SIZE } from './graph.js';

const SVG = 'http://www.w3.org/2000/svg';

const KIND_LABEL                                     = {
  flag: 'flag', counter: 'counter', task: 'task', event: 'event', item: 'item', beacon: 'beacon', entity: 'person or thing', undeclared: 'undeclared name',
};

                                   
                                                                
                                
                                                                  
                                   
 

const make = (tag        , attrs                                            = {}, text         )             => {
  const e = document.createElementNS(SVG, tag)              ;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
};

/** The words a node shows: its label, shortened to fit its box. */
export const shortLabel = (label        , max = 24)         => (label.length <= max ? label : `${label.slice(0, max - 1)}…`);

/** What a screen reader says of a node. */
export const nodeDescription = (n           )         => `${KIND_LABEL[n.kind]} ${n.label}${n.stuck ? ', can never happen' : ''}`;

/** Fill `host` with the graph. */
export function renderGraph(host             , graph            , options                  )       {
  const { width, height, gapX } = { ...NODE_SIZE, ...graph };
  const svg = make('svg', { class: 'story-graph', viewBox: `-8 -8 ${Math.max(width, 1) + 16} ${Math.max(height, 1) + 16}`, width: Math.max(width, 1) + 16, height: Math.max(height, 1) + 16, role: 'group', 'aria-label': `The story: ${graph.nodes.length} things and ${graph.edges.length} links between them` });
  const defs = make('defs');
  const arrow = make('marker', { id: 'story-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  arrow.append(make('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'story-arrowhead' }));
  defs.append(arrow);
  svg.append(defs);
  const at = new Map(graph.nodes.map(n => [n.id, n]));
  const links = make('g', { class: 'story-edges' });
  for (const e of graph.edges) {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) continue;
    const x1 = a.x + NODE_SIZE.width;
    const y1 = a.y + NODE_SIZE.height / 2;
    const x2 = b.x;
    const y2 = b.y + NODE_SIZE.height / 2;
    const bend = Math.max(gapX / 2, Math.abs(x2 - x1) / 2);
    const back = x2 <= x1;
    // A link that runs back to an earlier column leaves by the left of its start and arrives at the right of its end, round the nodes.
    const d = back
      ? `M ${a.x} ${y1} C ${a.x - bend} ${y1}, ${b.x + NODE_SIZE.width + bend} ${y2}, ${b.x + NODE_SIZE.width} ${y2}`
      : `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
    const path = make('path', { d, class: `story-edge story-edge-${e.how}`, 'marker-end': 'url(#story-arrow)', 'data-from': e.from, 'data-to': e.to, 'data-how': e.how });
    path.append(make('title', {}, `${a.label} ${e.how === 'sets' ? 'sets' : 'is read by'} ${b.label}${e.count > 1 ? ` (${e.count} places)` : ''}`));
    links.append(path);
  }
  svg.append(links);
  for (const n of graph.nodes) {
    const g = make('g', {
      class: `story-node story-node-${n.kind}${n.stuck ? ' story-stuck' : ''}${options.current === n.id ? ' story-chosen' : ''}`,
      role: 'button',
      tabindex: 0,
      'aria-label': nodeDescription(n),
      'data-node': n.id,
      'data-kind': n.kind,
      'data-stuck': String(n.stuck),
    });
    g.append(make('title', {}, `${nodeDescription(n)}. Open its editor.`));
    g.append(make('rect', { x: n.x, y: n.y, width: NODE_SIZE.width, height: NODE_SIZE.height, rx: n.kind === 'event' || n.kind === 'task' ? 3 : 15 }));
    g.append(make('text', { x: n.x + 10, y: n.y + NODE_SIZE.height / 2 + 4 }, `${n.stuck ? '! ' : ''}${shortLabel(n.label, n.stuck ? 22 : 24)}`));
    const choose = ()       => options.select(n);
    g.addEventListener('click', choose);
    g.addEventListener('keydown', (event               ) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        choose();
      }
    });
    svg.append(g);
  }
  host.replaceChildren(svg);
}

/** The key under a graph: what each kind of box is, and what the dashed outline means. */
export function graphLegend()                                                                          {
  return [
    { kind: 'event', text: 'event' },
    { kind: 'entity', text: 'person or thing with a script' },
    { kind: 'flag', text: 'flag or counter' },
    { kind: 'task', text: 'task' },
    { kind: 'item', text: 'item' },
    { kind: 'beacon', text: 'beacon' },
    { kind: 'stuck', text: 'dashed, with a !: the doctor found it can never happen' },
  ];
}
