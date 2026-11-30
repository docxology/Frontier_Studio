// Things that stand on the map: signs, people, items, creatures in the open and doors.
// An entity is a thing at a place with a facing and a behaviour. This module is pure
// data and queries; the step (src/sim) moves and resolves them, and the views draw them.
//
// `EntityDef` is the stored form (a tile, a compass word); `Entity` is the live form the
// game state holds (a world position, a facing in radians). The map file stores defs.

import * as trig from '../core/trig.ts';

export type Facing = 'north' | 'east' | 'south' | 'west';

/** Facing in radians for each compass word: 0 is east and a quarter turn is south (y grows downward), as for the player. */
export const FACING_ANGLE: Readonly<Record<Facing, number>> = { east: 0, south: Math.PI / 2, west: Math.PI, north: -Math.PI / 2 };

export const FACINGS: readonly Facing[] = ['north', 'east', 'south', 'west'];

/** What an entity does when the player interacts with it. Only text so far. */
export interface EntityInteraction {
  readonly text: string;
}

/** How well a challenger fights; the policy for each level is src/rules/opponent.ts. */
export type ChallengerSkill = 'novice' | 'steady' | 'keen';

/** A person who battles on sight (docs/PROJECT_FORMAT.md): what they see, who they bring, what they say and what records their defeat. */
export interface ChallengerDef {
  /** How many tiles along the facing the challenger sees, from 1. Walls and blocking entities stop the line. */
  readonly sight: number;
  /** The creatures they bring, in order: a species id and a level. */
  readonly party: readonly { readonly species: string; readonly level: number }[];
  readonly skill: ChallengerSkill;
  /** Said when the player is noticed, before the battle. */
  readonly before: string;
  /** Said when the player talks to them once they are defeated. */
  readonly after: string;
  /** The id of the project flag that records the defeat. */
  readonly flag: string;
}

/** The kinds of thing the engine knows how to draw and place by default, as a runtime list; an author may use any other lowercase name as a kind of their own. */
export const ENTITY_KINDS = ['sign', 'person', 'item', 'creature', 'door'] as const;
export type EntityKind = (typeof ENTITY_KINDS)[number];

/** The stored form of an entity, as the map file lists it. */
export interface EntityDef {
  /** Unique within the map. */
  readonly id: string;
  /** What sort of thing it is: one of `ENTITY_KINDS` or a name of the author's own. */
  readonly kind: string;
  /** The tile it stands on. */
  readonly x: number;
  readonly y: number;
  /** Absent means south. */
  readonly facing?: Facing;
  /** Whether the player cannot walk through it. Absent means the kind's default. */
  readonly blocks?: boolean;
  /** The picture to draw it with. Absent means the kind's name. */
  readonly sprite?: string;
  /** Absent means nothing happens when the player interacts with it. */
  readonly interact?: EntityInteraction;
  /** True for a door that opens: interacting with it opens it, and again closes it; open, it no longer blocks. Absent means it is as it always was. */
  readonly opens?: boolean;
  /** The entity's script as the map file lists it (cases of steps, see src/content/script.ts); opaque here, run by src/sim. */
  readonly script?: unknown;
  /** Absent means the entity does not battle on sight. */
  readonly challenger?: ChallengerDef;
}

/** A thing in the running game. Position is in world units, the middle of its tile to begin with. */
export interface Entity {
  readonly id: string;
  readonly kind: string;
  x: number;
  y: number;
  /** Radians, as for the player. */
  facing: number;
  readonly blocks: boolean;
  readonly sprite: string;
  readonly interact: EntityInteraction | null;
  /** True when the map gives it a script, so it can be interacted with even without text. */
  readonly scripted?: boolean;
  /** A door that opens (the map's `opens`). Absent means the thing is not a door of this kind. */
  readonly opens?: true;
  /** True while an `opens` door stands open, which is a fact of the world: an open door does not block walking or sight. Absent means shut. */
  open?: boolean;
  /** How far the door has swung, 0 shut to 1 open, eased by the step toward `open`. Only the views read it; it is not part of any digest or save. Absent means 0. */
  swing?: number;
}

/** Kinds that do not block walking unless the map says they do. */
const WALK_THROUGH: readonly string[] = ['item'];

export const blocksByDefault = (kind: string): boolean => !WALK_THROUGH.includes(kind);

/** The live form of a stored entity, standing in the middle of its tile. */
export function createEntity(def: EntityDef): Entity {
  return {
    id: def.id,
    kind: def.kind,
    x: def.x + 0.5,
    y: def.y + 0.5,
    facing: FACING_ANGLE[def.facing ?? 'south'],
    blocks: def.blocks ?? blocksByDefault(def.kind),
    sprite: def.sprite ?? def.kind,
    interact: def.interact ? { text: def.interact.text } : null,
    ...(def.script !== undefined || def.challenger !== undefined ? { scripted: true } : {}),
    ...(def.opens === true ? { opens: true as const } : {}),
  };
}

export const createEntities = (defs: readonly EntityDef[] = []): Entity[] => defs.map(createEntity);

/** True when a blocking entity stands on the tile (tx, ty). */
export const blockedByEntity = (entities: readonly Entity[], tx: number, ty: number): boolean =>
  entities.some(e => e.blocks && e.open !== true && Math.floor(e.x) === tx && Math.floor(e.y) === ty);

/** True when a body of radius r centred on (x, y) overlaps a blocking entity's tile. The same corner test the walls use. */
export const entityBlocks = (entities: readonly Entity[], x: number, y: number, r: number): boolean =>
  blockedByEntity(entities, Math.floor(x - r), Math.floor(y - r)) ||
  blockedByEntity(entities, Math.floor(x + r), Math.floor(y - r)) ||
  blockedByEntity(entities, Math.floor(x - r), Math.floor(y + r)) ||
  blockedByEntity(entities, Math.floor(x + r), Math.floor(y + r));

/** Whether the player can interact with an entity. The one place later fields (scripts, visibility) plug in. */
export const isInteractable = (e: Entity): boolean => e.interact !== null || e.scripted === true || e.opens === true;

/** How far from the player's middle to an entity's middle an interaction reaches, in tiles. A player standing against a tile is 0.8 from its middle. */
export const INTERACT_REACH = 1.5;
/** How far to the side of the facing line an entity's middle may be and still be faced: about half a tile. */
export const INTERACT_WIDTH = 0.5;

/**
 * The entity the player would interact with: the nearest one that has an interaction,
 * lies ahead along the facing within `reach`, and is no more than `INTERACT_WIDTH` off
 * the facing line. Defined once here so all three views, the step and the markers agree.
 */
export function interactionTarget(entities: readonly Entity[], player: { readonly x: number; readonly y: number; readonly angle: number }, reach = INTERACT_REACH): Entity | null {
  const fx = trig.cos(player.angle);
  const fy = trig.sin(player.angle);
  let best: Entity | null = null;
  let bestDistance = Infinity;
  for (const e of entities) {
    if (!isInteractable(e)) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const ahead = dx * fx + dy * fy;
    const aside = Math.abs(dx * fy - dy * fx);
    if (ahead <= 0 || aside > INTERACT_WIDTH) continue;
    const distance = trig.length(dx, dy);
    if (distance <= reach && distance < bestDistance) {
      best = e;
      bestDistance = distance;
    }
  }
  return best;
}
