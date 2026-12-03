# From a project folder to a player

A game folder carries the content. The editor opens the folder and lets the author work with maps, regions, creatures, dialogue, and other project data alongside the Playtest workshop. The same project can be validated or exported from the command line. Start with the bundled `starter` game before making a new project.

```sh
npm ci
node tools/frontier.mjs validate starter
node tools/frontier.mjs studio starter
```

The editor and exported player are separate surfaces. Use the [creator's tutorial](https://github.com/docxology/Frontier_Studio/blob/a2ef8860ebf3938d33c175f00d3ce456fb49014c/docs/handbook/tutorial.md) for authoring and the [player handbook](https://github.com/docxology/Frontier_Studio/blob/a2ef8860ebf3938d33c175f00d3ce456fb49014c/docs/manuscript/Frontier_Studio_Handbook/README.md) for controls, comfort options and saves.
