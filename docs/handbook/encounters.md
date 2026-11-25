# Encounters

The Encounters workshop decides what lives where. A map has zones, numbered patches painted on its encounters layer; a project has one table for each zone, saying how likely a meeting is on each tile entered and which species, at which levels and with what weight, can turn up. The workshop edits those tables, shows each species' odds as it will be, and walks a seeded stretch of ground so you can see what a player would meet. This page covers its screen and the checks it makes. It does not cover painting zones, which the [Maps workshop](maps.md) does, or what happens once a creature is met, which is the battle ([RULES.md](../RULES.md)). The code is `src/studio/encounters/`; the edits are in `model.ts` and are tested in Node.

## How a table works

A table is an entry of `encounters` in `project.json`: a `zone` from 1 to `MAX_ZONE` (255; 0 on a map means no zone), a `chance` from 0 to 1, and `entries`, each a `species`, a `weight` from 1 to `MAX_WEIGHT` (1000) and a level range from `MIN_LEVEL` to `MAX_LEVEL` (1 to 50) written `{ min, max }`. The fields are in [PROJECT_FORMAT.md](../PROJECT_FORMAT.md); the roll is `rollEncounter` in `src/world/encounters.ts`.

Each time the player enters a tile of a zone that has a table, the game rolls once. With probability `chance` something is met; the species is chosen by weight (an entry's share is its weight over the table's total, and a species listed twice has its shares added), and its level is drawn evenly from the entry's range. The roll uses the game's own seeded generator, which starts from the project's id, so the same path in a fresh game meets the same creatures. A meeting raises an `encounter` event; in the Playtest it begins a wild battle when a creature in the party can fight ([playtest.md](playtest.md)), and otherwise shows the line "Something stirs in the grass".

Zones are numbered for the whole project, not for one map. The same zone number painted on two maps uses the same table.

## The screen

Three columns: the zones, the selected zone's table, and a walk with warnings. Every edit is one undo step, and a refused edit is shown as a sentence under the table.

### Zones

Every zone that has a table or is painted on any map, in number order. Each row shows a colour swatch, the zone number, the table's chance as "n% a tile" (or "no table"), and where it is painted as `map: tiles` for each map (or "painted nowhere"). A row marked **check** has a warning. **Add a table** takes the lowest painted zone that has no table, or if there is none, the lowest unused number; its table starts with a chance of 10 percent and one entry, the project's first species at weight 1 and levels 2 to 5. It is refused when the project has no species yet, so add one in the [Creatures workshop](creatures.md) first.

### The table

| Control | Does |
|---|---|
| **Chance per tile (%)** | A number from 0 to 100. Under it, a line says "On average one meeting every n tiles walked", or that nothing is ever met when the chance is 0. |
| **Species** | A list of the project's species. A species the project no longer has is shown as "(missing)". |
| **Weight** | A whole number from 1 to 1000. |
| **Levels** | A lowest and a highest level, each from 1 to 50. The lowest cannot be above the highest; raise or lower the other end first. |
| **Odds** | A bar and the percentage this entry takes of the table. When a species is listed more than once, the tooltip gives its total. |
| **Up**, **Down**, **Remove** | Reorder or remove an entry. The last entry cannot be removed: delete the table instead. |
| **Add a species** | Adds an entry at the end, for the first species the table does not list yet, at weight 1 and levels 2 to 5. |
| **Delete the table** | Removes the table. Painted tiles of that zone then meet nothing. |
| **Paint this zone in the map workshop** | Opens the Maps workshop on the encounters layer of a map that paints the zone (the first map if none does). |

When a zone is painted on a map but has no table, the panel says nothing is met there and offers **Create the table for zone n**.

Entry order does not change the odds, which depend on weights only. It does change which creature a given draw picks, so reordering a table changes which creature a given path meets.

### Simulate a walk

Pick a table and set **Tiles** (1 to `MAX_WALK`, a million, default 10000) and a **Seed** (a whole number; it starts as the generator state a fresh game of this project begins with). **Walk** rolls the table once per tile with the game's own roll and reports:

- how many meetings in how many tiles, the rate as a percentage of tiles, and the chance the table says;
- a table of **Species**, how many were **Met**, the share **Seen** in the walk and the share **Shown** by the odds;
- a line saying whether every species is within `WALK_TOLERANCE_POINTS` (1.5) percentage points of its shown odds, or that a short walk can sit further away and should be lengthened;
- the first 200 meetings, each as "tile n: species, level n" (the tally counts all of them).

The same seed and table give the same walk. After you edit the table, the walk says it is out of date until you walk again.

### Warnings

- A zone painted on a map but with no table: "Zone n is painted on k tiles of map … but has no table, so nothing is met there."
- A table whose zone is painted on no map: "Zone n has a table but is painted on no map, so it can never be met."

A species that appears in no table, starting party, challenger's party, battle step or earlier form is warned about in the validation panel and is described in [creatures.md](creatures.md).

## By hand

`encounters` in `project.json` is a list of the tables above. Zones are painted into a map file's `encounters` layer, a row at a time like any other layer ([maps.md](maps.md)); `tools/paint-encounters.mjs` paints a zone for each region wherever the ground is a chosen kind. `node tools/frontier.mjs validate <project>` names the path of any mistake, such as `encounters[0].entries[1].level`.
