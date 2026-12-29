# Working on PullContext Local

Local converts committed Git history into a single offline HTML report. Treat repository metadata and activity imports as private, untrusted text. Use the fictional demo or disposable test repositories for development.

## Start here

- Read [README.md](README.md), [SECURITY.md](SECURITY.md) and the relevant tests first. Use current Node.js (24 recommended) and Git with `--no-lazy-fetch`. No dependency installation or server is needed.
- Run `node cli.mjs --demo --open` for the sample. In headless environments omit `--open` and use the printed file URL. Never use another checkout or account as a fixture without permission.
- Run `node --test test/*.test.mjs` before and after changes. Use a new temporary directory for generated reports. Delete only your own artifacts.

## Where to work

| Files | Responsibility |
| --- | --- |
| `cli.mjs` | Options, output and optional browser launch |
| `src/history.mjs` | Bounded, read-only Git commands and parsing |
| `src/activity.mjs` | Import validation and limits |
| `src/example.mjs`, `examples/activity.json` | Fictional data |
| `src/report.mjs` | Offline bundle, embedded assets, notices and security policy |
| `src/dashboard.*`, `src/code-views.*`, `src/activity-views.*` | Browser UI, keyboard behavior and responsive styles |

## Invariants

- Keep the runtime dependency-free. No remote fonts, telemetry, network calls, service accounts or dynamic evaluation. Never fetch missing Git objects or enable hooks, credential prompts, shell interpolation or external diffs.
- Collect only the documented metadata. Never read file bodies, record user input in errors, or write inside Git internals. Create new files without replacing existing ones.
- Validate imports before rendering. Escape data at the correct output boundary. Never interpolate repository data into CSS, URLs or executable code. Preserve the report’s nonce policy, local assets and license notices.
- Keep changes narrow. Add a regression test for changed behavior. Use fictional reproductions and redact paths, credentials, and user data from logs, PRs and screenshots.
- For UI changes, test all affected views at 390px and desktop widths. Try a long label, an empty state, Tab, Enter, and Escape. Verify the report still works offline without external requests.
- Document changed commands and data limits. Report what you tested and what you could not check. Leave unrelated work intact.

## Shipping

Target `staging`. Verify the exact staging revision before promoting it. Get explicit maintainer approval before merging to `main`, publishing, changing visibility or uploading artifacts. Never include user snapshots in a release. Keep the [license](LICENSE), [notice](NOTICE) and [font license](brand/Inter-LICENSE.txt) intact.
