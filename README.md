[![PullContext Local — See your Git history offline](brand/banner.jpg)](https://pullcontext.com)

# PullContext Local

Find the commit that changed a file, see which paths often change together, and follow a branch back to where it started. PullContext reads a local Git checkout and builds **one interactive HTML file** you can open offline.

[Website](https://pullcontext.com) · [How to read a report](docs/guide.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [License](LICENSE)

## Try it in a minute

Download and extract this repository using **Code → Download ZIP**, or clone it with Git.

```sh
git clone https://github.com/unfederalmarine/PullContext.git
cd PullContext
```

Open a terminal in the folder containing `cli.mjs`. Use [Node.js](https://nodejs.org/) (24 recommended) and a current browser. Run the sample with fictional data.

```sh
node cli.mjs --demo --open
```

The app needs no sign-in, server or package install. If your browser doesn’t open, copy the printed `file://` address into it. Select a branch, choose a commit, then open a file to trace its history.

![My-App sample report with local branches, commits and file activity](brand/dashboard.png)

## Explore your own project

Point Local at a trusted Git working tree on this computer. You’ll need a recent Git that supports `--no-lazy-fetch`.

```sh
node cli.mjs "/path/to/your/project" --open
```

Each run takes a snapshot of up to 240 commits across 64 local branch tips. Run it again to refresh. Uncommitted changes stay out of the report.

| What you want to see | What to use |
| --- | --- |
| Branches, commits, changed files and line counts | Timeline |
| How commits and files connect | Canvas |
| Files that often change together | Patterns |
| Agent steps, reviews, dependencies and releases | Add an [activity file](examples/activity.json) from your own tools |

Git alone doesn’t contain review or agent activity. The [import guide](docs/guide.md) explains how to supply those details and what the charts count. Local doesn’t connect to GitHub or provide hosted sync or MCP.

Run `node cli.mjs --help` for options. Omit `--open` to print the file address only. Add `--out "/path/to/new.html"` to choose a destination. Existing files are never overwritten.

**Keep snapshots private.** The HTML includes names, commit subjects, branches, file paths and any activity you import. It excludes file contents and diffs. Save it outside repositories and synced folders, and delete it when you’re done. See [what stays on your device](SECURITY.md).

## License

PullContext Local is free for noncommercial use under [PolyForm Noncommercial 1.0.0](LICENSE). You can inspect, change and redistribute the software for permitted purposes. Include the required [notice](NOTICE) and the license or its URL. The license also permits use by the organizations specified in its Noncommercial Organizations section.

For commercial use outside those permissions, [contact us](mailto:marketing@incubella.co) for a separate license. Inter is included under the [SIL Open Font License](brand/Inter-LICENSE.txt).
