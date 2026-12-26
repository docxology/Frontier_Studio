# Performance {#sec:performance}

This section establishes what a frame costs against a budget, how that was measured, and where the budget is missed. Every pixel of
the three views passes through `applyReveal`, so the cost of a frame is the cost of the CPU renderer.

## Budget and method {#sec:budget}

The budget is a design target, not a derived limit: a frame may cost 8 milliseconds at a shipped size,
about half of the 16.7 milliseconds of one step at 60 steps per second, which leaves the rest for
the step, the interface and the upload. A frame twice as wide and tall has four times the pixels, so its budget is 32
milliseconds. The benchmark fails when the median frame exceeds its budget by a factor of 1.5, which is
12 milliseconds at the shipped size and 48 at double. The scene is the starter project
at its spawn point with every tile fully explored; each case draws 20 frames to warm up, then times
100 and reports the median. The benchmark is not part of the gate, because timing depends on the machine.

\begin{definition}[Budget and verdict]\label{def:budget}
At a shipped frame size the \emph{budget} is \(b = 8\) milliseconds, and \(4b\) at twice the width and height. A case \emph{meets} its budget when
the median of its timed frames is at most the budget; the benchmark \emph{fails} a case when the median exceeds \(\phi b\) with \(\phi = 1.5\).
\end{definition}

The definition separates two statements that are easy to run together: a case can miss its budget and still not fail the benchmark, and the verdict
of the benchmark, which the gate does not run, says nothing about a scene the benchmark does not contain. **Held in** `tools/bench.mjs`. **Not shown:** the budget is a design
target, not a derived limit, and the factor is a tolerance for the machine, not a measured spread.

## Measured {#sec:measured}

Frame times on Apple M4 Pro, darwin 27.2.0 with Node v26.15.1, measured on 2026-12-26, are in [@tbl:frames]; the chase view
draws at the first-person size and has its budget. Each cell is the lowest and highest of the medians of 3
consecutive runs of the benchmark. `tools/manuscripts/measure.mjs` records them in a data file that the paper's tokens read,
and nothing is timed while the paper is built. The range shows run-to-run spread on one machine, with one Node version; it is
not a confidence interval, and the times are those of drawing a frame, with no step, interface or upload.

| View | Frame | Full exploration, ms | Gradient, ms | Budget, ms |
|--------------------|----------------------|----------------------|----------------------|--------------|
| top-down | 240 by 160 | 3.4 to 3.7 | 7.5 to 7.6 | 8 |
| first person | 320 by 200 | 4.9 to 5.1 | 9.7 to 9.7 | 8 |
| chase | 320 by 200 | 5.0 to 5.3 | 10.1 to 10.1 | 8 |
| top-down, double | twice each side | 16.2 to 16.9 | not measured | 32 |
| first person, double | twice each side | 18.7 to 19.2 | not measured | 32 |
| chase, double | twice each side | 19.1 to 20.0 | not measured | 32 |

: Median milliseconds per frame. The third column is the benchmark's fully explored scene; the fourth is the same scene with exploration rising from none at one edge of the map to full at the other. {#tbl:frames}

Every case meets its budget, in the sense of \defref{def:budget}, on the fully explored scene, at the shipped sizes and at twice that. That scene is the cheapest
field the views meet: with every tile at one value the mist is exactly zero, every tile is at a whole level of detail so
nothing blends, and no pixel samples the field; the marks and pulses are off. A field in which exploration varies engages
mist, blending and smoothing at once, and the gradient column shows the result: at the shipped sizes the first-person and
chase views are over the budget of 8 milliseconds while the top-down view stays within it, and all three
views are under the line of 12 at which the benchmark would fail. Real play in partly explored ground can
therefore exceed the budget in the first-person and chase views while the benchmark passes; the top-down view stays within
budget on this gradient scene. The benchmark has no such case, so the gradient measurement is this paper's and not part of
the gate, and it was not taken at double size ([@sec:evidence-gaps]). The consequence for the design is that the CPU
reference is within budget on the cheapest scene and over it on a ragged one in two views, and a faster renderer would have
to match it ([@sec:unfinished]).
