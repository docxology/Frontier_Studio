// What the Playtest draws by the studio's own Settings rows, as the exported player does by its own: the interaction
// prompt (named for the device used last), the ground display (compass, corner map, region name) and the first
// minute's hints. Pure, so a Node test draws real frames with each row on and off; index.ts only passes in what the page
// knows (the device, the language's region names).

import type { ViewHudOptions } from '../../render/views.ts';
import type { Settings } from '../../settings/store.ts';
import type { GameState } from '../../sim/state.ts';
import { hintWords, interactLabel } from '../../ui/device.ts';
import { hintText, type HintDevice, type HintId } from '../../ui/notices.ts';
import { t } from '../../ui/strings.ts';

/** The heads-up display's options for `settings`: the prompt and the ground display behind their rows, the prompt naming the button of `device`. */
export const playtestHudOptions = (
  settings: Pick<Settings, 'reducedMotion' | 'prompt' | 'groundDisplay' | 'bindings'>,
  state: Pick<GameState, 'view'>,
  device: HintDevice,
  regionName: (regionId: number, name: string) => string,
): ViewHudOptions => ({
  reducedMotion: settings.reducedMotion,
  regionName,
  prompt: settings.prompt,
  display: settings.groundDisplay,
  interactKey: interactLabel(device, settings.bindings, state.view),
});

/** The words of the hint on show (`shown`), in the terms of `device` and the studio's key bindings; null when none is. */
export const playtestHintText = (shown: HintId | null, device: HintDevice, settings: Pick<Settings, 'bindings'>, view: GameState['view']): string | null =>
  shown === null ? null : hintText(shown, device, hintWords(device, settings.bindings, view, t('touch.switchView')));
