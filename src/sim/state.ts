import type { Action, Battle, BattleEvent, BattleKind, Outcome } from '../rules/battle.ts';
import type { Creature } from '../rules/creature.ts';
import type { KnowledgeBook } from '../rules/party.ts';
import type { Rulebook, Rules } from '../rules/ruleset.ts';
import type { RevealStage, RevealTuning } from '../reveal/reveal.ts';
import type { Deed } from '../world/deeds.ts';
import type { BattleKit } from './battles.ts';
import type { EncounterTable } from '../world/encounters.ts';
import type { Progress } from './flags.ts';
import type { MenuAction } from './menu-actions.ts';
import type { RestPoint } from './rest.ts';
import type { Staging } from './staging.ts';
import type { World } from './maps.ts';
import type { Story } from './script.ts';
import type { Entity } from '../world/entities.ts';
import type { ExplorationField } from '../world/exploration.ts';
import type { WorldMap } from '../world/map.ts';

/**
 * A way of looking at the one world, by name (Triple View, docs/TRIPLE_VIEW.md): the three shipped views are from above,
 * from a camera behind and above the player (`chase`), and from the player's own eyes, and the registry in
 * src/sim/view.ts holds them and any a game or test adds. Switching changes nothing in the simulation but how the
 * player is steered: by tile steps in a `tile` view, by turning and walking in a `free` one.
 */
export type ViewMode = string;

export { VIEW_ORDER, nextView, viewNamed, walksOnGround } from './view.ts';

/** The most the player can look up or down, in radians (about 26 degrees). */
export const PITCH_LIMIT = 0.45;

export interface Player {
  x: number;
  y: number;
  /** Facing in radians: 0 is east, a quarter turn is south (y grows downward). */
  angle: number;
  /** Looking up (positive) or down (negative), in radians, within `PITCH_LIMIT`: first person only. View state like `walk`: not recorded, not saved and not part of the replay digest, and the simulation never reads it. Absent means level. */
  pitch?: number;
  /** Distance walked so far, in tiles, summed over every step. It sets the walk frame a view draws and is not part of the replay digest. Absent means 0. */
  walk?: number;
  /** Top-down only: the tile centre the player is walking to (src/sim/walk.ts). Absent or null means at rest. Not part of the replay digest. */
  stepTo?: { x: number; y: number } | null;
  /** Top-down only: which direction keys were down last step and the turn delay still to wait (src/sim/walk.ts). Not saved. */
  walkCtl?: WalkCtl;
}

/** The top-down walk's memory between steps: key signs, the turn delay left, and which axis a held diagonal keeps (0 horizontal, 1 vertical). */
export interface WalkCtl {
  x: number;
  y: number;
  wait: number;
  pick: number;
}

/** A battle as the simulation holds it, and the choice a player submits to it (src/rules/battle.ts). */
export type BattleState = Battle;
export type BattleAction = Action;
export type { BattleEvent };

/** What the player asks for this step, already translated from keys, pad or touch. */
export interface Intent {
  /** -1 to 1. Top-down: west to east. Chase and first person: strafe left to right. */
  readonly axisX: number;
  /** -1 to 1. Top-down: north to south. Chase and first person: forward (negative) to back. */
  readonly axisY: number;
  /** -1 to 1, chase and first person only: turn left to right. */
  readonly turn: number;
  readonly toggleView: boolean;
  /** Go straight to this view (number keys 1, 2, 3). Absent means no choice; the switch then follows `toggleView`. Recorded only when used. */
  readonly setView?: ViewMode;
  /** Radians added to the facing this step (mouse look), chase and first person only. Absent means 0. */
  readonly look?: number;
  /** Radians the player looks up (positive) or down this step, first person only; the step adds it to `Player.pitch` within `PITCH_LIMIT`. Never recorded: pitch is view state. Absent means 0. */
  readonly pitch?: number;
  /** Move faster this step. Absent means false. */
  readonly sprint?: boolean;
  /** Interact with the entity faced this step. Absent means false. */
  readonly interact?: boolean;
  /** The player closed the dialogue box (or a battle ended) that a script was waiting on. Absent means false. */
  readonly confirm?: boolean;
  /** The choice made in a battle this step; read only while a battle is on, and recorded like the rest. Absent means none. */
  readonly battle?: BattleAction;
  /** A change the pause menu makes to the party or the bag (src/sim/menu-actions.ts), applied at the start of the step and recorded like the rest. Absent means none. */
  readonly menu?: MenuAction;
}

