// The Sound workshop: pick a region, hear its music at any exploration value, shape the music as data (tempo, length, loop point, scale,
// and each voice's wave, volume, envelope and notes, as a piano roll and as text), preview the cues, and render the music to a WAV file
// to check it without speakers. Every change goes through the command stack and the project's own music validator (model.ts), so it
// undoes like any edit and the Playtest, which reads the same music, plays what is written here. Playing uses the game's own audio
// engine on a Web Audio context made when Play is first pressed (a browser holds sound until a gesture). The logic is in model.ts and
// ../../audio/render.ts (tested in Node); this file is the part that touches the page and the sound card, which Node cannot check.

import { type AudioEngine, createAudioEngine } from '../../audio/engine.ts';
import { type OfflineContextLike, renderCue, renderTune } from '../../audio/check.ts';
import { encodeWav } from '../../audio/render.ts';
import { soundFor } from '../../audio/reveal.ts';
import { MUSIC_LIMITS, MUSIC_WAVES, type MusicVoice, type RegionMusic } from '../../core/music.ts';
import { DEFAULT_TUNING } from '../../reveal/reveal.ts';
import type { Workshop, WorkshopContext } from '../workshop.ts';
import {
  type MusicRegion, ROOTS, SCALE_NAMES, STAGE_NAMES, addNote, addVoice, checkMusic, cueSummaries, hearingAt, joinPoints, moveVoice, noteName, notesText, parseNotes,
  readMusicRegions, removeMusic, removeNoteAt, removeVoice, rollRows, setBeats, setLoopStart, setScale, setTempo, setVoiceNotes, startMusic, tuneOf, updateVoice, voiceNotes, voiceRange, midiOf,
} from './model.ts';

interface Kept {
  region: string | null;
  exploration: number;
  passes: number;
  snap: number;
}

