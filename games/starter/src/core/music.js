// Music a region carries in the project (Q-10): the data, its scales and its checks. A region's optional
// `music` is a few voices of notes in beats, a tempo and, when the author wants wrong notes caught, a scale.
// It is the same notation the built-in score is written in (src/audio/score.ts: voices of notes with a
// wave, a volume and an envelope), so `tuneFromMusic` there turns it into a `Tune` with no translation step.
// This file holds the plain types and the validation, so the project and map files (content) can check what
// the audio layer plays without either importing the other. docs/PROJECT_FORMAT.md says what the fields mean.

export const MUSIC_WAVES                    = ['square', 'triangle', 'saw', 'noise'];

/** The envelope of a voice's notes. Left out, a voice takes `DEFAULT_ENVELOPE`. */
                                
                                                                                       
                          
                         
                
                           
                                                                        
                           
 

export const DEFAULT_ENVELOPE                = { attack: 0.01, decay: 0.1, sustain: 0.7, release: 0.15 };

/** One note: where it starts and how long it lasts, in beats, and its pitch (a note name such as 'C4' or 'Eb2', or hertz); a noise voice has none. */
                            
                      
                          
                                   
                                               
                           
 

/** One instrument. Its notes are `notes`, placed one by one, or `sequence`, pitched notes one after the other from `start` (a null pitch is a rest). Exactly one of the two. */
                             
                        
                                                         
                
                          
                                    
                                        
                                                                             
                                                
                          
 

/**
 * A loop of music, in beats. The order of the voices is the order they enter: the first is the foundation, which
 * always plays, and the later ones join as the player explores (docs/REVEAL.md, "Sound").
 */
                              
                          
                         
                                      
                         
                                                                                               
                              
                                                                                                   
                          
                                         
 

export const MUSIC_LIMITS = { minTempo: 30, maxTempo: 300, maxBeats: 256, maxVoices: 8, maxNotes: 512 }         ;

/** The semitones above the root that each scale holds. */
export const SCALES                                              = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  'harmonic-minor': [0, 2, 3, 5, 7, 8, 11],
  pentatonic: [0, 2, 4, 7, 9],
  'minor-pentatonic': [0, 3, 5, 7, 10],
};

