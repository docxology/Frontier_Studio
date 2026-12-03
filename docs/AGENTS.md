# Working in the Frontier Studio documentation

This guide routes documentation changes to their owners. Follow the repository rules and start with the document index. [Repository guide](../AGENTS.md) · [Document index](README.md)

- Put each fact in its owner and link to it from other pages. Check the implementation when writing about current behavior. Regenerate the API reference and project schema from their sources. [Document owners](README.md#reference) · [CLI and generators](CLI.md)
- Use the creator handbook for studio workflows and the companion for the repository reader. Each published book has its own manuscript lane. [Creator handbook guide](handbook/AGENTS.md) · [Manuscript guide](manuscript/AGENTS.md)
- From the repository root, run `npm ci`, `node tools/doc-links.mjs` and `npm run check`. Use `node tools/frontier.mjs studio starter` to try the Starter project in the studio and `node tools/frontier.mjs validate starter` to check its project data. [Contributor setup](CONTRIBUTING.md) · [Testing guide](TESTING.md)
