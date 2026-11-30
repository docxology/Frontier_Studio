// How a game presents itself around its world (X-10): the size of each view's frame, the colours of menus and
// dialogue, and the view a new game starts in. All of it is optional; a game that sets none of it draws as the
// engine always has. The content layer knows nothing of which views exist (that registry is src/sim/view.ts); it
// checks the shape and bounds, and the boot checks the names (src/runtime/boot.ts).

                                            

/** A colour as three numbers from 0 to 1 (red, green, blue), the same as everywhere else in the format. */
                                                       

/** What `presentation` may hold. */
                                  
                                                                                            
                                                                                                  
                                                                                                        
                                                                                               
                                                                                     
                              
 

/** The bounds of a frame, in pixels. Below the smallest the menus and the heads-up display do not fit; above the largest a frame costs more than a step of play. */
export const FRAME_LIMITS = { minWidth: 160, maxWidth: 640, minHeight: 100, maxHeight: 400 }         ;

/** Writing on the panel must reach at least this contrast (WCAG 2.1 AA for body text); below it the validator warns. */
export const INK_CONTRAST = 4.5;
/** The edge and title colour must reach at least this contrast against the panel (WCAG 2.1 AA for large text and interface parts). */
export const ACCENT_CONTRAST = 3;

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isRgb = (v         )              => Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1);

/** The JSON Schema of `presentation`, for docs/project.schema.json. */
export const PRESENTATION_JSON                                    = {
  type: 'object',
  properties: {
    frames: {
      type: 'object',
      description: 'the frame of each view by view name, in pixels',
      additionalProperties: {
        type: 'object',
        properties: {
          width: { type: 'integer', minimum: FRAME_LIMITS.minWidth, maximum: FRAME_LIMITS.maxWidth },
          height: { type: 'integer', minimum: FRAME_LIMITS.minHeight, maximum: FRAME_LIMITS.maxHeight },
        },
        required: ['width', 'height'],
      },
    },
    palette: {
      type: 'object',
      properties: Object.fromEntries(['panel', 'ink', 'accent'].map(k => [k, { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number', minimum: 0, maximum: 1 } }])),
      required: ['panel', 'ink', 'accent'],
    },
    startView: { type: 'string', pattern: '^[a-z][a-z0-9-]*$' },
  },
};

/** Every problem with a `presentation` value, never just the first. An absent value has none. */
export function presentationProblems(value         , at = 'presentation')            {
  if (value === undefined) return [];
  const problems            = [];
  const bad = (path        , message        )       => void problems.push({ path, message });
  if (!isObject(value)) return [{ path: at, message: 'an object is required' }];
  for (const key of Object.keys(value)) if (!['frames', 'palette', 'startView'].includes(key)) bad(`${at}.${key}`, 'not a field of a presentation (frames, palette, startView)');
  const frames = value.frames;
  if (frames !== undefined) {
    if (!isObject(frames)) bad(`${at}.frames`, 'an object of frame sizes by view name is required');
    else {
      for (const [name, size] of Object.entries(frames)) {
        const path = `${at}.frames.${name}`;
        if (!/^[a-z][a-z0-9-]*$/.test(name)) bad(path, 'a lowercase name of a view is required');
        if (!isObject(size)) { bad(path, 'an object with a width and a height is required'); continue; }
        const { width, height } = size;
        if (!Number.isInteger(width) || (width          ) < FRAME_LIMITS.minWidth || (width          ) > FRAME_LIMITS.maxWidth) bad(`${path}.width`, `a width from ${FRAME_LIMITS.minWidth} to ${FRAME_LIMITS.maxWidth} is required`);
        if (!Number.isInteger(height) || (height          ) < FRAME_LIMITS.minHeight || (height          ) > FRAME_LIMITS.maxHeight) bad(`${path}.height`, `a height from ${FRAME_LIMITS.minHeight} to ${FRAME_LIMITS.maxHeight} is required`);
      }
    }
  }
  const palette = value.palette;
  if (palette !== undefined) {
    if (!isObject(palette)) bad(`${at}.palette`, 'an object with panel, ink and accent colours is required');
    else {
      for (const key of Object.keys(palette)) if (!['panel', 'ink', 'accent'].includes(key)) bad(`${at}.palette.${key}`, 'not a field of a palette (panel, ink, accent)');
      for (const key of ['panel', 'ink', 'accent']) if (!isRgb(palette[key])) bad(`${at}.palette.${key}`, 'three numbers from 0 to 1 (red, green, blue) are required');
    }
  }
  if (value.startView !== undefined && (typeof value.startView !== 'string' || !/^[a-z][a-z0-9-]*$/.test(value.startView))) bad(`${at}.startView`, 'a lowercase name of a view is required');
  return problems;
}

/** The relative luminance of a colour in sRGB (WCAG 2.1). */
export function luminance(c        )         {
  const lin = (v        )         => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}

/** The contrast ratio of two colours, from 1 (the same) to 21 (black on white). */
export function contrastRatio(a        , b        )         {
  const hi = Math.max(luminance(a), luminance(b));
  const lo = Math.min(luminance(a), luminance(b));
  return (hi + 0.05) / (lo + 0.05);
}

/** Warnings about a palette that is legal but hard to read: ink or accent too close to the panel. */
export function contrastWarnings(presentation                             )            {
  const p = presentation?.palette;
  if (!p) return [];
  const out            = [];
  const ink = contrastRatio(p.ink, p.panel);
  if (ink < INK_CONTRAST) out.push({ path: 'presentation.palette.ink', message: `The ink has a contrast of ${ink.toFixed(1)} to 1 against the panel; writing is hard to read below ${INK_CONTRAST} to 1.` });
  const accent = contrastRatio(p.accent, p.panel);
  if (accent < ACCENT_CONTRAST) out.push({ path: 'presentation.palette.accent', message: `The accent has a contrast of ${accent.toFixed(1)} to 1 against the panel; edges and titles are hard to see below ${ACCENT_CONTRAST} to 1.` });
  return out;
}
