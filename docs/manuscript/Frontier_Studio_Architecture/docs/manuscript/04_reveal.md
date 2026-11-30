# The reveal contract {#sec:reveal}

This section establishes the reveal as three functions and the conditions they keep. The first is the exploration field, the one
input, with the rules that raise it. The second is the reveal map, which turns one exploration value into five appearance
parameters. The third is the colour function, which applies the parameters to a source colour. Every formula is the arithmetic
of the reveal layer and of the view-side sampling in `src/render/sample.ts`, in the order the code applies it, with the shipped
defaults. Each statement says whether it is proved from the definitions, checked by sampling in the code, or only tested.

## The exploration field {#sec:field}

\begin{definition}[Exploration field]\label{def:field}
Let \(T\) be the tiles of the map being played, a grid of cells. The \emph{exploration field} is a function \(E : T \to [0,1]\),
stored as a flat array of single-precision floats owned by the game state. A value \(e = E(t)\) is how well tile \(t\) is known:
zero is never seen, one is mastered. A position outside the map has no tile and reads as zero.
\end{definition}

Two things raise the field, sight and deeds, and between them they are the only writes the step makes to it.

\begin{proposition}[The field rises along the step]\label{prop:field-rises}
Let \(G_{0}\) be a state just booted, restored or restarted, and let \(G_{1}, G_{2}, \dots\) follow it by calls of \(\operatorname{step}\) with
\(\Delta t \ge 0\) and with every deed amount and radius non-negative. Then for every tile \(t\) the values \(E_{n}(t)\) do not decrease
with \(n\), and none exceeds one.
\end{proposition}

\begin{proof}[Proof sketch]
The step writes the field in two ways. Sight (\defref{def:sight}) replaces a value \(e\) by
\(\min(e_{\mathrm{cap}}, e + g)\) only where \(e < e_{\mathrm{cap}}\), with a gain \(g \ge 0\); since \(e < e_{\mathrm{cap}}\) the result is at
least \(e\). A deed (\defref{def:deed}) either sets every tile of a region to one, which is at least any value, or raises a tile
by a non-negative gain with the same rule and the cap one. A value that already meets its cap is left alone. The field stores
single-precision numbers, rounding is monotone, and a stored value is representable, so rounding the new value cannot take it
below the old.
\end{proof}

The proposition is scoped, and the scope matters. **Held in** `src/world/exploration.ts` and `src/world/deeds.ts`;
**checked by** the test that exploration never decreases (`tests/world.test.ts`), by the sight and deed tests
(`tests/sight.test.ts`, `tests/deeds.test.ts`) and by every recording replay. **Not shown:** the field is replaced
wholesale at four places that are not the step. A boot starts it at zero. A restart sets it from a fresh game. A saved game
keeps one byte for each tile, rounded down, so a loaded value can be up to one part in two hundred and fifty-five below the
value saved. A switch of map re-points to the other map's field. Outside the step, the studio's playtest tools can set a tile
or fill the field to a chosen value, which can lower it, and they are refused while a recording is being made. Tests and the
figure code write the field directly to set a scene. The sentence that the simulation is the only writer is therefore exact
for the play of a game between a boot or a load and the next restart or load.

## Sight {#sec:sight}

On every step the simulation raises the tiles around the player. A tile at distance $d$ from the player, measured
to its centre and inside the radius $R$, gains exploration at a rate that falls in a straight line from $\rho$ at the
player to nothing at the radius, and is never raised above the sight cap $e_{\mathrm{cap}}$ ([@eq:sight]):

$$ e' = \min\!\Big(e_{\mathrm{cap}},\; e + \rho\,\Delta t\,\big(1 - \tfrac{d}{R}\big)\Big) \quad (d < R,\; e < e_{\mathrm{cap}}) $$ {#eq:sight}

with $\rho$ equal to {{SIGHT_RATE}} per second, $R$ equal to {{SIGHT_RADIUS}} tiles and $\Delta t$ one step. The cap
lies just short of the Spectrum start $\theta_{3}$ ({{STAGE_SPECTRUM}}),