const LETTERS                                   = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The pitch class (0 to 11, C is 0) of a note name such as 'F#4' or 'Eb2'; null when it is not one. */
export function pitchClass(name        )                {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  return m ? (LETTERS[m[1] ]  + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12 : null;
}

/** The pitch classes of a scale written as '<root> <name>' ('C major', 'Eb minor-pentatonic'); null when the text is not one. */
export function scaleClasses(scale        )                             {
  const m = /^([A-G][#b]?) ([a-z-]+)$/.exec(scale);
  const root = m ? pitchClass(`${m[1]}4`) : null;
  const steps = m && Object.hasOwn(SCALES, m[2] ) ? SCALES[m[2] ]  : undefined;
  return root === null || steps === undefined ? null : new Set(steps.map(s => (root + s) % 12));
}

                               
                        
                           
 

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const inRange = (v         , lo        , hi        )              => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Every problem with a music value at `path`, never just the first. An empty list means `tuneFromMusic` will take it. */
export function musicProblems(value         , path        )                 {
  const out                 = [];
  const bad = (at        , message        )       => void out.push({ path: at === '' ? path : `${path}.${at}`, message });
  if (!isObject(value)) return [{ path, message: 'music is an object with a tempo, beats and voices' }];
  const { tempo, beats, loopStart, scale, voices } = value;
  if (!inRange(tempo, MUSIC_LIMITS.minTempo, MUSIC_LIMITS.maxTempo)) bad('tempo', `a tempo from ${MUSIC_LIMITS.minTempo} to ${MUSIC_LIMITS.maxTempo} beats per minute is required`);
  const beatsOk = typeof beats === 'number' && Number.isFinite(beats) && beats > 0 && beats <= MUSIC_LIMITS.maxBeats;
  if (!beatsOk) bad('beats', `a length above 0 and at most ${MUSIC_LIMITS.maxBeats} beats is required`);
  const loopOk = loopStart === undefined || (typeof loopStart === 'number' && Number.isFinite(loopStart) && loopStart >= 0 && (!beatsOk || loopStart < (beats          )));
  if (!loopOk) bad('loopStart', 'a beat from 0 up to, but not including, the length is required');
  const loop = loopOk && typeof loopStart === 'number' ? loopStart : 0;
  let classes                             = null;
  if (scale !== undefined) {
    classes = typeof scale === 'string' ? scaleClasses(scale) : null;
    if (classes === null) bad('scale', `a scale such as 'C major' is required: a root (A to G, with # or b) and one of ${Object.keys(SCALES).join(', ')}`);
  }
  if (!Array.isArray(voices) || voices.length < 1 || voices.length > MUSIC_LIMITS.maxVoices) {
    bad('voices', `between 1 and ${MUSIC_LIMITS.maxVoices} voices are required`);
    return out;
  }
  const names = new Set        ();
  voices.forEach((voice, v) => {
    const at = `voices[${v}]`;
    if (!isObject(voice)) return bad(at, 'a voice is an object');
    const name = voice.name;
    if (typeof name !== 'string' || name === '') bad(`${at}.name`, 'a non-empty name is required');
    else if (names.has(name)) bad(`${at}.name`, `'${name}' is used by two voices`);
    else names.add(name);
    const noise = voice.wave === 'noise';
    if (typeof voice.wave !== 'string' || !MUSIC_WAVES.includes(voice.wave)) bad(`${at}.wave`, `one of ${MUSIC_WAVES.join(', ')} is required`);
    if (!inRange(voice.volume, 0, 1)) bad(`${at}.volume`, 'a volume from 0 to 1 is required');
    if (voice.envelope !== undefined) {
      const e = voice.envelope;
      if (!isObject(e)) bad(`${at}.envelope`, 'an envelope is an object with attack, decay, sustain and release');
      else {
        if (!inRange(e.attack, 0.002, Infinity)) bad(`${at}.envelope.attack`, 'an attack of at least 0.002 seconds is required, so notes do not click');
        if (!inRange(e.decay, 0, Infinity)) bad(`${at}.envelope.decay`, 'a decay of 0 seconds or more is required');
        if (!inRange(e.sustain, 0, 1)) bad(`${at}.envelope.sustain`, 'a sustain from 0 to 1 is required');
        if (!inRange(e.release, 0.005, Infinity)) bad(`${at}.envelope.release`, 'a release of at least 0.005 seconds is required');
      }
    }

    /** One note, wherever it came from: its place, its length against the loop, its pitch against the scale. */
    const note = (where        , start         , length         , pitch         , volume         )       => {
      if (!(typeof start === 'number' && Number.isFinite(start) && start >= 0)) bad(`${where}.at`, 'a start of 0 beats or later is required');
      if (!(typeof length === 'number' && Number.isFinite(length) && length > 0)) bad(`${where}.length`, 'a length above 0 beats is required');
      if (typeof start === 'number' && typeof length === 'number' && start >= 0 && length > 0 && beatsOk) {
        if (start + length > (beats          ) + 1e-9) bad(where, `the note at beat ${start} runs past the end (${String(beats)} beats)`);
        else if (start < loop && start + length > loop + 1e-9) bad(where, `the note at beat ${start} crosses the loop point, beat ${loop}`);
      }
      if (volume !== undefined && !inRange(volume, 0, 1)) bad(`${where}.volume`, 'a note volume from 0 to 1 is required');
      if (noise) return;
      if (typeof pitch === 'number') {
        if (!(pitch > 0 && Number.isFinite(pitch))) bad(`${where}.pitch`, 'a frequency above 0 hertz is required');
      } else if (typeof pitch !== 'string' || pitchClass(pitch) === null) bad(`${where}.pitch`, "a note name such as 'C4', 'F#3' or 'Eb2' (a letter A to G, an optional # or b, an octave), or a number of hertz, is required");
      else if (classes !== null && !classes.has(pitchClass(pitch) )) bad(`${where}.pitch`, `'${pitch}' is not in ${String(scale)}`);
    };

    const { notes, sequence, start } = voice;
    if ((notes === undefined) === (sequence === undefined)) return bad(at, 'a voice has its notes either as a list of notes or as a sequence, and not both');
    let count = 0;
    if (notes !== undefined) {
      if (!Array.isArray(notes)) bad(`${at}.notes`, 'a list of notes is required');
      else {
        count = notes.length;
        notes.forEach((n, i) => {
          if (!isObject(n)) return bad(`${at}.notes[${i}]`, 'a note is an object with at, length and pitch');
          note(`${at}.notes[${i}]`, n.at, n.length, n.pitch, n.volume);
          if (noise && n.pitch !== undefined) bad(`${at}.notes[${i}].pitch`, 'a noise voice has no pitch');
        });
      }
    } else {
      if (noise) bad(`${at}.sequence`, 'a noise voice has no pitches to put in a sequence; list its notes with start and length');
      if (start !== undefined && !(typeof start === 'number' && Number.isFinite(start) && start >= 0)) bad(`${at}.start`, 'a start of 0 beats or later is required');
      if (!Array.isArray(sequence)) bad(`${at}.sequence`, 'a list of [pitch, length] pairs is required; a pitch of null is a rest');
      else {
        count = sequence.length;
        let cursor = typeof start === 'number' && start >= 0 ? start : 0;
        sequence.forEach((item, i) => {
          const where = `${at}.sequence[${i}]`;
          if (!Array.isArray(item) || item.length !== 2) return bad(where, 'a pair [pitch, length] is required; a pitch of null is a rest');
          const [pitch, length] = item                      ;
          if (pitch === null) {
            if (!(typeof length === 'number' && Number.isFinite(length) && length > 0)) bad(where, 'a rest has a length above 0 beats');
          } else if (!noise) note(where, cursor, length, pitch, undefined);
          if (typeof length === 'number' && length > 0) cursor += length;
        });
      }
    }
    if (count > MUSIC_LIMITS.maxNotes) bad(at, `a voice has at most ${MUSIC_LIMITS.maxNotes} notes`);
  });
  return out;
}

/** The problems with the optional `music` of one region value at `path` (such as `regions[1]`); none when it has none. */
export function regionMusicProblems(region         , path        )                 {
  return isObject(region) && region.music !== undefined ? musicProblems(region.music, `${path}.music`) : [];
}

/** The JSON Schema of `music`, for docs/project.schema.json. The checks a schema cannot say (a note past the end, a pitch outside the scale) are `musicProblems`'s. */
export const MUSIC_JSON                                    = {
  type: 'object',
  description: "optional music for the region: a loop in beats. 'scale', when given, is checked against every pitched note (src/core/music.ts)",
  properties: {
    tempo: { type: 'number', minimum: MUSIC_LIMITS.minTempo, maximum: MUSIC_LIMITS.maxTempo },
    beats: { type: 'number', exclusiveMinimum: 0, maximum: MUSIC_LIMITS.maxBeats },
    loopStart: { type: 'number', minimum: 0 },
    scale: { type: 'string', pattern: `^[A-G][#b]? (${Object.keys(SCALES).join('|')})$` },
    voices: {
      type: 'array', minItems: 1, maxItems: MUSIC_LIMITS.maxVoices,
      items: {
        type: 'object',
        description: "exactly one of 'notes' and 'sequence'",
        properties: {
          name: { type: 'string', minLength: 1 },
          wave: { enum: [...MUSIC_WAVES] },
          volume: { type: 'number', minimum: 0, maximum: 1 },
          envelope: {
            type: 'object',
            properties: { attack: { type: 'number', minimum: 0.002 }, decay: { type: 'number', minimum: 0 }, sustain: { type: 'number', minimum: 0, maximum: 1 }, release: { type: 'number', minimum: 0.005 } },
            required: ['attack', 'decay', 'sustain', 'release'],
          },
          notes: {
            type: 'array', maxItems: MUSIC_LIMITS.maxNotes,
            items: {
              type: 'object',
              properties: { at: { type: 'number', minimum: 0 }, length: { type: 'number', exclusiveMinimum: 0 }, pitch: { oneOf: [{ type: 'string', pattern: '^[A-G][#b]?-?\\d$' }, { type: 'number', exclusiveMinimum: 0 }] }, volume: { type: 'number', minimum: 0, maximum: 1 } },
              required: ['at', 'length'],
            },
          },
          sequence: {
            type: 'array', maxItems: MUSIC_LIMITS.maxNotes,
            description: 'pairs of [pitch or null for a rest, length in beats]',
            items: { type: 'array', minItems: 2, maxItems: 2, prefixItems: [{ oneOf: [{ type: 'string', pattern: '^[A-G][#b]?-?\\d$' }, { type: 'number', exclusiveMinimum: 0 }, { type: 'null' }] }, { type: 'number', exclusiveMinimum: 0 }] },
          },
          start: { type: 'number', minimum: 0 },
        },
        required: ['name', 'wave', 'volume'],
      },
    },
  },
  required: ['tempo', 'beats', 'voices'],
};
