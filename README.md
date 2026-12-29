[![PullContext Local — See your Git history offline](brand/banner.jpg)](https://pullcontext.com)

# PullContext Local

Find the commit that changed a file, see which paths often change together, and follow a branch back to where it started. PullContext reads a local Git checkout and builds **one interactive HTML file** you can open offline.

[Download Local](https://github.com/unfederalmarine/PullContext/releases/latest) · [Website](https://pullcontext.com) · [How to read a report](docs/guide.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [License](LICENSE)

## Try it in a minute

Local is source-available and free for [noncommercial use](#license). Download **PullContext-Local.zip** from the [latest release](https://github.com/unfederalmarine/PullContext/releases/latest) and extract it. You can verify the ZIP against **SHA256SUMS** on that page.

You can also clone the repository.

```sh
git clone https://github.com/unfederalmarine/PullContext.git
cd PullContext
```

Open a terminal in the folder containing `cli.mjs`. Use [Node.js](https://nodejs.org/) 22.18 or newer (24 recommended) and a current browser. Run the sample with fictional data.

```sh
node cli.mjs --demo --open
```

The prebuilt viewer needs no sign-in, server or package install. If your browser doesn’t open, copy the printed `file://` address into it. Choose **Demo workspace** for the setup guide. Press **Cmd + K** or **Ctrl + K** to search the current view. Explore the worktree, inspect a pull request, then open Analytics to see which files changed most.

![My-App sample in the PullContext workspace with pull requests and a timeline of commits](brand/dashboard.png)

## Explore your own project

Point Local at a trusted Git working tree on this computer. You’ll need a recent Git that supports `--no-lazy-fetch`.

```sh
node cli.mjs "/path/to/your/project" --open
```

Each run takes a snapshot of up to 240 commits across 64 local branch tips. Run it again to refresh. Uncommitted changes stay out of the report.

| What you want to see | What to use |
| --- | --- |
| Branches, commits and changed files | Timeline and Canvas |
| File hotspots, contributors and files that change together | Analytics, People and Patterns |
| Pull requests and checks | Board, List, Reviews and Merge queue |
| Release history and linked files | Roadmap and Dependencies |
| Agent steps, queue times and daily summaries | Agents, Workload and Reports |

Pull requests, checks, agent runs, releases and dependencies come from an optional [activity file](examples/activity.json). The [import guide](docs/guide.md) explains how to supply those details and what the charts count. Everything runs in the browser from one snapshot. Live GitHub sync, cloud hosting, PullContext MCP and team management are exclusive to paid plans.

## Take a look around

1. In **Worktree**, switch to **Canvas**. Follow each pull request to its target branch, then open a commit to see the files it changed. Use **Branch settings** to compare two branches from the same checkout.
2. In **Board**, filter by author or label. Save that view and open it again in **List**. Bookmark a pull request, add a private note and prepare a handoff in **Reviews**.
3. In **Roadmap**, follow a release from staging to production. Choose **Compare** to see what changed. **Dependencies** lets you simulate a file failure without touching your project.
4. Open **Analytics** for seven ways to explore activity. The 13 **Reports** include a daily brief, release gates and capacity estimates. **Workload** lets you inspect runs behind a busy hour.

The sample uses fictional data. Bookmarks, notes, saved filters and appearance settings stay in the current tab and reset on reload. Drafts are local. PullContext Local cannot submit reviews, merge pull requests or manage a workspace for other people.

Run `node cli.mjs --help` for options. Omit `--open` to print the file address only. Add `--out "/path/to/new.html"` to choose a destination. Existing files are never overwritten.

**Keep snapshots private.** The HTML includes names, commit subjects, branches, file paths and any activity you import. It excludes file contents and diffs. Save it outside repositories and synced folders, and delete it when you’re done. See [what stays on your device](SECURITY.md).

## Change the viewer

The repository includes the compiled React viewer. For development, use Node.js 24 and run these commands in the Local folder.

```sh
npm ci --ignore-scripts
npm run typecheck
npm run build
npm test
npx playwright install chromium --only-shell
npm run test:browser
node cli.mjs --demo --open
```

Each HTML file includes its own copy of the viewer. Generate a fresh report after rebuilding. See [Contributing](CONTRIBUTING.md) for checks before a pull request.

## License

PullContext Local is free for noncommercial use under [PolyForm Noncommercial 1.0.0](LICENSE). You can inspect, change and redistribute the software for permitted purposes. Include the required [notice](NOTICE) and the license or its URL. The license also permits use by the organizations specified in its Noncommercial Organizations section.

For commercial use outside those permissions, [contact us](mailto:marketing@incubella.co) for a separate license. Inter uses the [SIL Open Font License](brand/Inter-LICENSE.txt). The bundled React, affectUI and Lucide components retain their [own licenses](licenses/).
