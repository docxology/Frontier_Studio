// What a workshop is, and what the shell hands it. To add a workshop: write one file that
// exports a Workshop, then add it to the list in workshops.ts.

import type { Bindings } from '../input/bindings.ts';
import type { Comfort } from '../render/comfort.ts';
import type { ViewMode } from '../sim/state.ts';
import type { ProjectStore } from './store.ts';

/** The part of the settings store the studio reads. The app passes in the real store. */
export interface StudioSettings {
  get(): { readonly bindings: Bindings; readonly reducedMotion: boolean; readonly highContrast?: boolean; readonly stageCues?: boolean; readonly defaultView?: ViewMode } & Partial<Comfort>;
  notes(): readonly string[];
  onChange(listener: () => void): void;
}

export interface WorkshopContext {
  readonly store: ProjectStore;
  readonly settings: StudioSettings;
  /** Show an error in the page's failure banner. */
  fail(error: unknown): void;
  /** State that must outlive switching workshops: created on first use, then the same object. */
  keep<T>(key: string, create: () => T): T;
  /** The path of the item to bring into view (a validation path such as `species[2].stats.pace`), when the workshop was opened from the validation panel. */
  readonly focus?: string;
  /** Switch to another workshop, optionally handing it a focus path. A workshop that sends the player there (the map workshop's "Playtest here") uses this. */
  open?(id: string, focus?: string): void;
}

export interface Workshop {
  readonly id: string;
  readonly title: string;
  readonly blurb: string;
  readonly status: 'live' | 'planned';
  /** The backlog key (docs/BACKLOG.md) that builds a planned workshop. */
  readonly backlog?: string;
  /** Fill `host`. Returns the function that takes the workshop out again. */
  mount(host: HTMLElement, context: WorkshopContext): () => void;
}
