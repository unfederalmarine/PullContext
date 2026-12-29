# Working on PullContext Local

Local converts committed Git history into a single offline HTML report. Treat repository metadata and activity imports as private, untrusted text. Use the fictional demo or disposable test repositories for development.

## Privacy boundary for every agent

This repository ships the offline edition. It must work with no account, server, database, secrets or external runtime connections. Treat any change crossing that boundary as a release blocker.

- Never port a hosted service, registration, authorization flow, session, cookie, database client, MCP server, cloud SDK, analytics beacon, remote endpoint, URL shortener, webhook, remote asset or background update into this repository. Do not embed tokens, credentials, private code, customer data, production configuration, account identifiers, internal paths or private dependency URLs in source, examples, output, history, logs or screenshots.
- The only possible connector is an explicitly requested, separately reviewed read-only GitHub connector. None is enabled today. Keep it outside the viewer, opt in for a single selected repository and fetch metadata only. Use GitHub’s API directly. No write grants, prompts for secrets in the viewer, token storage, redirects to other hosts, proxies, callbacks or fallback services. Do not widen the offline viewer policy or enable Git transports to add it.
- Use local Git history or a user-supplied activity JSON file. Reports include private metadata. Never upload a report, source file, diff or trace. Keep network denial in effect during tests. Use fictional fixtures only.
- Do not vendor proprietary or unreviewed third-party code. Review licenses, provenance, lockfile changes and the compiled viewer before accepting any new package. Only vetted redistributable UI dependencies may be bundled. Dependency installation and GitHub CI are build tasks, never part of viewing a report.
- Verify every change with the isolation tests and browser suite below. If a check detects sensitive material, stop export, remove it from release inputs and report the affected file privately without printing its contents. Never silence the guard to pass CI.

## Start here

- Read [README.md](README.md), [SECURITY.md](SECURITY.md) and the relevant tests first. Use Node.js 24 and Git with `--no-lazy-fetch`. The checked-in viewer runs without a package install or server.
- Run `node cli.mjs --demo --open` for the sample. In headless environments omit `--open` and use the printed file URL. Never use another checkout or account as a fixture without permission.
- For changes, run `npm ci --ignore-scripts`, then `npm run typecheck`, `npm run build` and `npm test`. Rebuild before testing the UI. Generate a fresh report in a temporary directory. Delete only your own artifacts.
- For browser checks, install the test browser once with `npx playwright install chromium --only-shell`. Run `npm run test:browser`. It checks Git-only, imported and fictional data with networking disabled.

## Where to work

| Files | Responsibility |
| --- | --- |
| `cli.mjs` | Options, output and optional browser launch |
| `src/history.mjs` | Bounded, read-only Git commands and parsing |
| `src/activity.mjs` | Import validation and limits |
| `src/example.mjs`, `examples/activity.json` | Fictional data |
| `src/report.mjs` | Offline bundle, embedded assets, notices and security policy |
| `workspace/`, `Portrait.tsx` | Navigation, search, keyboard controls, theme and contributor images |
| `worktree/`, `views/`, `insights/` | Git history, project views, analytics, agent activity and reports |
| `components/ui/`, `licenses/` | Free affectUI components and third-party license texts |
| `build.mjs`, `viewer/` | Offline bundle and generated files. Rebuild and include the outputs with source changes. |

## Invariants

- Keep the CLI on Node built-ins. Bundle React and UI dependencies into the offline viewer. No remote fonts, telemetry, network calls, service accounts or dynamic evaluation. Never fetch missing Git objects or enable hooks, credential prompts, shell interpolation or external diffs.
- Reuse the Paper Sky artwork, Inter type, sidebar and light/dark tokens. Use only the [free MIT affectUI source](https://github.com/flohoeller/affectui/tree/d822aaa098fdfc8d7406e5a753c3cc5449de6154) for affectUI components. Keep commercial assets and hosted code out of Local.
- Collect only the documented metadata. Never read file bodies, record user input in errors, or write inside Git internals. Create new files without replacing existing ones.
- Validate imports before rendering. Escape data at the correct output boundary. Never interpolate repository data into CSS, URLs or executable code. Preserve the report’s nonce policy, local assets and license notices.
- Keep changes narrow. Add a regression test for changed behavior. Use fictional reproductions and redact paths, credentials, and user data from logs, PRs and screenshots.
- For UI changes, test all affected views at 390px and desktop widths. Try a long label, an empty state, Cmd/Ctrl + K, Tab, Enter and Escape. Verify the report still works offline without external requests.
- Document changed commands and data limits. Report what you tested and what you could not check. Leave unrelated work intact.

## Shipping

Target `staging`. Verify the exact staging revision before promoting it. Get explicit maintainer approval before merging to `main`, publishing, changing visibility or uploading artifacts. Never include user snapshots in a release. Preserve the [PolyForm Noncommercial license](LICENSE), [notice](NOTICE), [font license](brand/Inter-LICENSE.txt) and [vendor licenses](licenses/).