const BEAT_PX = 28;
const ROW_PX = 9;
const VOICE_COLOURS = ['#e07a6a', '#e6b84f', '#8fd08a', '#6fb7e6', '#b79be6', '#e68fc0', '#7fd6c8', '#c9c9d0'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label: string, onClick: () => void, title?: string): HTMLButtonElement {
  const b = el('button', '', label);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

function numberInput(value: number, min: number, max: number, step: number, onCommit: (n: number) => void, label: string): HTMLInputElement {
  const i = el('input');
  i.type = 'number';
  i.min = String(min);
  i.max = String(max);
  i.step = String(step);
  i.value = String(value);
  i.setAttribute('aria-label', label);
  i.addEventListener('change', () => onCommit(Number(i.value)));
  return i;
}

function select(options: readonly { value: string; label: string }[], current: string, onCommit: (v: string) => void, label: string): HTMLSelectElement {
  const s = el('select');
  for (const o of options) {
    const opt = el('option', '', o.label);
    opt.value = o.value;
    s.append(opt);
  }
  s.value = current;
  s.setAttribute('aria-label', label);
  s.addEventListener('change', () => onCommit(s.value));
  return s;
}

function labelled(text: string, control: HTMLElement): HTMLLabelElement {
  const l = el('label', 'sd-field');
  l.append(el('span', '', text), control);
  return l;
}

/** The region a validation path points into (`world.regions[1].music...` or `maps/hollow.json#regions[0].music...`), as a region key, or null. */
export function focusKey(focus: string | undefined): string | null {
  const m = focus === undefined ? null : /^(world\.regions\[\d+\]|maps\/[^#]+#regions\[\d+\])/.exec(focus);
  return m ? m[1]! : null;
}

export const sound: Workshop = {
  id: 'sound',
  title: 'Sound',
  blurb: 'Hear and shape a region’s music.',
  status: 'live',
  mount(host: HTMLElement, context: WorkshopContext): () => void {
    const { store } = context;
    const kept = context.keep<Kept>('sound', () => ({ region: null, exploration: 1, passes: 2, snap: 0.5 }));
    const focused = focusKey(context.focus);
    if (focused !== null) kept.region = focused;

    let message = '';
    let measureText = '';
    let audio: { ctx: AudioContext; engine: AudioEngine; timer: number } | null = null;
    let playing = false;

    const root = el('div', 'sound');
    host.append(root);

    const current = (regions: readonly MusicRegion[]): MusicRegion | undefined => regions.find(r => r.key === kept.region) ?? regions[0];

    /** Run something that may be refused: a refusal is told in the notice and the page shows what is stored again. */
    const attempt = (action: () => void): void => {
      try {
        message = '';
        action();
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
        render();
      }
    };

    const tuning = (): typeof DEFAULT_TUNING => store.project()?.reveal ?? DEFAULT_TUNING;

    // ---- playing ----

    // The Playtest wakes its own engine on any key or click and plays the game's music of the region it is in. While this workshop makes
    // sound, that is muted through the settings the Playtest follows, and put back when the sound stops or the workshop is left, so the
    // two never play over each other. It touches the mute only when it was off, and puts back only what it set.
    let heldMute = false;
    const holdPlaytest = (): void => {
      if (heldMute || context.settings.get().muted) return;
      context.settings.update({ muted: true });
      heldMute = true;
    };
    const releasePlaytest = (): void => {
      if (!heldMute) return;
      heldMute = false;
      context.settings.update({ muted: false });
    };

    const ensureAudio = (): { ctx: AudioContext; engine: AudioEngine } => {
      if (audio) return audio;
      const ctx = new AudioContext();
      holdPlaytest();
      window.addEventListener('pagehide', releasePlaytest);
      const regions = readMusicRegions(store.value, store.maps);
      const engine = createAudioEngine(ctx, {
        fade: 0.05,
        tuneFor: () => {
          const region = current(readMusicRegions(store.value, store.maps)) ?? regions[0];
          if (!region) throw new Error('There is no region to play the music of.');
          return tuneOf(region);
        },
      });
      engine.unlock();
      const timer = window.setInterval(() => engine.update(), 250);
      audio = { ctx, engine, timer };
      return audio;
    };

    const follow = (): void => {
      if (audio) audio.engine.follow(soundFor(kept.exploration, tuning()));
    };

    const play = (): void => {
      const { engine } = ensureAudio();
      playing = true;
      follow();
      // A new music object is a new tune, so entering the region again restarts it from the top with what was just written.
      engine.enterRegion(0);
      renderControls();
    };

    const stop = (): void => {
      playing = false;
      audio?.engine.stopMusic();
      releasePlaytest();
      renderControls();
    };

    /** After an edit, a playing tune is restarted so what is heard is what is stored. */
    const refreshPlaying = (): void => {
      if (playing && audio) {
        follow();
        audio.engine.enterRegion(0);
      }
    };

    // ---- rendering the page ----

    let controls: HTMLElement | null = null;

    function renderControls(): void {
      if (!controls) return;
      const region = current(readMusicRegions(store.value, store.maps));
      controls.replaceChildren();
      if (!region) return;
      const tune = tuneOf(region);
      const hearing = hearingAt(tune, kept.exploration, tuning());
      const row = el('div', 'sd-row');
      const slider = el('input');
      slider.type = 'range';
      slider.min = '0';
      slider.max = '1';
      slider.step = '0.01';
      slider.value = String(kept.exploration);
      slider.setAttribute('aria-label', 'Exploration');
      slider.addEventListener('input', () => {
        kept.exploration = Number(slider.value);
        follow();
        renderControls();
      });
      row.append(labelled(`Exploration ${kept.exploration.toFixed(2)}`, slider), button(playing ? 'Stop' : 'Play', () => attempt(() => (playing ? stop() : play()))));
      controls.append(row);
      const joins = joinPoints(tune, tuning());
      controls.append(el('p', '', `${hearing.stage} stage: ${hearing.playing.length} of ${tune.voices.length} voice${tune.voices.length === 1 ? '' : 's'} play (${hearing.playing.join(', ')}); the low-pass is at ${Math.round(hearing.sound.cutoff)} Hz${hearing.sound.shimmer > 0 ? `, and the shimmer is ${Math.round(hearing.sound.shimmer * 100)}% in` : ''}.`));
      controls.append(el('p', 'dim', `Voices join as exploration grows: ${joins.map(j => `${j.name} at ${j.exploration}`).join(', ')}. Stages begin at ${STAGE_NAMES.join(', ')}.`));
    }

    function renderRoll(region: MusicRegion, music: RegionMusic, index: number): HTMLElement {
      const voice = music.voices[index]!;
      const notes = voiceNotes(voice);
      const noise = voice.wave === 'noise';
      const { low, high } = noise ? { low: 0, high: 0 } : voiceRange(notes);
      const rows = noise ? [0] : rollRows(music.scale, low, high);
      const height = rows.length * ROW_PX;
      const width = Math.ceil(music.beats * BEAT_PX);
      const canvas = el('canvas', 'sd-roll');
      canvas.width = width;
      canvas.height = height;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `${voice.name}: ${notes.length} note${notes.length === 1 ? '' : 's'} over ${music.beats} beats. Click to add a note, click a note to remove it. The notes are also listed as text below.`);
      const g = canvas.getContext('2d');
      if (g) {
        g.fillStyle = '#17181c';
        g.fillRect(0, 0, width, height);
        for (let b = 0; b <= music.beats; b++) {
          g.fillStyle = b % 4 === 0 ? '#3a3d45' : '#26282e';
          g.fillRect(b * BEAT_PX, 0, 1, height);
        }
        rows.forEach((midi, r) => {
          if (!noise && midi % 12 === 0) {
            g.fillStyle = '#2a2c33';
            g.fillRect(0, r * ROW_PX, width, ROW_PX);
          }
        });
        if (music.loopStart !== undefined && music.loopStart > 0) {
          g.fillStyle = '#e6b84f';
          g.fillRect(music.loopStart * BEAT_PX, 0, 2, height);
        }
        g.fillStyle = VOICE_COLOURS[index % VOICE_COLOURS.length]!;
        for (const n of notes) {
          const midi = noise ? 0 : midiOf(n.pitch);
          const r = noise ? 0 : midi === null ? -1 : rows.indexOf(midi);
          if (r < 0) continue;
          g.fillRect(n.at * BEAT_PX, r * ROW_PX + 1, Math.max(2, n.length * BEAT_PX - 1), ROW_PX - 2);
        }
      }
      canvas.addEventListener('click', e => attempt(() => {
        const box = canvas.getBoundingClientRect();
        const x = ((e.clientX - box.left) / box.width) * music.beats;
        const y = ((e.clientY - box.top) / box.height) * rows.length;
        const at = Math.floor(x / kept.snap) * kept.snap;
        const midi = rows[Math.min(rows.length - 1, Math.floor(y))]!;
        const hit = notes.find(n => at >= n.at && at < n.at + n.length && (noise || midiOf(n.pitch) === midi));
        if (hit) removeNoteAt(store, region.ref, index, hit.at, hit.pitch);
        else addNote(store, region.ref, index, noise ? { at, length: kept.snap } : { at, length: kept.snap, pitch: noteName(midi) });
      }));
      const scroller = el('div', 'sd-scroll');
      scroller.append(canvas);
      return scroller;
    }

    function renderVoice(region: MusicRegion, music: RegionMusic, index: number): HTMLElement {
      const v: MusicVoice = music.voices[index]!;
      const card = el('fieldset', 'sd-voice');
      card.setAttribute('data-voice', String(index));
      const swatch = el('i');
      swatch.style.background = VOICE_COLOURS[index % VOICE_COLOURS.length]!;
      const legend = el('legend');
      legend.append(swatch, ` ${index + 1}. ${v.name}${index === 0 ? ' (the foundation: always plays)' : ''}`);
      card.append(legend);
      const name = el('input');
      name.type = 'text';
      name.value = v.name;
      name.setAttribute('aria-label', `Name of voice ${index + 1}`);
      name.addEventListener('change', () => attempt(() => updateVoice(store, region.ref, index, { name: name.value })));
      const env = v.envelope ?? { attack: 0.01, decay: 0.1, sustain: 0.7, release: 0.15 };
      const row = el('div', 'sd-row');
      row.append(
        labelled('Name', name),
        labelled('Wave', select(MUSIC_WAVES.map(w => ({ value: w, label: w })), v.wave, w => attempt(() => updateVoice(store, region.ref, index, { wave: w as MusicVoice['wave'] })), `Wave of voice ${index + 1}`)),
        labelled('Volume', numberInput(v.volume, 0, 1, 0.05, n => attempt(() => updateVoice(store, region.ref, index, { volume: n })), `Volume of voice ${index + 1}`)),
        labelled('Attack', numberInput(env.attack, 0.002, 5, 0.005, n => attempt(() => updateVoice(store, region.ref, index, { envelope: { attack: n } })), 'Attack in seconds')),
        labelled('Decay', numberInput(env.decay, 0, 5, 0.01, n => attempt(() => updateVoice(store, region.ref, index, { envelope: { decay: n } })), 'Decay in seconds')),
        labelled('Sustain', numberInput(env.sustain, 0, 1, 0.05, n => attempt(() => updateVoice(store, region.ref, index, { envelope: { sustain: n } })), 'Sustain level')),
        labelled('Release', numberInput(env.release, 0.005, 5, 0.01, n => attempt(() => updateVoice(store, region.ref, index, { envelope: { release: n } })), 'Release in seconds')),
      );
      card.append(row);
      card.append(renderRoll(region, music, index));
      const text = el('textarea');
      text.rows = Math.min(10, Math.max(3, voiceNotes(v).length + 1));
      text.value = notesText(voiceNotes(v));
      text.spellcheck = false;
      text.setAttribute('aria-label', `Notes of voice ${index + 1}, one to a line: beat, length${v.wave === 'noise' ? '' : ', pitch'}`);
      const ops = el('div', 'sd-row');
      ops.append(
        button('Apply notes', () => attempt(() => setVoiceNotes(store, region.ref, index, parseNotes(text.value, v.wave === 'noise'))), 'Replace this voice’s notes with the lines above'),
        button('Move up', () => attempt(() => moveVoice(store, region.ref, index, index - 1)), 'Earlier voices join sooner as the player explores'),
        button('Move down', () => attempt(() => moveVoice(store, region.ref, index, index + 1))),
        button('Remove voice', () => attempt(() => removeVoice(store, region.ref, index))),
      );
      card.append(el('p', 'dim', v.wave === 'noise' ? 'One note to a line: beat, length. A noise voice has no pitch.' : 'One note to a line: beat, length, pitch (C4, Eb2 or hertz), and x0.5 after it for a quieter note. Beats count from 0.'), text, ops);
      return card;
    }

    function renderMusic(region: MusicRegion, music: RegionMusic): HTMLElement {
      const box = el('div', 'sd-music');
      const [root0, ...rest] = (music.scale ?? '').split(' ');
      const row = el('div', 'sd-row');
      row.append(
        labelled('Tempo (beats a minute)', numberInput(music.tempo, MUSIC_LIMITS.minTempo, MUSIC_LIMITS.maxTempo, 1, n => attempt(() => setTempo(store, region.ref, n)), 'Tempo')),
        labelled('Length (beats)', numberInput(music.beats, 1, MUSIC_LIMITS.maxBeats, 1, n => attempt(() => setBeats(store, region.ref, n)), 'Length in beats')),
        labelled('Loop back to beat', numberInput(music.loopStart ?? 0, 0, MUSIC_LIMITS.maxBeats - 1, 1, n => attempt(() => setLoopStart(store, region.ref, n)), 'Loop point in beats')),
        labelled('Key', select([{ value: '', label: '(any pitch)' }, ...ROOTS.map(r => ({ value: r, label: r }))], root0 ?? '', r => attempt(() => setScale(store, region.ref, r === '' ? undefined : `${r} ${rest.join(' ') || 'major'}`)), 'Key')),
        labelled('Scale', select(SCALE_NAMES.map(s => ({ value: s, label: s })), rest.join(' ') || 'major', s => attempt(() => setScale(store, region.ref, `${root0 || 'C'} ${s}`)), 'Scale')),
        labelled('Snap clicks to (beats)', select([0.25, 0.5, 1].map(n => ({ value: String(n), label: String(n) })), String(kept.snap), v => { kept.snap = Number(v); }, 'Snap')),
      );
      box.append(row);
      box.append(el('p', 'dim', `A loop of ${music.beats} beats at ${music.tempo} a minute lasts ${((music.beats * 60) / music.tempo).toFixed(1)} seconds.${music.scale ? ` Every pitched note must belong to ${music.scale}; a wrong note is refused with its place.` : ''}`));
      music.voices.forEach((_, i) => box.append(renderVoice(region, music, i)));
      const add = el('div', 'sd-row');
      for (const wave of MUSIC_WAVES) add.append(button(`Add a ${wave} voice`, () => attempt(() => addVoice(store, region.ref, wave as MusicVoice['wave']))));
      box.append(add);
      return box;
    }

    function renderCheck(region: MusicRegion): HTMLElement {
      const box = el('section', 'sd-check');
      box.append(el('h3', '', 'Check without speakers'));
      const passes = numberInput(kept.passes, 1, 8, 1, n => { kept.passes = Math.max(1, Math.min(8, Math.round(n))); }, 'Passes to render');
      const out = el('p', 'sd-measure', measureText);
      out.setAttribute('role', 'status');
      const row = el('div', 'sd-row');
      box.append(
        el('p', 'dim', 'Renders the music at the exploration above to samples and measures them: how long, how loud, whether it clips. The file is a 16-bit mono WAV that any editor or a spectrum view can open. It follows the engine’s notes, envelopes and level, but its low-pass is a simple one, so it checks what plays and how loud, not exactly how a browser sounds.'),
        row,
      );
      row.append(
        labelled('Passes', passes),
        button('Measure', () => attempt(() => {
          const tune = tuneOf(region);
          const r = checkMusic(tune, { exploration: kept.exploration, tuning: tuning(), passes: kept.passes });
          measureText = `${tune.name}: ${r.seconds.toFixed(2)} s, peak ${r.peak.toFixed(3)}${r.clipped > 0 ? `, ${r.clipped} samples clip: lower a voice` : ', no clipping'}, ${Math.min(r.voices, tune.voices.length)} of ${tune.voices.length} voices, one loop is ${r.loopSeconds.toFixed(2)} s.`;
          out.textContent = measureText;
        })),
        button('Save as WAV', () => attempt(() => {
          const tune = tuneOf(region);
          const r = checkMusic(tune, { exploration: kept.exploration, tuning: tuning(), passes: kept.passes });
          const bytes = encodeWav(r.rendered.samples, r.rendered.sampleRate);
          const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'audio/wav' }));
          const a = el('a');
          a.href = url;
          a.download = `${region.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-e${Math.round(kept.exploration * 100)}.wav`;
          a.click();
          URL.revokeObjectURL(url);
          measureText = `Saved ${a.download}: ${r.seconds.toFixed(2)} s, peak ${r.peak.toFixed(3)}${r.clipped > 0 ? `, ${r.clipped} samples clip` : ''}.`;
          out.textContent = measureText;
        })),
        button('Measure with the engine', () => void renderTune(tuneOf(region), (c, l, r) => new OfflineAudioContext(c, l, r) as unknown as OfflineContextLike).then(m => {
          measureText = `The engine, offline: ${m.seconds.toFixed(2)} s heard of ${m.scored.toFixed(2)} s scored, peak ${m.peak.toFixed(3)}, RMS ${m.rms.toFixed(3)}.`;
          out.textContent = measureText;
        }, error => context.fail(error)), 'Renders the first pass through the real engine and its filters on an offline context'),
      );
      box.append(out);
      return box;
    }

    function renderCues(): HTMLElement {
      const box = el('section', 'sd-cues');
      box.append(el('h3', '', 'Cues'));
      box.append(el('p', 'dim', 'The short sounds of the engine, played when something happens. They are the engine’s own and are not edited here; hear each, or measure it offline.'));
      const list = el('ul', 'sd-cue-list');
      for (const c of cueSummaries()) {
        const li = el('li');
        const note = el('span', 'dim', `${c.voices} voice${c.voices === 1 ? '' : 's'}, ${c.notes} notes, ${c.seconds} s, ${c.waves.join(' and ')}`);
        const result = el('span', 'dim');
        li.append(
          el('strong', '', c.name),
          ' ',
          note,
          ' ',
          button('Play', () => attempt(() => { const { engine } = ensureAudio(); engine.follow(soundFor(kept.exploration, tuning())); engine.cue(c.name); }), `Play ${c.name} at the exploration above`),
          button('Measure', () => void renderCue(c.name, (ch, l, r) => new OfflineAudioContext(ch, l, r) as unknown as OfflineContextLike).then(m => { result.textContent = ` peak ${m.peak.toFixed(3)}, RMS ${m.rms.toFixed(3)}, ${m.seconds.toFixed(2)} s`; }, error => context.fail(error))),
          result,
        );
        list.append(li);
      }
      box.append(list);
      return box;
    }

    function render(): void {
      root.replaceChildren();
      const regions = readMusicRegions(store.value, store.maps);
      root.append(el('h2', '', 'Sound'));
      if (message) root.append(Object.assign(el('p', 'sd-error', message), { role: 'alert' }));
      if (regions.length === 0) {
        root.append(el('p', 'dim', 'The open project has no regions, so there is no music to shape. A region is added in the Map workshop or the Regions and reveal workshop.'));
        root.append(renderCues());
        return;
      }
      const region = current(regions)!;
      kept.region = region.key;
      const side = el('aside', 'sd-side');
      side.setAttribute('aria-label', 'Regions');
      const list = el('ul', 'sd-list');
      for (const r of regions) {
        const li = el('li');
        const b = button('', () => { kept.region = r.key; if (playing) refreshPlaying(); render(); });
        const dot = el('span', 'sd-dot');
        dot.style.background = `hsl(${r.hue} 60% 55%)`;
        b.append(dot, el('strong', '', r.name || '(unnamed)'), el('span', 'dim', ` ${r.source}, ${r.music === undefined ? 'built-in tune' : 'own music'}`));
        if (r.key === region.key) b.setAttribute('aria-current', 'true');
        li.append(b);
        list.append(li);
      }
      side.append(list);
      const main = el('section', 'sd-main');
      main.append(el('h3', '', region.name || '(unnamed)'));
      const starts = el('div', 'sd-row');
      if (region.music === undefined) {
        main.append(el('p', '', `${region.name} plays the engine’s built-in tune "${tuneOf(region).name}", the ${region.ref.index + 1}${['st', 'nd', 'rd'][region.ref.index] ?? 'th'} of its tunes. Give the region music of its own to change it.`));
        starts.append(
          button('Start from the built-in tune', () => attempt(() => { startMusic(store, region.ref, 'builtin'); refreshPlaying(); }), 'Copies the tune that plays now into the project, to change'),
          button('Start from a blank loop', () => attempt(() => { startMusic(store, region.ref, 'blank'); refreshPlaying(); })),
        );
      } else starts.append(button('Take the music out', () => attempt(() => { removeMusic(store, region.ref); refreshPlaying(); }), 'The region plays the built-in tune again'));
      main.append(starts);
      controls = el('div', 'sd-controls');
      main.append(controls);
      renderControls();
      if (region.music !== undefined) main.append(renderMusic(region, region.music));
      main.append(renderCheck(region), renderCues());
      main.append(el('p', 'dim', 'Changes reach the Playtest as soon as they are made, and undo like any edit. Music is presentation: nothing in the simulation, a recording or a save reads it.'));
      const body = el('div', 'sd-body');
      body.append(side, main);
      root.append(body);
    }

    const stopListening = store.subscribe(() => {
      render();
      refreshPlaying();
    });
    render();

    return () => {
      stopListening();
      if (audio) {
        window.clearInterval(audio.timer);
        audio.engine.stopMusic();
        void audio.ctx.close();
        audio = null;
        window.removeEventListener('pagehide', releasePlaytest);
      }
      releasePlaytest();
      root.remove();
    };
  },
};
