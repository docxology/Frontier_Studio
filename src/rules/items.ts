// Items: what each kind does and what refuses it. Pure and original; the reasons are in
// docs/RULES.md. The inventory itself is counts by id in the story progress (src/sim/flags.ts);
// this file only says what using one item on one creature does.

import { statsOf, type Creature, type SpeciesData } from './creature.ts';

export type ItemKind = 'tonic' | 'whetstone' | 'key' | 'lens-filter';
export const ITEM_KINDS: readonly ItemKind[] = ['tonic', 'whetstone', 'key', 'lens-filter'];
export type ItemStat = 'force' | 'guard' | 'pace';

/** An item as the project states it. */
export interface ItemData {
  readonly id: string;
  readonly name: string;
  readonly kind: ItemKind;
  readonly description?: string;
  /** `tonic`: vigor restored, 1 to 999. `whetstone`: stage steps, 1 to 3. `lens-filter`: capture odds shifted by this many percentage points, 1 to 50. `key`: none. */
  readonly amount?: number;
  /** `whetstone` only: the stat raised. */
  readonly stat?: ItemStat;
}

export interface UseContext {
  /** Where the item is used. */
  readonly where: 'field' | 'battle';
  /** The target's species, for its maximum vigor. */
  readonly species: SpeciesData;
  /** What to call the target in a sentence; default its species id. */
  readonly name?: string;
}

export type Use =
  | {
      readonly ok: true;
      readonly creature: Creature;
      readonly message: string;
      /** A `whetstone` leaves the creature as it was; the battle applies this to its stage for the rest of the fight. */
      readonly boost?: { readonly stat: ItemStat; readonly steps: number };
    }
  | { readonly ok: false; readonly reason: string };

/** The capture odds an item shifts, in percentage points; 0 for anything but a `lens-filter`. The capture rule reads this. */
export const captureShift = (item: ItemData): number => (item.kind === 'lens-filter' ? (item.amount ?? 0) : 0);

/** Use `item` on `target`: the changed creature, or a refusal that is a sentence. Never changes its input. */
export function useItem(item: ItemData, target: Creature, context: UseContext): Use {
  const who = context.name ?? context.species.id;
  switch (item.kind) {
    case 'tonic': {
      if (target.vigor <= 0) return { ok: false, reason: `${who} has fainted, and a tonic cannot bring it back` };
      const max = statsOf(target, context.species).vigor;
      if (target.vigor >= max) return { ok: false, reason: `${who} is already at full vigor` };
      const restored = Math.min(item.amount ?? 0, max - target.vigor);
      return { ok: true, creature: { ...target, vigor: target.vigor + restored }, message: `${who} regains ${restored} vigor.` };
    }
    case 'whetstone': {
      if (context.where !== 'battle') return { ok: false, reason: `${item.name} only helps in a battle` };
      if (target.vigor <= 0) return { ok: false, reason: `${who} has fainted and cannot use ${item.name}` };
      const steps = item.amount ?? 1;
      return { ok: true, creature: target, message: `${who}'s ${item.stat} rises for this battle.`, boost: { stat: item.stat!, steps } };
    }
    case 'key':
      return { ok: false, reason: `${item.name} has no use of its own; someone or something is waiting for it` };
    case 'lens-filter':
      return { ok: false, reason: `${item.name} is used when trying to win a creature over, not on one you hold` };
  }
}

/** Whether an item can be used on a creature outside battle. */
export const usableInField = (item: ItemData): boolean => item.kind === 'tonic';

/** What `ItemData` cannot say in the format: which fields each kind needs and forbids. */
export function checkItems(items: unknown): { path: string; message: string }[] {
  const problems: { path: string; message: string }[] = [];
  if (!Array.isArray(items)) return problems;
  items.forEach((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return;
    const item = v as Record<string, unknown>;
    const at = `items[${i}]`;
    const kind = item.kind;
    const need = (field: 'amount' | 'stat', msg: string): void => { if (item[field] === undefined) problems.push({ path: `${at}.${field}`, message: msg }); };
    const forbid = (field: 'amount' | 'stat'): void => { if (item[field] !== undefined) problems.push({ path: `${at}.${field}`, message: `a ${String(kind)} has no '${field}'` }); };
    const range = (lo: number, hi: number, msg: string): void => { if (typeof item.amount === 'number' && (item.amount < lo || item.amount > hi)) problems.push({ path: `${at}.amount`, message: msg }); };
    if (kind === 'tonic') { need('amount', 'a tonic needs the vigor it restores'); forbid('stat'); }
    else if (kind === 'whetstone') { need('amount', 'a whetstone needs the steps it raises'); need('stat', 'a whetstone needs the stat it raises'); range(1, 3, 'a whetstone raises from 1 to 3 steps'); }
    else if (kind === 'lens-filter') { need('amount', 'a lens filter needs the capture odds it shifts, in points'); range(1, 50, 'a lens filter shifts the odds by 1 to 50 points'); forbid('stat'); }
    else if (kind === 'key') { forbid('amount'); forbid('stat'); }
  });
  return problems;
}
