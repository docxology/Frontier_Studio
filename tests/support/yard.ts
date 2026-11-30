// A small game for tests of the story: a yard with a fence, a gate in the fence that opens only to a key, a keeper who
// holds the key, a beacon beyond the gate and a task that wants the key. Where the keeper stands decides whether the
// game can be finished: beyond the gate, the key is locked in with the door it opens.

import { encodeMap, type DecodedMap } from '../../src/content/map.ts';
import type { Project } from '../../src/content/project.ts';
import { readProject } from './project.ts';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export interface Yard {
  readonly project: Project;
  readonly maps: Record<string, unknown>;
}

/**
 * A yard sixteen tiles wide: the player begins in the west, a gate stands in the only gap of a fence in the middle, and a
 * beacon lies to the east. The keeper holds the key that opens the gate: `keeperAt` is the tile they stand on.
 */
export function yard(keeperAt: number, edit: (stored: Record<string, any>, yard: Record<string, any>) => void = () => {}): Yard {
  const { stored } = readProject();
  const project: Record<string, any> = clone(stored);
  const w = 16;
  const h = 16;
  const cells = w * h;
  const decoded: DecodedMap = {
    name: 'yard',
    width: w,
    height: h,
    tileset: project.tilesets[0].id,
    regions: [{ name: 'Yard', hue: 100 }],
    ground: new Uint8Array(cells),
    objects: new Uint8Array(cells).fill(255),
    collision: Uint8Array.from({ length: cells }, (_, i) => (i % w === 8 && Math.floor(i / w) !== 8 ? 1 : 0)),
    regionIds: new Uint8Array(cells),
    encounters: new Uint8Array(cells),
    entities: [
      { id: 'gate', kind: 'door', x: 8, y: 8, blocks: true, script: [{ when: { flag: 'item:lock-key' }, steps: [{ do: 'hide', entity: 'gate' }] }] },
      { id: 'keeper', kind: 'person', x: keeperAt, y: 8, blocks: true, script: [{ when: { flag: 'item:lock-key', value: 0 }, steps: [{ do: 'give', item: 'lock-key' }] }] },
    ],
  };
  decoded.objects[8 * w + 14] = 7; // the beacon
  const file: Record<string, any> = encodeMap(decoded) as unknown as Record<string, any>;
  Object.assign(project, {
    world: { maps: ['yard'], start: { map: 'yard', x: 1, y: 8 } },
    flags: [],
    tasks: [{ id: 'open-gate', name: 'Open the gate', region: null, when: { flag: 'item:lock-key' } }],
    events: [],
  });
  delete project.items;
  delete project.encounters;
  edit(project, file);
  return { project: project as unknown as Project, maps: { yard: file } };
}

