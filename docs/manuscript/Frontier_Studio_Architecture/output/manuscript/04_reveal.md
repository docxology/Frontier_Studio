# The reveal contract {#sec:reveal}

This section shows how the reveal turns how well a place is known into how it looks and sounds. Every formula is the
arithmetic of the reveal layer and of the view-side sampling in `src/render/sample.ts`, in the order the code applies it,
with the shipped defaults. It starts with the quantity everything depends on, exploration, and how play raises it; then it
gives the function that maps exploration to appearance, the colour function that applies it, and what else reads the same
value.

## The exploration field {#sec:field}

Each tile carries one number, its exploration $e$, from zero (never seen) to one (mastered), in a flat array of
single-precision floats owned by the game state. A value only rises, and only the simulation writes it ([@sec:views]).
Sight raises a value up to a cap, and deeds past it.

## Sight {#sec:sight}

On every step the simulation raises the tiles around the player. A tile at distance $d$ from the player, measured
to its centre and inside the radius $R$, gains exploration at a rate that falls in a straight line from $\rho$ at the
player to nothing at the radius, and is never raised above the sight cap $e_{\mathrm{cap}}$ ([@eq:sight]):

$$ e' = \min\!\Big(e_{\mathrm{cap}},\; e + \rho\,\Delta t\,\big(1 - \tfrac{d}{R}\big)\Big) \quad (d < R,\; e < e_{\mathrm{cap}}) $$ {#eq:sight}

with $\rho$ equal to 0.55 per second, $R$ equal to 4.5 tiles and $\Delta t$ one step. The cap
lies just short of the Spectrum start $e_S$ (0.6),

