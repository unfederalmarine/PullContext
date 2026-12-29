# Contributing to PullContext Local

Small fixes, documentation and accessibility improvements are welcome. Read the [code of conduct](CODE_OF_CONDUCT.md). Report security issues [privately](SECURITY.md).

1. Start from the current `staging` branch and make a focused branch. Use Node.js 24 and a recent Git with `--no-lazy-fetch`.
2. Run `node cli.mjs --demo --open`. For a bug, reduce it to a fictional example. Add a regression test if behavior changes.
3. Run `node --test test/*.test.mjs`. The tests build isolated Git repositories. There is no package installation step.
4. For a visual change, check a narrow phone and a desktop, keyboard navigation, long labels and empty states. Use only the bundled demo for screenshots. Confirm the report works with networking disabled.
5. Open a pull request against `staging`. Explain the user-visible change, verification and limitations. Document changes to commands and file formats. Never attach real reports, repository metadata or tokens.

Keep the runtime dependency-free and offline. See [AGENTS.md](AGENTS.md) for file ownership and design boundaries.

## Rights

Submit only material you have permission to contribute. By submitting a contribution you agree to license it under the [project license](LICENSE). You keep your copyright. Include the author, source and distribution terms for third-party material. Discuss any new assets or dependencies before submitting them. Commercial licensing of a contribution beyond those terms requires separate rights.
