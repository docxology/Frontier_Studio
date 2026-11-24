# Project format

A game made in the studio is a project: a folder with a `project.json` and, later, the maps and art it refers to. The types are in `src/content/project.ts`, and `validateProject()` there is the authority on what is valid. The format is described once, as data, in `src/content/schema.ts`; the validator and [project.schema.json](project.schema.json) (a JSON Schema for editors and agents) are both derived from it. `node tools/schema.mjs` rewrites the schema file and the gate fails when it is stale. `projects/starter/` is the reference project.

## Version 1, as implemented

```json
{
  "format": 1,
  "id": "starter",
  "name": "Starter Frontier",
  "world": {
    "generator": "sample",
    "seed": 20261124,
    "width": 60,
    "height": 36,
    "regions": [{ "name": "Fernreach", "hue": 128 }]
  },
  "moves": [{ "id": "nudge", "name": "Nudge", "hue": null, "power": 35 }],
  "species": [
    { "id": "mistling", "name": "Mistling", "hue": null, "stats": { "vigor": 40, "force": 35, "guard": 35, "pace": 50 }, "moves": ["nudge"] }
  ]
}
```

| Field | Rule |
|---|---|
| `format` | The format version. This document describes 1. |
| `id`, `name` | Non-empty strings. |
| `world.generator` | A name from the registry in `src/world/generators/`: `sample` (meadows and roads) or `cave` (tunnels in rock). Any other name is rejected and the valid names are listed. |
| `world.seed` | An integer. The same seed always gives the same world. |
| `world.width`, `world.height` | Integers from 16 to 255. |
| `world.regions` | One to 255 regions, each with a name and a signature hue in degrees from 0 up to, not including, 360. |
| `moves[]` | `id` (lowercase letters, digits and hyphens, unique), `name`, `hue` (a hue or `null`), `power` (0 to 250). |
| `species[]` | `id`, `name`, `hue` (a hue, or `null` for achromatic), four stats from 1 to 255, and at least one move id that exists. |
| `reveal` | Optional. The reveal curves as one object, given whole when given: `stages` (`sketch`, `mono`, `spectrum`, `metallic`), the ramps `texels`, `mist`, `saturation`, `hue` and `metallic` (each `{ "from", "to" }`), and `sightCapOffset`; every number from 0 to 1. Absent means the defaults. A tuning that breaks an invariant of [REVEAL.md](REVEAL.md) is refused at boot, naming it, under the path `reveal`. Adding it needs no format change or migration. |

Validation reports every problem with its path, such as `species[0].moves[0]`. A project with any problem does not boot.

## Migrations

`src/content/migrate.ts` holds a chain of steps, each taking a project from version n to n + 1. `bootProject` runs `migrate()` before validation, so an older project opens as the current version; the stored value is copied, never changed. A project from a newer format than the build knows is refused with a message saying so. Version 1 is the first, so the chain is empty; any change to the format adds a step and raises `PROJECT_FORMAT`.

## Where it is going

The format grows by issue, each with a migration from the version before (X-01):

- Authored maps as layered tile grids, replacing the generator (W-01).
- Regions with palettes and reveal tuning (W-02, R-01).
- Encounter tables, people, signs, warps, events and flags (W-06 to W-08, C-09).
- Tilesets and sprites with provenance records (T-01, X-05).
- Saved games, kept apart from projects (X-03).

Two rules will not change. A project is plain data that can be read, compared and written by hand or by an agent. And a project never contains code.
