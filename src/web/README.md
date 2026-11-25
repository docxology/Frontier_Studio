# src/web

Loading that only a browser can do: fetching and decoding the atlas images a project names, and decoding or writing image files with the browser's own codec. The studio page and the exported player share it. Layer map: [src/README.md](../README.md).

**Imports:** `core`, `world`, `content`, `runtime`. Not headless.

| File | What it holds |
|------|---------------|
| `atlasLoader.ts` | `loadAtlases`: fetches every atlas the stored project's tilesets name from `<base>art/<file>` and decodes it to RGBA bytes. |
| `imageCodec.ts` | `decodeImage` (PNG, GIF, JPEG or WebP to RGBA bytes, no premultiplying) and `encodeImage` (RGBA bytes to PNG); used by the art workshop. |

## Before you change it

- Headless layers take pixels already decoded, so this is the only place the browser's decoder is called. The tests do not run these files; they decode PNG with `tests/support/png.ts` instead.
- Keep it thin: decisions about what to load belong to [runtime](../runtime/README.md) and [studio](../studio/README.md).