$$ e_{\mathrm{cap}} = e_{S} - \frac{1}{D} $$ {#eq:cap}

with $D$ equal to 512, so $e_{\mathrm{cap}}$ is about 0.598. A tile lifted by sight alone is in
the Mono stage: sharp, clear and one colour.

Sight is taken from the player's tile and never from a camera, so the chase view may look at ground the player has not
seen; such ground draws as its own exploration says.

Which tiles are in sight is the **eye-wide sight set**: the tiles visible by symmetric shadow casting from the player's
tile, widened by rays from 9 eye positions across it because the first-person eye can stand anywhere in
the tile. Walls are in the set, because they are seen, but nothing behind them is. On a map with heights a tile stops
sight when its top is above the eye, which stands 0.5 tiles above the ground the player stands on, so a low
fence is seen over.

## Deeds and beacons {#sec:deeds}

A deed is plain data, and one function is the only code that writes the field for it. Deeds reach past the sight
cap up to one, never lower a tile, and, unlike sight, are not occluded by walls. There are three.

- **A beacon.** While the player stands on a beacon tile, a circle of radius 8 tiles gains
  exploration at 0.6 per second at its centre, falling in a straight line to nothing at the edge. The
  first time also lights the beacon and sets a flag that scripts can test.
- **A first capture.** The first capture of a species opens a circle of radius 3 tiles around
  the player by 0.25 at the centre, once.
- **A finished task.** A deed step in the task's script sets every tile of the region to one; completing a task
  fills nothing by itself.

A stage change is announced as an event for tiles within 9 tiles of the player.

## Stages and thresholds {#sec:stages}

The stage is a name for where $e$ sits. It labels interfaces, picks the stage marks and the number of music voices,
and does not drive the picture; the five parameters below do ([@tbl:stages]; [@fig:stages]). The names are those of
`REVEAL_STAGES` in `src/reveal/reveal.ts`, written with a capital in prose.

| Stage | Starts at | What is seen | How it is reached |
|----------|----------|---------------------------------------------|-----------------------------------|
| Unseen | 0 | coarse blocks, heavy mist, gray | the starting condition |
| Sketch | 0.15 | sharper and clearing, still gray until late | sight |
| Mono | 0.4 | full detail, nearly clear air, the region's one colour | sight, up to the cap |
| Spectrum | 0.6 | hues open outward from the signature | a deed |
| Metallic | 0.85 | full colour with a moving sheen | a deed, such as a finished task |

: The five stages, the exploration value at which each starts under the default tuning, and what the player sees. {#tbl:stages}

![The five stages, left to right, each drawn by the real top-down view (upper row) and the real first-person view (lower row) at the same place in the starter project. Each frame fills every tile with one exploration value: the middle of the stage, and for the last stage full exploration. Note that the second column is sharper but still gray, and that colour first appears in the third.](../../output/figures/fig_stages.png){#fig:stages width=100%}

## The reveal function and its curves {#sec:curves}

The function `reveal(e)` returns the stage and five parameters, each following a smoothstep ([@eq:ramp]) between two
exploration values:

$$ \psi(e; a, b) = t^{2}(3 - 2t), \qquad t = \operatorname{clamp}\!\Big(\frac{e - a}{b - a},\, 0,\, 1\Big) $$ {#eq:ramp}

Writing $\psi_x$ for the ramp of parameter $x$ with its own ends, the parameters are

$$ \begin{aligned}
\tau(e) &= 2^{\operatorname{round}(1 + 3\, \psi_{\tau}(e))} &&\text{texels along a tile edge}\\
\mu(e) &= 1 - \psi_{\mu}(e) &&\text{mist}\\
\sigma(e) &= \psi_{\sigma}(e) &&\text{saturation}\\
\eta(e) &= 360\, \psi_{\eta}(e) &&\text{open hue span, in degrees}\\
M(e) &= \psi_{M}(e) &&\text{metallic strength}
\end{aligned} $$ {#eq:params}

with the ends in [@tbl:ramps]. The texel count takes the powers of two from 2 to 16,
stepping where $1 + 3 \psi_\tau$ crosses a half. The curves are drawn from `reveal()` itself ([@fig:curves]).

![The reveal curves, drawn from `reveal()` itself. Each parameter is scaled to run from zero to one and the stage starts are marked. The texel count steps because it is a power of two. Note that the other curves are smooth, and that hue span and metallic strength start only after saturation has finished rising.](../../output/figures/fig_curves.png){#fig:curves width=85%}

| Parameter | Runs from | Ramp starts at | Ramp ends at |
|--------------------|-------------------------|---------------------------|----------------------------|
| detail | 2 texels | 0 | 0.4 |
| mist | full veil | 0 | 0.45 |
| saturation | gray | 0.3 | 0.55 |
| hue span | one hue | 0.6 | 0.85 |
| metallic | matte | 0.85 | 1 |

: The five ramps of the default tuning. A parameter is at its first value at and below the start and at its last value at and above the end. {#tbl:ramps}

The ramps are ordered on purpose, and the order is checked ([@sec:invariants]).

### Tuning {#sec:tuning}

The numbers that shape the curves are one plain value, `RevealTuning`, which a project may replace; the views, the sight
cap, the stage events and sound read it from the game state. `checkTuning` checks every invariant of [@sec:invariants] on
a grid of 2001 points and around every ramp end and stage start, and booting refuses a project whose
tuning breaks any.

## Drawing a colour {#sec:colour}

The function `applyReveal` takes the colour a thing would have when mastered, in hue $h$, saturation $s$ and
lightness $l$ [@smith1978hsl], and returns the colour to draw. Its inputs are the region's signature hue $h_s$, the open
span $\eta$, saturation $\sigma$, metallic strength $M$ and mist $\mu$ from [@eq:params], a highlight term $q$ between
zero and one, and the view's own extra veil $x$. The result is an RGB colour $\mathbf{u}'$ ([@eq:colour]), where
$\mathbf{u}$ is the colour that the first three lines give in hue, saturation and lightness:

$$ \begin{aligned}
h' &= h_s + \operatorname{clamp}\!\big(\Delta(h, h_s),\, -\tfrac{\eta}{2},\, \tfrac{\eta}{2}\big)\\
s' &= \max\!\big(s,\, f\big)\,\sigma, \qquad f = 0.3\Big(1 - \frac{\eta}{360}\Big)\\
l' &= \operatorname{clamp}\!\Big(\tfrac{1}{2} + \big(l - \tfrac{1}{2}\big)\big(1 + 0.35\,M\big) + 0.22\,M\,q^{2},\, 0,\, 1\Big)\\
\mathbf{u}' &= \mathbf{u} + (\mathbf{g} - \mathbf{u})\,\operatorname{clamp}\!\big(0.82\,\mu + x,\, 0,\, 1\big)
\end{aligned} $$ {#eq:colour}

where $\Delta$ is the signed short-way difference of two hues and $\mathbf{g}$ is the mist colour, a gray of 0.79
in each channel. The first line, for a region with the default order, pulls a
source hue toward the signature until it is within half the span: at span zero every colour is the signature hue, at
the maximum nothing moves. The floor $f$ tints grays with the signature hue while few hues are open, so the single colour
reads on stone as well as grass. The third line only adds light. A view snaps texture coordinates to the texel count,
$\operatorname{quantize}(u, \tau) = (\lfloor u\tau \rfloor + \tfrac{1}{2})/\tau$.

### Detail without popping {#sec:detail}

Left alone, the texel count changes picture in a single frame. A module of the reveal layer, `src/reveal/detail.ts`,
keeps the level $L(e) = 1 + 3\, \psi_{\tau}(e)$ continuous across its 4 whole levels and draws a tile
from the two neighbouring powers of two, weighted by the fractional part $w$ of $L$. By default the colours $\mathbf{u}_a$ and $\mathbf{u}_b$ of
the two quantized samples are mixed, $(1 - w)\,\mathbf{u}_a + w\,\mathbf{u}_b$; in the alternative mode an ordered dither [@bayer1973] takes the finer sample where
$w$ exceeds the threshold at that pixel.

### Mist that moves {#sec:mist}

The extra veil $x$ may carry drifting noise: 3 layers of value noise over world position and the
clock, the same in every view. With noise $n$ between zero and one ([@eq:mistnoise]),

$$ x = \mu\,\big(n - \tfrac{1}{2}\big)\,0.7\, \xi $$ {#eq:mistnoise}

where $\xi$ is a body factor that grows with distance and is neutral from above. The veil is proportional to the tile's
own mist $\mu$, so a clear tile gets exactly nothing, and it swings around its mean. First person adds a distance haze,
heavier on unknown ground.

### Metallic {#sec:metal}

Each view supplies a band $\beta$ for the highlight, which only adds light, and only from the Metallic stage. From above,
a glint sweeps diagonally across the ground, one sweep taking 8 seconds; on the ground, from the
first-person or chase eye, the band is a Blinn-style term [@blinn1977] that depends on the viewing direction. The
highlight $q$ that the colour function takes scales the band by what the ground takes ([@eq:highlight]),

$$ q = \gamma_k\,\big(B + (1 - B)\,\beta\big) $$ {#eq:highlight}

where $\beta$ is between zero and one, $B$ is a base of 0.15 and $\gamma_k$ is a gain for the tile kind: water, beacons and
rock take the most, the grasses the least, and a kind the table does not know takes 0.3.

### Smoothing between tiles {#sec:smoothing}

The simulation stores one value per tile. The views read it smoothly: the value at a point is the bilinear
interpolation of the four nearest tile centres, so mist, saturation and hue fade across a tile edge instead of
stepping, and at a tile centre it equals the stored value exactly. The texel count is not smoothed, so blocks stay aligned
to the grid, and the sampled value is rounded to one over 1024.

## Region palettes and soft borders {#sec:regions}

A region is a name and a signature hue with two optional fields. Its **order** says in what sequence the other hues
open once the signature shows: evenly both ways, one way round the wheel, or by named arcs. Its **mist tint** moves the mist colour from gray toward a chosen hue by at most 0.3 of
the way and in proportion to saturation, so a gray tile stays gray. A region's own hue shows exactly from 2
tiles away from any other region, and closer in it moves toward each neighbour's hue by a smoothstep of the distance,
halfway on the border.

## Things, moments, access and sound {#sec:things}

Four more consumers read the same exploration value and the same tuning: creatures and other things on the map, the pulse
that marks a stage change, a gray-only channel for players who cannot rely on colour, and the music.

**Things.** A creature has knowledge $k$ between zero and one, kept for each species, and goes through the same two
functions as a tile; there is no second ramp. A thing on the map is drawn with the lower of what is known of it and
how explored its tile is ([@eq:knowledge]),

$$ e^{*} = \min(k,\, e) $$ {#eq:knowledge}

so a mastered creature in unseen ground is still a gray shape, and an unmet one stays gray on mastered ground.

**Moments.** When a place changes stage, a short pulse spreads from it. It is a glow of white, so gray ground stays
gray, and it takes the region's hue only over tiles that are themselves in the Mono stage or later. A pulse lasts
1.2 seconds and reaches 3.5 tiles, or 9 for a beacon or task.

**Reveal without colour vision.** A second channel works in gray and is off by default. **Stage marks** lay a pattern
over each tile on a grid of 8 by 8 cells, a different one for each stage: Sketch marks
8 of 64 cells as dots, Mono 16 as bars, Spectrum 21 as
diagonals and Metallic 24 as a crosshatch, moving a pixel 0.92 of the way to ink or paper, so
they are carried by luminance and not hue. A **thinner mist** multiplies the veil by 0.45. The
studio warns when touching regions have hues closer than 25 in `CIE76` colour difference under simulated
colour-vision deficiency [@machado2009].

**Sound.** Sound follows the same value under the same tuning. The cutoff of a low-pass filter on the music runs from
600 hertz in unknown ground to 18000 hertz, geometrically in a smoothstep of exploration up to the
Mono start $e_M$ ([@eq:cutoff]),

$$ \nu(e) = \nu_{\text{fog}}\Big(\frac{\nu_{\text{open}}}{\nu_{\text{fog}}}\Big)^{\psi(e;\,0,\,e_{M})} $$ {#eq:cutoff}

so fog is muffled ($\nu_{\text{fog}}$ and $\nu_{\text{open}}$ are the two cutoffs). Music voices grow with the stage to 8 from Spectrum, and a shimmer joins at Metallic.

## Invariants {#sec:invariants}

These hold for every view and every tuning that boot accepts, each checked in `checkTuning` or on drawn frames by a test.

- **The ends are fixed.** Unseen exploration draws the coarsest, gray, fully misted look; full exploration draws the finest.
- **Stages come in order**, and **every parameter moves one way** as exploration grows.
- **The order is fixed:** detail before colour, saturation full before any second hue, clear air before more hues, no metal
  before the whole wheel.
- **Sight alone ends at one full colour.**
- **An unexplored world drawn in any view contains no coloured pixel.**
