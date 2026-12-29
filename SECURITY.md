# Security and privacy

## Report a problem privately

Use [GitHub private vulnerability reporting](https://github.com/unfederalmarine/PullContext/security/advisories/new) or email [marketing@incubella.co](mailto:marketing@incubella.co?subject=PullContext%20Local%20security) with the subject **PullContext Local security**. Include the revision, system and tool versions, impact and a minimal example using invented data. Please keep security reports out of public issues. Do not attach a real repository, HTML report, credential, source file or personal information. The full contents of a generated report can be read by anyone who receives the file.

Security fixes go through `staging` before release on `main`. Only the [latest release](https://github.com/unfederalmarine/PullContext/releases/latest) is maintained. Replace an affected copy and regenerate reports. Each existing HTML file keeps its original viewer.

## Verify a download

Download `PullContext-Local.zip` and `SHA256SUMS` from the same release. From their folder, run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux. On Windows, compare the output of `Get-FileHash .\PullContext-Local.zip -Algorithm SHA256` with the checksum. If the hashes differ, discard the download.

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