export const IDLE: Intent = { axisX: 0, axisY: 0, turn: 0, toggleView: false, look: 0, sprint: false, interact: false, confirm: false };

export type SimEvent =
  /** The view is now `view`. `from` is the view it was, when the step knew it; absent in events made before there were three views. */
  | { readonly type: 'view-changed'; readonly view: ViewMode; readonly from?: ViewMode }
  | { readonly type: 'beacon-lit'; readonly x: number; readonly y: number; readonly region: number }
  /** The player's tile changed. Fired once per tile entered, never for the starting tile. */
  | { readonly type: 'tile-entered'; readonly x: number; readonly y: number }
  /** The player crossed into a different region. `from` is the region just left. */
  | { readonly type: 'region-entered'; readonly region: number; readonly from: number }
  /** A tile's exploration reached a later reveal stage. Fired once per tile per stage, since exploration only rises. */
  | { readonly type: 'stage-reached'; readonly x: number; readonly y: number; readonly stage: RevealStage }
  /** Entering a tile of an encounter zone met a creature. `known` is false on ground the player has barely explored (an unknown, gray creature). */
  | { readonly type: 'encounter'; readonly species: string; readonly level: number; readonly x: number; readonly y: number; readonly zone: number; readonly known: boolean }
  /** The player interacted with the entity they face. `x`, `y` are its tile. */
  | { readonly type: 'entity-interacted'; readonly id: string; readonly kind: string; readonly x: number; readonly y: number; readonly text: string }
  /** A script says something. The script waits until the player's `confirm` arrives. `pages` and `speaker` are the default language's text; `key` (src/core/textkeys.ts) says where the line lives in the project, so the presentation can show it in another language. */
  | { readonly type: 'dialogue-requested'; readonly speaker: string | null; readonly pages: readonly string[]; readonly key?: string }
  /** A script starts a battle. The resolver, when there is one, answers; the script waits only if it asked to. */
  | {
    readonly type: 'battle-requested'; readonly opponent: { readonly species: string; readonly level: number };
    /** Set when a challenger asked (src/sim/challengers.ts): the whole party, the skill to play it at and the challenger's entity id. */
    readonly party?: readonly { readonly species: string; readonly level: number }[]; readonly skill?: 'novice' | 'steady' | 'keen'; readonly challenger?: string;
  }
  /** A battle began, from an encounter or a script. `species` and `level` are the opponent's first creature. */
  | { readonly type: 'battle-started'; readonly kind: BattleKind; readonly species: string; readonly level: number }
  /** One resolver step was played: `from` is the battle before it and `events` what happened, in order. A presentation plays them back. */
  | { readonly type: 'battle-turn'; readonly from: BattleState; readonly events: readonly BattleEvent[] }
  /** The player dismissed a finished battle: the party is back in `state.party`. */
  | { readonly type: 'battle-ended'; readonly outcome: Outcome }
  /** A script asks for a deed at a place (the deed system answers). */
  | { readonly type: 'deed-requested'; readonly kind: string; readonly place: { readonly x: number; readonly y: number }; readonly radius: number; readonly amount: number; readonly map?: string }
  /** A task's condition came true. `region` is the region it belongs to, or null. */
  | { readonly type: 'task-completed'; readonly id: string; readonly name: string; readonly region: string | null }
  /** The player is leaving map `map` for map `to` (a warp). Raised before the maps are switched. */
  | { readonly type: 'map-left'; readonly map: string; readonly to: string }
  /** The player arrived on map `map` at tile `x`, `y`, in region `region` of that map, having come from map `from`. Raised after the maps are switched. */
  | { readonly type: 'map-entered'; readonly map: string; readonly from: string; readonly x: number; readonly y: number; readonly region: number }
  /** A lost battle sent the player back to the rest point `map`, `x`, `y` and healed the party. Raised after the maps are switched. */
  | { readonly type: 'party-recovered'; readonly map: string; readonly x: number; readonly y: number }
  /** A creature changed form (src/sim/growth.ts): `from` and `into` are species ids, `level` the level it had, `where` the list it is in and `index` its position there. `learned` and `pending` are the moves the new form taught at once and those it had no room for. */
  | { readonly type: 'creature-changed'; readonly from: string; readonly into: string; readonly level: number; readonly where: 'party' | 'storage'; readonly index: number; readonly learned: readonly string[]; readonly pending: readonly string[] };

