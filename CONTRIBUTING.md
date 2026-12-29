# Contributing to PullContext Local

Small fixes, documentation and accessibility improvements are welcome. Read the [code of conduct](CODE_OF_CONDUCT.md). Report security issues [privately](SECURITY.md).

1. Start from the current `staging` branch and make a focused branch. Use Node.js 24 and a recent Git with `--no-lazy-fetch`.
2. Run `node cli.mjs --demo --open`. For a bug, reduce it to a fictional example. Add a regression test if behavior changes.
3. Install build dependencies with `npm ci --ignore-scripts`. Run `npm run typecheck`, `npm run build` and `npm test`. The tests use isolated Git repositories. Include refreshed `viewer/` files when the bundle changes.
4. Run `npx playwright install chromium --only-shell` once and `npm run test:browser`. For a visual change, check a narrow phone and a desktop, keyboard navigation, long labels and empty states. Use only the bundled demo for screenshots. Confirm the report works with networking disabled.
5. Open a pull request against `staging`. Explain the user-visible change, verification and limitations. Document changes to commands and file formats. Never attach real reports, repository metadata or tokens.

Keep the CLI and generated reports offline and usable without a package install. Test a **new** report after a viewer change. Retain the Paper Sky illustrations and typography, and use the existing theme tokens and [free affectUI components](https://github.com/flohoeller/affectui/tree/d822aaa098fdfc8d7406e5a753c3cc5449de6154). See [AGENTS.md](AGENTS.md) for file ownership and design boundaries.

## Rights

Submit only material you have permission to contribute. By submitting a contribution you agree to license it under the [project license](LICENSE). You keep your copyright. Include the author, source and distribution terms for third-party material. Discuss any new assets or dependencies before submitting them. Commercial licensing of a contribution beyond those terms requires separate rights.
