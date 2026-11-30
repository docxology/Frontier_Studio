// Top-down, heights maps only: where the ground steps, a bright lip on the higher tile and a shadow on
// the lower one; where a wall stands taller than a tile, a short shadow on the ground to its south.
// Light comes from the north-west, so shadows fall south and east. Only tiles the player has begun
// to see are marked, so the relief gives nothing away. Pure arithmetic over the frame's own bytes:
// the colours stay whatever the reveal made them, only lighter or darker.

                                                 
import { valueAt } from '../world/exploration.js';
import { levelAt, wallHeightAt } from '../world/heights.js';
import { cameraOrigin } from './camera.js';
                                        

const SHADOW = 0.62;
const LIP = 0.28;

/** Shadow width in pixels for a drop of `levels` ground levels, for a tile `tilePx` wide. */
export const ledgeShadowPx = (levels        , tilePx        )         => Math.min(Math.floor(tilePx / 2), 2 + 2 * levels);

/** Shadow width in pixels cast on the south tile by a wall of `height` tiles. */
export const wallShadowPx = (height        , tilePx        )         => (height > 1 ? Math.min(Math.floor(tilePx / 2), Math.round((height - 1) * tilePx * 0.5)) : 0);

function darken(frame       , x        , y        , k        )       {
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return;
  const i = (y * frame.width + x) * 4;
  frame.data[i] = frame.data[i]  * k;
  frame.data[i + 1] = frame.data[i + 1]  * k;
  frame.data[i + 2] = frame.data[i + 2]  * k;
}

function lighten(frame       , x        , y        , k        )       {
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return;
  const i = (y * frame.width + x) * 4;
  for (let c = 0; c < 3; c++) frame.data[i + c] = frame.data[i + c]  + (255 - frame.data[i + c] ) * k;
}

export function drawRelief(state           , frame       , tilePx        )       {
  const { map, field } = state;
  const { left, top } = cameraOrigin(state, frame.width, frame.height, tilePx);
  const tx0 = Math.floor(left);
  const ty0 = Math.floor(top);
  const tx1 = Math.floor(left + frame.width / tilePx);
  const ty1 = Math.floor(top + frame.height / tilePx);
  const sx = (tx        )         => Math.round((tx - left) * tilePx);
  const sy = (ty        )         => Math.round((ty - top) * tilePx);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height || valueAt(field, tx, ty) <= 0) continue;
      const level = levelAt(map, tx, ty);
      const px = sx(tx);
      const py = sy(ty);
      // Each side whose neighbour lies lower: a lip along this tile's edge, and on the south and east a shadow inside the neighbour.
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]         ) {
        const drop = level - levelAt(map, tx + dx, ty + dy);
        if (drop <= 0) continue;
        for (let i = 0; i < tilePx; i++) {
          if (dy !== 0) lighten(frame, px + i, dy < 0 ? py : py + tilePx - 1, LIP);
          else lighten(frame, dx < 0 ? px : px + tilePx - 1, py + i, LIP);
        }
        if (dx < 0 || dy < 0) continue;
        if (valueAt(field, tx + dx, ty + dy) <= 0) continue;
        const width = ledgeShadowPx(drop, tilePx);
        for (let s = 0; s < width; s++) {
          const k = SHADOW + (1 - SHADOW) * (s / width);
          for (let i = 0; i < tilePx; i++) {
            if (dy > 0) darken(frame, px + i, py + tilePx + s, k);
            else darken(frame, px + tilePx + s, py + i, k);
          }
        }
      }
      // A tall wall shades the ground to its south.
      const shadow = wallShadowPx(wallHeightAt(map, tx, ty), tilePx);
      if (shadow > 0 && valueAt(field, tx, ty + 1) > 0 && wallHeightAt(map, tx, ty + 1) === 0) {
        for (let s = 0; s < shadow; s++) for (let i = 0; i < tilePx; i++) darken(frame, px + i, py + tilePx + s, SHADOW + (1 - SHADOW) * (s / shadow));
      }
    }
  }
}