/** What the step remembers so it can tell when something is crossed rather than merely held. */
export interface Watch {
  /** Cell index of the player's tile at the end of the last step. */
  tile: number;
  /** Region index at the end of the last step. */
  region: number;
  /** Per cell, the index into REVEAL_STAGES last announced. */
  readonly stages: Uint8Array;
}

/** The encounter tables of the game and the state of the generator that rolls them. Plain data, so it is saved. */
export interface EncounterState {
  readonly tables: readonly EncounterTable[];
  /** The generator state a new game starts from. */
  readonly seed: number;
  /** The generator state now. */
  rng: number;
}

export interface GameState {
  readonly map: WorldMap;
  readonly field: ExplorationField;
  readonly player: Player;
  view: ViewMode;
  /** Simulated seconds since the game began. */
  time: number;
  /** Cell indices of beacons already lit. */
  readonly litBeacons: Set<number>;
  /** Deeds requested and not yet applied; the step applies and clears them. Plain data. */
  readonly deeds: Deed[];
  /** The things on the map, live. Created from the map's entity list when the game begins. */
  readonly entities: Entity[];
  /** Events since the presentation layer last drained them. */
  readonly events: SimEvent[];
  /** Bookkeeping for crossing events; written only by `trackCrossings`. */
  readonly watch: Watch;
  /** The reveal curves this game is drawn and tracked with; read by the views and the stage events. */
  readonly tuning: RevealTuning;
  /** The rules in force: the project's `rules` over the defaults, then the chosen difficulty's changes (src/rules/ruleset.ts). Replaced when the difficulty changes; never edited in place. */
  rules: Rules;
  /** The rules and the difficulty presets the project declares, fixed when the game was made. */
  readonly rulebook: Rulebook;
  /** The difficulty chosen (a preset's id from the rulebook). Absent means the standard, the project's own rules; saved and digested only when set. */
  difficulty?: string;
  readonly encounters: EncounterState;
  /** The creatures the player carries, in order (src/rules/party.ts). Replaced, never edited in place. Not part of the replay digest. */
  party: readonly Creature[];
  /** Creatures beyond the party. */
  storage: readonly Creature[];
  /** What is known of each species, by id; an absent species is unmet. */
  knowledge: KnowledgeBook;
  /** The scripts, tasks and flags of the world, fixed when it was loaded (src/sim/script.ts). */
  readonly story: Story;
  /** Flags, inventory, tasks done and the running script: the story's state, saved with the game (src/sim/flags.ts). */
  readonly progress: Progress;
  /** Every map of the game with its own state. `map`, `field`, `litBeacons`, `entities`, `watch` and `story` above are those of the current map, the same objects as in `world.maps[world.current]`; `switchMap` (src/sim/maps.ts) re-points them. */
  readonly world: World;
  /** The battle in progress, or null. While one is on the world does not step (src/sim/battles.ts). Saved with the game. */
  battle: BattleState | null;
  /** The species and moves a battle needs, from the project; null for a game with none, which then has no battles. Not saved. */
  battleData: BattleKit | null;
  /** Where the player last rested (src/sim/rest.ts); absent means the start. Saved when set. */
  rest?: RestPoint;
  /** What a script's `fade` and `look-at` steps leave for the views to honour (src/sim/staging.ts). Absent until a script stages something; saved and digested when present. */
  staging?: Staging;
}
