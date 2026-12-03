# Reproducing the evidence

The headless figure is one worked example. The native gate also checks layer boundaries, reference frames, reveal curves, recorded play, and manuscript inputs. It reports source and behavior checks separately. For the current test contract and commands, see the [testing guide](https://github.com/docxology/Frontier_Studio/blob/a2ef8860ebf3938d33c175f00d3ce456fb49014c/docs/TESTING.md).

```sh
npm run check
node tools/manuscripts/figures.mjs architecture --out out/frontier-companion
figure_dir=output/figures
cmp out/frontier-companion/architecture/fig_triple.png "$figure_dir/frontier-three-views.png"
```

Use the locked dependencies and the declared Node version for the byte comparison. The figure establishes a visible comparison of the CPU views for a common input. The live browser comparison is separate work tracked in [the WebGL2 parity issue](https://github.com/docxology/Frontier_Studio/issues/31). The physical desktop and phone checklist is tracked in [the browser walkthrough issue](https://github.com/docxology/Frontier_Studio/issues/96), and native gate timing in [the gate budget issue](https://github.com/docxology/Frontier_Studio/issues/144).