$$ e_{\mathrm{cap}} = \theta_{3} - \varepsilon $$ {#eq:cap}

with $\varepsilon$ equal to one over {{SIGHT_CAP_OFFSET_DENOMINATOR}}, so $e_{\mathrm{cap}}$ is about {{SIGHT_CAP}}. A tile lifted by sight alone is in
the Mono stage: sharp, clear and one colour.

\begin{definition}[Sight]\label{def:sight}
Let \(p\) be the player's position and \(S(p) \subseteq T\) the \emph{eye-wide sight set} of the tile that holds \(p\), out to
\(\lceil R \rceil + 1\) tiles. \emph{Sight} is the update (\ref{eq:sight}) applied at one step to every tile \(t \in S(p)\) whose centre
is nearer than \(R\) to \(p\) and whose value is below the cap (\ref{eq:cap}), with \(d\) the distance from \(p\) itself, not
from its tile, to the centre of \(t\). The set \(S(p)\) is taken from the player's tile and never from a camera.
\end{definition}

Sight is taken from the player's tile and never from a camera, so the chase view may look at ground the player has not
seen; such ground draws as its own exploration says.

The eye-wide set is a sampled bound and not an exact field of view. It starts from the tiles visible by symmetric shadow casting
from the player's tile, with slopes as exact fractions, and widens them by rays from {{EYE_POSITIONS}} eye positions across the
tile, because the first-person eye can stand anywhere in it. Walls are in the set, because they are seen, but nothing behind them
is. On a map with heights a tile stops sight when its top is above the eye, which stands {{HEIGHT_EYE}} tiles above the ground the
player stands on, so a low fence is seen over. **Held in** `src/world/sight.ts` and `src/world/exploration.ts`;
**checked by** `tests/sight.test.ts`, which tests the falloff, the cap, the wall, the symmetry of visibility and the
determinism of the set. **Not shown:** that the ray fan finds every tile an eye could see; the rays are fine enough for a tile
a few tiles wide at the edge of the range and no finer.

## Deeds and beacons {#sec:deeds}

\begin{definition}[Deed]\label{def:deed}
A \emph{deed} is a record of plain data: a kind, a centre, a region, a radius, an amount, a flag that says whether the amount is
a rate, a flag that says whether it fills a region, and optionally the map it opens. Applied for a step of \(\Delta t\) seconds, a
filling deed sets every tile of its region to one; any other deed adds \(g(1 - d/r)\) to each tile within distance \(d < r\) of its
centre, up to one, with \(g\) equal to the amount times \(\Delta t\) when the amount is a rate and to the amount otherwise.
A deed is not occluded by walls and never lowers a tile. There are three kinds: a beacon, a first capture and a finished task.
\end{definition}

One function, `applyDeed` in `src/world/deeds.ts`, is the only code that writes the field for a deed, and rules code never touches
the field; it asks the deed system through `requestDeed` in `src/sim/deeds.ts`, which the step applies at one place. Deeds reach
past the sight cap up to one.

- **A beacon.** While the player stands on a beacon tile, a circle of radius {{BEACON_RADIUS}} tiles gains
  exploration at {{BEACON_RATE}} per second at its centre, falling in a straight line to nothing at the edge. The
  first time also lights the beacon and sets a flag that scripts can test.
- **A first capture.** The first capture of a species opens a circle of radius {{CAPTURE_DEED_RADIUS}} tiles around
  the player by {{CAPTURE_DEED_AMOUNT}} at the centre, once.
- **A finished task.** A deed step in the task's script sets every tile of the region to one; completing a task
  fills nothing by itself.

A stage change is announced as an event for tiles within {{STAGE_EVENT_REACH}} tiles of the player.

## Stages and thresholds {#sec:stages}

The stage is a name for where $e$ sits. It labels interfaces, picks the stage marks and the number of music voices,
and does not drive the picture; the five parameters below do ([@tbl:stages]; [@fig:ar_bands]; [@fig:stages]). The names are those of
`REVEAL_STAGES` in `src/reveal/reveal.ts`, written with a capital in prose.

\begin{definition}[Stage partition]\label{def:stages}
A tuning fixes four numbers \(0 = \theta_{0} < \theta_{1} < \theta_{2} < \theta_{3} < \theta_{4} < 1\), the starts of Sketch, Mono,
Spectrum and Metallic, with the start of Unseen at zero. The \emph{stage} of a value \(e\) is the one with the largest start not
above \(e\): the intervals \([\theta_{k}, \theta_{k+1})\) for the first four stages and \([\theta_{4}, 1]\) for the last partition \([0,1]\),
and a value outside it is first brought into it. A tile is Unseen, Sketch, Mono, Spectrum or Metallic by where \(E(t)\) falls.
\end{definition}

![The stage partition of exploration, with where sight stops and the five ramps of the reveal map drawn from reveal() itself on the same axis. Note that the sight cap lies just short of the Spectrum start, that the detail ramp finishes before saturation starts, and that no hue opens before saturation is full.](../../output/figures/fig_ar_bands.png){#fig:ar_bands width=100%}

| Stage | Starts at | What is seen | How it is reached |
|----------|----------|---------------------------------------------|-----------------------------------|
| Unseen | {{STAGE_UNSEEN}} | coarse blocks, heavy mist, gray | the starting condition |
| Sketch | {{STAGE_SKETCH}} | sharper and clearing, still gray until late | sight |
| Mono | {{STAGE_MONO}} | full detail, nearly clear air, the region's one colour | sight, up to the cap |
| Spectrum | {{STAGE_SPECTRUM}} | hues open outward from the signature | a deed |
| Metallic | {{STAGE_METALLIC}} | full colour with a moving sheen | a deed, such as a finished task |

: The five stages, the exploration value at which each starts under the default tuning, and what the player sees. {#tbl:stages}

The next figure draws the five stages in the real top-down and first-person views.

![The five stages, left to right, each drawn by the real top-down view (upper row) and the real first-person view (lower row) at the same place in the starter project. Each frame fills every tile with one exploration value: the middle of the stage, and for the last stage full exploration. Note that the second column is sharper but still gray, and that colour first appears in the third.](../../output/figures/fig_stages.png){#fig:stages width=100%}

## The reveal function and its curves {#sec:curves}

The function `reveal(e)` returns the stage and five parameters, each following a smoothstep ([@eq:ramp]) between two
exploration values:

$$ \psi(e; \underline{e}, \overline{e}) = t^{2}(3 - 2t), \qquad t = \operatorname{clamp}\!\Big(\frac{e - \underline{e}}{\overline{e} - \underline{e}},\, 0,\, 1\Big) $$ {#eq:ramp}

\begin{lemma}[The ramp]\label{lem:ramp}
For \(\underline{e} < \overline{e}\) the function \(\psi(\cdot\,; \underline{e}, \overline{e})\) is continuous and non-decreasing, equals zero for \(e \le \underline{e}\) and one for \(e \ge \overline{e}\), and
joins both ends with zero slope: on \((\underline{e}, \overline{e})\) its derivative is \(6t(1-t)/(\overline{e}-\underline{e})\), which is positive and vanishes at \(t = 0\) and
\(t = 1\).
\end{lemma}

\begin{proof}
On \((\underline{e},\overline{e})\) write \(\psi = 3t^{2} - 2t^{3}\) with \(t = (e-\underline{e})/(\overline{e}-\underline{e})\), so \(d\psi/de = 6t(1-t)/(\overline{e}-\underline{e})\), and \(0 < t < 1\) makes it
positive. The clamp makes the two outer pieces constant, and \(\psi(0) = 0\), \(\psi(1) = 1\) make the pieces meet.
\end{proof}

Writing $\psi_x$ for the ramp of parameter $x$ with its own ends, the parameters are

$$ \begin{aligned}
\tau(e) &= 2^{\operatorname{round}(1 + 3\, \psi_{\tau}(e))} &&\text{texels along a tile edge}\\
\mu(e) &= 1 - \psi_{\mu}(e) &&\text{mist}\\
\sigma(e) &= \psi_{\sigma}(e) &&\text{saturation}\\
\eta(e) &= {{HUE_SPAN_MAX}}\, \psi_{\eta}(e) &&\text{open hue span, in degrees}\\
M(e) &= \psi_{M}(e) &&\text{metallic strength}
\end{aligned} $$ {#eq:params}

\begin{definition}[Reveal map]\label{def:reveal}
Given a tuning, the \emph{reveal map} sends \(e \in [0,1]\) (a value outside is first clamped into it) to the stage of
\defref{def:stages} and the five parameters of (\ref{eq:params}): a texel count \(\tau\), a mist \(\mu\), a saturation \(\sigma\), a hue
span \(\eta\) in degrees and a metallic strength \(M\), each from its own ramp \(\psi_{x}(\cdot\,; \underline{e}_{x}, \overline{e}_{x})\) with ends \(\underline{e}_{x}
< \overline{e}_{x}\) in \([0,1]\). It is the function \texttt{reveal} of \texttt{src/reveal/reveal.ts}, and it is pure.
\end{definition}

The ends are in [@tbl:ramps]. The texel count takes the powers of two from {{TEXELS_MIN}} to {{TEXELS_MAX}},
stepping where $1 + 3 \psi_\tau$ crosses a half. The curves are drawn from `reveal()` itself ([@fig:curves]).

![The reveal curves, drawn from `reveal()` itself. Each parameter is scaled to run from zero to one and the stage starts are marked. The texel count steps because it is a power of two. Note that the other curves are smooth, and that hue span and metallic strength start only after saturation has finished rising.](../../output/figures/fig_curves.png){#fig:curves width=85%}

| Parameter | Runs from | Ramp starts at | Ramp ends at |
|--------------------|-------------------------|---------------------------|----------------------------|
| detail | {{TEXELS_MIN}} texels | {{TEXELS_FROM}} | {{TEXELS_TO}} |
| mist | full veil | {{MIST_FROM}} | {{MIST_TO}} |
| saturation | gray | {{SATURATION_FROM}} | {{SATURATION_TO}} |
| hue span | one hue | {{HUE_FROM}} | {{HUE_TO}} |
| metallic | matte | {{METALLIC_FROM}} | {{METALLIC_TO}} |

: The five ramps of the default tuning. A parameter is at its first value at and below the start and at its last value at and above the end. {#tbl:ramps}

\begin{proposition}[The ends and the direction]\label{prop:reveal-monotone}
Let every ramp of a tuning have ends \(0 \le \underline{e}_{x} < \overline{e}_{x} \le 1\). Then \(\tau\), \(\sigma\), \(\eta\) and \(M\) do not decrease and \(\mu\) does
not increase as \(e\) grows; the reveal map sends \(0\) to the least texel count, full mist, gray, one hue and matte, and sends \(1\) to
the greatest texel count, no mist, full saturation, the whole wheel and full sheen; and \(\tau\) takes only powers of two.
\end{proposition}

\begin{proof}
By \lemref{lem:ramp} each \(\psi_{x}\) is non-decreasing with \(\psi_{x}(0) = 0\) and \(\psi_{x}(1) = 1\), because \(\underline{e}_{x} \ge 0\) and \(\overline{e}_{x} \le 1\).
Then \(\sigma\), \(\eta\) and \(M\) are non-decreasing images of \(\psi_{x}\), \(\mu = 1 - \psi_{\mu}\) is non-increasing, and \(\tau\)
is a non-decreasing function of \(\psi_{\tau}\) because rounding and \(x \mapsto 2^{x}\) are.
\end{proof}

The proposition is the reason the first two invariants of [@sec:invariants] are cheap to keep: they follow from the shape of
the ramps, and `checkTuning` tests the shape first. The order of the ramps relative to one another is not a consequence of the
definition and is the content of the remaining invariants. **Held in** `src/reveal/reveal.ts`; **checked by**
`tests/reveal.test.ts` (the ramp moves one way, the ends are fixed) and by the golden table of `reveal()` at {{REVEAL_GOLDEN_POINTS}}
points. **Not shown:** that the stored table is the right look; it pins the look the paper describes and fails when it moves.

### Tuning {#sec:tuning}

The numbers that shape the curves are one plain value, `RevealTuning`, which a project may replace; the views, the sight
cap, the stage events and sound read it from the game state. A tuning is \emph{accepted} when `checkTuning` returns no sentence
for it, and booting refuses a project whose tuning is not accepted ([@sec:project]).

## Drawing a colour {#sec:colour}

The function `applyReveal` takes the colour a thing would have when mastered, in hue $h$, saturation $s$ and
lightness $l$ [@smith1978hsl], and returns the colour to draw. Its inputs are the region's signature hue $h_s$, the open
span $\eta$, saturation $\sigma$, metallic strength $M$ and mist $\mu$ from [@eq:params], a highlight term $q$ between
zero and one, and the view's own extra veil $x$. The result is an RGB colour $\mathbf{u}'$ ([@eq:colour]), where
$\mathbf{u}$ is the colour that the first three lines give in hue, saturation and lightness:

$$ \begin{aligned}
h' &= h_s + \operatorname{clamp}\!\big(\Delta(h, h_s),\, -\tfrac{\eta}{2},\, \tfrac{\eta}{2}\big)\\
s' &= \max\!\big(s,\, f\big)\,\sigma, \qquad f = {{TINT_FLOOR}}\Big(1 - \frac{\eta}{{{HUE_SPAN_MAX}}}\Big)\\
l' &= \operatorname{clamp}\!\Big(\tfrac{1}{2} + \big(l - \tfrac{1}{2}\big)\big(1 + {{METAL_CONTRAST}}\,M\big) + {{METAL_GLINT}}\,M\,q^{2},\, 0,\, 1\Big)\\
\mathbf{u}' &= \mathbf{u} + (\mathbf{g} - \mathbf{u})\,\operatorname{clamp}\!\big({{MIST_WEIGHT}}\,\mu + x,\, 0,\, 1\big)
\end{aligned} $$ {#eq:colour}

where $\Delta$ is the signed short-way difference of two hues and $\mathbf{g}$ is the mist colour, a gray of {{MIST_GRAY}}
in each channel. The first line, for a region with the default order, pulls a
source hue toward the signature until it is within half the span: at span zero every colour is the signature hue, at
the maximum nothing moves. The floor $f$ tints grays with the signature hue while few hues are open, so the single colour
reads on stone as well as grass. The third line only adds light. A view snaps texture coordinates to the texel count,
$\operatorname{quantize}(u, \tau) = (\lfloor u\tau \rfloor + \tfrac{1}{2})/\tau$. The steps are drawn in order
([@fig:ar_colour]).

\begin{definition}[Colour function]\label{def:colour}
The \emph{colour function} is \(\operatorname{apply}(\mathbf{c}, p, h_{s}, q, x) \mapsto \mathbf{u}'\), with \(\mathbf{c}\) a source colour
in red, green and blue, \(p\) the parameters of \defref{def:reveal} and \(h_{s}\), \(q\) and \(x\) as above. It converts \(\mathbf{c}\) to hue,
saturation and lightness \((h, s, l)\), forms \(\mathbf{u}\) from \(h'\), \(s'\) and \(l'\) of (\ref{eq:colour}), and mixes \(\mathbf{u}\) toward the
mist colour by the weight in the last line. A region may carry a colour order and a mist tint; the order replaces the symmetric
window of the first line, and the tint moves the mist colour toward a hue by an amount proportional to \(\sigma\)
([@sec:regions]). It is the function \texttt{applyReveal}, with its allocation-free form \texttt{applyRevealInto}, which is the one
copy of the arithmetic.
\end{definition}

![What happens to one pixel between a texture sample and the frame, in the order the source applies it, with the parameter or view input that each step takes. Note that the five parameters of the reveal map are the only things that depend on how well the place is known, and that the mist step comes last.](../../output/figures/fig_ar_colour.png){#fig:ar_colour width=100%}

\begin{proposition}[Zero saturation gives gray]\label{prop:gray}
If \(\sigma = 0\) then for every source colour, signature hue, highlight, veil and region palette the colour function returns a
colour whose red, green and blue are equal.
\end{proposition}

\begin{proof}
With \(\sigma = 0\) the saturation \(s' = \max(s, f)\,\sigma\) is zero, so the chroma of the conversion to red, green and blue is
zero and the three channels are all the lightness \(l'\). The mist colour is a gray, and a region's tint is scaled by \(\sigma\), so
it is zero as well; mixing a gray toward a gray leaves the three channels equal.
\end{proof}

The proposition is what makes the cheapest picture honest: ground at or below the saturation ramp's start is gray whatever
was painted on it. **Held in** `src/reveal/reveal.ts` (`applyRevealInto`); **checked by** the test that unexplored ground
is exactly gray whatever the source colour (`tests/reveal.test.ts`), and, on drawn frames, by the tests that a world with no
exploration draws without a coloured pixel in each of the three views (`tests/views.test.ts`, `tests/chase.test.ts`).
**Not shown:** that every pixel of a frame goes through the colour function. The frame tests show it for the worlds they
draw, but nothing prevents a new drawing path from bypassing it, and that, not the arithmetic, is the part a review has to watch.

\begin{procedure}[Drawing one pixel through the reveal]\label{alg:pixel}
For a ground or wall pixel of a view that reads the world through a tile:
\begin{enumerate}
\item Find the world point the pixel shows and the tile \(t\) that holds it, by the view's own geometry.
\item Read exploration: the stored value \(E(t)\), or, when a neighbour differs, the value interpolated from the four nearest tile
  centres and rounded to one part in {{SMOOTHING_LEVELS}}; take the parameters \(p\) of the reveal map for that value, keeping the texel
  count of tile \(t\) so blocks stay on the grid.
\item Apply the region of \(t\): its colour order and mist tint join \(p\).
\item Snap the texture coordinates to \(\tau\) and sample the tile's texture; while the detail level is not whole, sample the two
  nearest levels and mix them by the fractional part (or dither between them).
\item From the view's highlight band \(\beta\) form \(q\) by (\ref{eq:highlight}) when \(M > 0\), and form the extra veil \(x\) from
  distance haze and, if drawn, the drifting mist.
\item Evaluate the colour function and, if the stage marks are on, lay the mark of the stage over the result.
\item Write the pixel.
\end{enumerate}
\end{procedure}

The steps of \algref{alg:pixel} are the one loop body that `src/render/firstperson.ts` runs for each ground pixel, with the top-down and chase views
using the same functions. **Checked by** `tests/field.test.ts` (smoothing is exact at a tile centre and continuous across
an edge), `tests/detail.test.ts` and the golden frames. **Not shown:** the order of its steps is a description of the
code and not a thing a type enforces.

### Detail without popping {#sec:detail}

Left alone, the texel count changes picture in a single frame. A module of the reveal layer, `src/reveal/detail.ts`,
keeps the level $L(e) = 1 + 3\, \psi_{\tau}(e)$ continuous across its {{DETAIL_LEVEL_COUNT}} whole levels and draws a tile
from the two neighbouring powers of two, weighted by the fractional part $w$ of $L$. By default the colours $\mathbf{u}_a$ and $\mathbf{u}_b$ of
the two quantized samples are mixed, $(1 - w)\,\mathbf{u}_a + w\,\mathbf{u}_b$; in the alternative mode an ordered dither [@bayer1973] takes the finer sample where
$w$ exceeds the threshold at that pixel.

### Mist that moves {#sec:mist}

The extra veil $x$ may carry drifting noise: {{MIST_LAYER_COUNT}} layers of value noise over world position and the
clock, the same in every view. With noise $n$ between zero and one ([@eq:mistnoise]),

$$ x = \mu\,\big(n - \tfrac{1}{2}\big)\,{{MIST_SWING}}\, \xi $$ {#eq:mistnoise}

where $\xi$ is a body factor that grows with distance and is neutral from above. The veil is proportional to the tile's
own mist $\mu$, so a clear tile gets exactly nothing, and it swings around its mean. First person adds a distance haze,
heavier on unknown ground.

### Metallic {#sec:metal}

Each view supplies a band $\beta$ for the highlight, which only adds light, and only from the Metallic stage. From above,
a glint sweeps diagonally across the ground, one sweep taking {{METAL_SWEEP_SECONDS}} seconds; on the ground, from the
first-person or chase eye, the band is a Blinn-style term [@blinn1977] that depends on the viewing direction. The
highlight $q$ that the colour function takes scales the band by what the ground takes ([@eq:highlight]),

$$ q = \gamma_k\,\big(B + (1 - B)\,\beta\big) $$ {#eq:highlight}

where $\beta$ is between zero and one, $B$ is a base of {{METAL_BASE}} and $\gamma_k$ is a gain for the tile kind: water, beacons and
rock take the most, the grasses the least, and a kind the table does not know takes {{METAL_DEFAULT_GAIN}}.

### Smoothing between tiles {#sec:smoothing}

The simulation stores one value per tile. The views read it smoothly: the value at a point is the bilinear
interpolation of the four nearest tile centres, so mist, saturation and hue fade across a tile edge instead of
stepping, and at a tile centre it equals the stored value exactly. The texel count is not smoothed, so blocks stay aligned
to the grid, and the sampled value is rounded to one over {{SMOOTHING_LEVELS}}.

## Region palettes and soft borders {#sec:regions}

A region is a name and a signature hue with two optional fields. Its **order** says in what sequence the other hues
open once the signature shows: evenly both ways, one way round the wheel, or by named arcs. Its **mist tint** moves the mist colour from gray toward a chosen hue by at most {{MAX_MIST_TINT}} of
the way and in proportion to saturation, so a gray tile stays gray. A region's own hue shows exactly from {{BLEND_TILES}}
tiles away from any other region, and closer in it moves toward each neighbour's hue by a smoothstep of the distance,
halfway on the border.

## Things, moments, access and sound {#sec:things}

Four more consumers read the same exploration value and the same tuning: creatures and other things on the map, the pulse
that marks a stage change, a gray-only channel for players who cannot rely on colour, and the music.

**Things.** A creature has knowledge $k$ between zero and one, kept for each species, and goes through the same two
functions as a tile; there is no second ramp. A thing on the map is drawn with the lower of what is known of it and
how explored its tile is ([@eq:knowledge]),

$$ e^{*} = \min(k,\, e) $$ {#eq:knowledge}

so a mastered creature in unseen ground is still a gray shape, and an unmet one stays gray on mastered ground. A sprite and a figure are drawn through the
same blend between two levels of detail and in the color order and tinted mist of the region they stand in, so a thing opens as the ground does and not in steps. A species may carry its own sprite, a front and a back; one that has none is drawn as a shape grown from its identifier.

**Moments.** When a place changes stage, a short pulse spreads from it. It is a glow of white, so gray ground stays
gray, and it takes the region's hue only over tiles that are themselves in the Mono stage or later. A pulse lasts
{{PULSE_SECONDS}} seconds and reaches {{WALK_PULSE_RADIUS}} tiles, or {{STRONG_PULSE_RADIUS}} for a beacon or task.

**Reveal without colour vision.** A second channel works in gray and is off by default. **Stage marks** lay a pattern
over each tile on a grid of {{MARK_CELLS}} by {{MARK_CELLS}} cells, a different one for each stage: Sketch marks
{{MARKS_SKETCH}} of {{MARK_CELL_TOTAL}} cells as dots, Mono {{MARKS_MONO}} as bars, Spectrum {{MARKS_SPECTRUM}} as
diagonals and Metallic {{MARKS_METALLIC}} as a crosshatch, moving a pixel {{MARK_STRENGTH}} of the way to ink or paper, so
they are carried by luminance and not hue. A **thinner mist** multiplies the veil by {{THIN_MIST}}. The
studio warns when touching regions have hues closer than {{MIN_HUE_DELTA_E}} in `CIE76` colour difference under simulated
colour-vision deficiency [@machado2009].

**Sound.** Sound follows the same value under the same tuning. The cutoff of a low-pass filter on the music runs from
{{CUTOFF_FOG}} hertz in unknown ground to {{CUTOFF_OPEN}} hertz, geometrically in a smoothstep of exploration up to the
Mono start $\theta_{2}$ ([@eq:cutoff]),

$$ \nu(e) = \nu_{\text{fog}}\Big(\frac{\nu_{\text{open}}}{\nu_{\text{fog}}}\Big)^{\psi(e;\,0,\,\theta_{2})} $$ {#eq:cutoff}

so fog is muffled ($\nu_{\text{fog}}$ and $\nu_{\text{open}}$ are the two cutoffs). Music voices grow with the stage to {{ALL_VOICES}} from Spectrum, and a shimmer joins at Metallic. A region may carry a tune of its own as data, voices of notes in beats with a tempo and a scale, which a validator checks; a region without one plays the built-in tune, and both pass through the same cutoff and the same voices.

## Invariants {#sec:invariants}

The invariants hold for every tuning that boot accepts and for every view. Three kinds of evidence back them. Those that follow
from the shape of the ramps are proved (\propref{prop:reveal-monotone}). The order of the ramps is checked by `checkTuning`, which
samples a grid of {{TUNING_GRID_POINTS}} points together with a hair either side of every ramp end, stage start and the sight cap,
within a tolerance of ${{TUNING_TOLERANCE}}$; because every parameter is monotone, a violation of an order condition is an
interval that begins at a ramp end, so sampling just past each end finds any overlap wider than the hair and no narrower
one. And the picture is held by tests on drawn frames. Each invariant below says which.

\begin{invariant}[The ends are fixed]\label{inv:ends}
At \(e = 0\) the reveal map gives the least texel count, full mist, gray, one hue and matte; at \(e = 1\) it gives the greatest texel
count, no mist, full colour, the whole wheel and full sheen.
\end{invariant}

\begin{invariant}[The tuning is well formed]\label{inv:wellformed}
Each ramp runs from a smaller number to a larger one inside \([0,1]\); the stage starts rise strictly inside \((0,1)\); and the sight cap
offset is not negative.
\end{invariant}

\begin{invariant}[Every parameter moves one way]\label{inv:monotone}
As \(e\) grows \(\tau\), \(\sigma\), \(\eta\) and \(M\) do not fall and \(\mu\) does not rise.
\end{invariant}

\begin{invariant}[The ramps are ordered]\label{inv:ramp-order}
At every \(e\): if \(\sigma > 0\) then \(\tau \ge {{DETAIL_FIRST_TEXELS}}\) (detail comes before colour); if \(\eta > 0\) then \(\sigma = 1\) (no hue opens before saturation is
full) and \(\mu = 0\) (clear air comes before more hues); if \(M > 0\) then \(\eta\) is the whole wheel (no metal before every hue).
\end{invariant}

\begin{invariant}[Gray to the first stage, one hue to the third]\label{inv:gray}
If \(e \le \theta_{1}\) then \(\sigma = 0\), so by \propref{prop:gray} the tile is exactly gray, whatever its source colour. If \(e <
\theta_{3}\) then \(\eta = 0\): below the Spectrum start every coloured pixel carries the region's signature hue.
\end{invariant}

\begin{invariant}[Sight alone ends at one full colour]\label{inv:sight-cap}
The sight cap lies between zero and the Spectrum start, and at the cap \(\sigma = 1\) and \(\eta = 0\).
\end{invariant}

**Held in** `checkTuning` of `src/reveal/reveal.ts`, which returns one sentence naming each invariant it finds broken.
**Checked by** `tests/reveal.test.ts`: the default tuning keeps every invariant, a tuning that breaks each one is rejected with its
name, a thin overlap between saturation and hue is found by sampling, and a tuning that keeps them but changes the picture still
passes. **Not shown:** \invref{inv:ends}, \invref{inv:wellformed} and \invref{inv:monotone} are proved for a well-formed tuning, and the
rest are decided by sampling. The default tuning has $\theta_{3} - e_{\mathrm{cap}}$ positive, but a tuning with an offset of zero
is accepted, and then the sight cap sits at the Spectrum start; \invref{inv:sight-cap} is the general form, and the sentence that sight alone
stays in Mono holds for the default tuning and any whose offset is positive.

The same conditions on drawn frames are two properties that tests check on the real views and that nothing proves.

\begin{property}[An unexplored world has no coloured pixel]\label{ppt:no-colour}
Drawn with every tile at zero, each of the three views produces a frame in which every pixel has equal red, green and blue.
\end{property}

\begin{property}[Sight alone shows one colour]\label{ppt:one-colour}
Drawn with every tile at the sight cap, each of the three views produces a frame in which every coloured pixel carries the
signature hue of its region, apart from the mist tint.
\end{property}

**Checked by** `tests/views.test.ts` and `tests/chase.test.ts`, on the starter project. **Not shown:** the tests draw one
project and a few scenes; the invariants above, \invref{inv:gray} among them, are about the function, and these two properties are about every code path that
draws, which only the golden frames and further scenes could widen.
