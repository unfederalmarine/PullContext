# Security and privacy

## Report a problem privately

Email [marketing@incubella.co](mailto:marketing@incubella.co?subject=PullContext%20Local%20security) with the subject **PullContext Local security**. Include the revision, system and tool versions, impact and a minimal example using invented data. Please keep security reports out of public issues. Do not attach a real repository, HTML report, credential, source file or personal information. Ask for a secure transfer method if needed.

During preview, fixes target the latest revision on `staging`. There are no maintained historical versions. Replace an affected copy with a reviewed revision and regenerate reports. Old HTML files contain their own copy of the viewer.

## What runs

Use trusted local checkouts, current Node.js, Git and a browser you trust. Local runs with your permissions. It is not a sandbox for unknown repositories. Keep tools on a trusted PATH. The sample uses fictional data and needs no Git installation.

The viewer ships prebuilt. React, icons, styles, illustrations and fonts are embedded in each HTML report. Running Local does not install packages. For development, `npm ci --ignore-scripts` can contact the package registry to install locked build dependencies. Review dependency changes and rebuild the viewer from trusted source before distributing it.

For real checkouts, the reader invokes Git directly with fixed options. It disables lazy fetches, transports, hooks, external diffs and text conversion. It reads committed history, without changing the working tree or contacting a remote. Git may process local file contents internally to compute counts. The reader does not export source files, patches, email fields, remote URLs or uncommitted edits.

The report includes the project directory name, branches, commit and parent IDs, author display names, timestamps, subjects, changed paths, line counts and supplied activity. A title or path can still contain a secret. Import only the [documented fields](docs/guide.md) and avoid pasting sensitive text. Format validation cannot identify every secret.

## Offline boundary

This edition has no database client, hosted sign-in, token store, remote GitHub connection, MCP service or telemetry. Git reads existing local objects with network transports disabled. The viewer rejects network connections, external frames and workers. Settings and labels stay in memory. Run the isolation tests against source and the bundled viewer, then the browser suite with networking disabled. See [AGENTS.md](AGENTS.md) for the rules that apply to any proposed GitHub adapter.

## Handle snapshots like your repository

- Each run writes one self-contained HTML file. The default is a new temporary folder. New files request owner-only permissions on systems that support them. Choose a private directory outside shared or backed-up locations.
- Reports are readable files, without encryption or expiration. They run embedded JavaScript. Open only reports you generated or trust. The viewer uses embedded assets and a restrictive content security policy. Browser extensions and other software on your device are outside its control.
- The CLI and viewer have no remote sync, analytics or automatic updates. The optional `--open` flag launches the system browser. Delete reports, activity files and any copies when finished. Avoid committing them.
