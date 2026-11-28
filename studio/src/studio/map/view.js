// Where the map sits on the canvas: integer zoom, pan in whole pixels, and the arithmetic that
// turns a pointer position into a tile. Pure, so it is tested without a page.

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 16;

/** A tile (tx, ty) covers the pixels from (ox + tx * zoom, oy + ty * zoom), `zoom` pixels on a side. */
                           
                        
                      
                      
 

                       
                         
                          
 

const clampZoom = (zoom        )         => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom)));

/** Keep the map in reach: a map smaller than the canvas is centred, a larger one cannot be dragged off its edges. */
export function clampPan(view          , map      , canvas      )           {
  const fit = (offset        , mapPx        , canvasPx        ) => (mapPx <= canvasPx ? Math.round((canvasPx - mapPx) / 2) : Math.min(0, Math.max(canvasPx - mapPx, Math.round(offset))));
  return { zoom: view.zoom, ox: fit(view.ox, map.width * view.zoom, canvas.width), oy: fit(view.oy, map.height * view.zoom, canvas.height) };
}

/** The largest integer zoom at which the whole map is visible (at least 1), centred. */
export function fitView(map      , canvas      )           {
  const zoom = clampZoom(Math.floor(Math.min(canvas.width / map.width, canvas.height / map.height)));
  return clampPan({ zoom, ox: 0, oy: 0 }, map, canvas);
}

/** Change the zoom so the tile under canvas pixel (px, py) stays under it. */
export function zoomAt(view          , zoom        , px        , py        , map      , canvas      )           {
  const next = clampZoom(zoom);
  const tx = (px - view.ox) / view.zoom;
  const ty = (py - view.oy) / view.zoom;
  return clampPan({ zoom: next, ox: px - tx * next, oy: py - ty * next }, map, canvas);
}

export const panBy = (view          , dx        , dy        , map      , canvas      )           => clampPan({ ...view, ox: view.ox + dx, oy: view.oy + dy }, map, canvas);

/** Scroll so that tile (tx, ty) is in the middle of the canvas, as far as the map allows. */
export function centreOn(view          , tx        , ty        , map      , canvas      )           {
  return clampPan({ zoom: view.zoom, ox: canvas.width / 2 - (tx + 0.5) * view.zoom, oy: canvas.height / 2 - (ty + 0.5) * view.zoom }, map, canvas);
}

/** The tile under a canvas pixel, or null outside the map. */
export function tileAt(view          , map      , px        , py        )                                                    {
  const x = Math.floor((px - view.ox) / view.zoom);
  const y = Math.floor((py - view.oy) / view.zoom);
  return x >= 0 && y >= 0 && x < map.width && y < map.height ? { x, y } : null;
}

/** The tile under a canvas pixel, clamped into the map, for drags that run past its edge. */
export function nearestTile(view          , map      , px        , py        )                                             {
  const x = Math.floor((px - view.ox) / view.zoom);
  const y = Math.floor((py - view.oy) / view.zoom);
  return { x: Math.min(map.width - 1, Math.max(0, x)), y: Math.min(map.height - 1, Math.max(0, y)) };
}

/**
 * A pointer position in canvas pixels. The page scales the canvas with CSS, so the rectangle the
 * element occupies on screen is not its pixel size; this undoes that.
 */
export function canvasPoint(rect                                                                                                  , clientX        , clientY        , canvas      )                                             {
  if (rect.width <= 0 || rect.height <= 0) throw new Error('The map canvas has no size on the page, so a pointer position cannot be placed on it.');
  return { x: ((clientX - rect.left) * canvas.width) / rect.width, y: ((clientY - rect.top) * canvas.height) / rect.height };
}
