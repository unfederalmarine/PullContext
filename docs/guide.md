# Reading a PullContext snapshot

Run commands from the PullContext Local folder. [Quick start](../README.md)

## Find your way around

Choose a view in the sidebar. Press **Cmd + K** on Mac or **Ctrl + K** on Windows or Linux to search. Add a fragment to the end of the report’s local file URL to open a view directly.

| View | What to look for |
| --- | --- |
| `#timeline` and `#canvas` | Explore the worktree. Select a commit or an imported pull request for details. |
| `#roadmap` | Trace commits and imported releases. Compare staging and production. A solid path links records with matching names, PRs and ordered timestamps. |
| `#board` and `#list` | Browse work by state or scan rows. |
| `#dependencies` | Follow dependency links imported with your activity. |
| `#reviews` and `#queue` | See which imported pull requests need review and which have passing checks. Queue readiness is calculated from the recorded approval and checks. GitHub queue order and branch protections are unavailable. |
| `#people` | Explore contributions by author display name. |
| `#analytics` | Choose a date range, then select a point, folder, file or contributor to inspect matching commits. |
| `#reports` | Check the daily brief, releases, shared files, reviews and agent runs. |
| `#agents` and `#workload` | Replay the order of recorded steps or compare run starts and waits by agent. |
| `#patterns` | Pick a file to see which other paths changed in the same commits. |

## Work with a snapshot

Use **Branch settings** to label production and staging. Selecting the other role’s branch swaps the two. Recorded targets always come from the import. Under **History for**, pick a branch and choose **Compare with** to see commits reachable only from the first branch in this snapshot. This counts changes across commits, so it can include several edits to the same line.

Open **Saved filters** in Board or List to name the current search and filters. Use the bookmark on a pull request to find it in either view. In Reviews, move work to Later, write notes, tag a review or prepare a handoff. You can copy out your own draft before closing the tab. Local never sends it. Bookmarks, filters, review notes, avatar choices and branch settings reset on reload. Some report drafts reset when you switch reports.

For agent records, choose **Inspect run** to see recorded step durations and usage. **Pull requests** in Agents shows the review sequence, other branches with the same recorded target and shared files in linked commits. No step replay executes a command. The paintbrush in the sidebar changes the theme, accent, background, line style, density and local portraits.

## Read the numbers

- Analytics counts distinct commits and paths. A path modified in three commits counts as one file and three file changes. The folder map uses the top-level directory. A slash represents the project root. Select a file under File hotspots for its commits.
- Commit times use UTC. Date filters count back from snapshot creation. The daily brief covers the previous 24 hours, with separate lists for open work across all dates.
- Workload groups starts by UTC hour. Queue wait is the time between queuing and starting a run. A missing queue timestamp is excluded from waits. Replay shows step order without guessing how long a step took.
- The report considers the checked-out tip and recent local branch tips, up to 64 tips and 240 commits in Git date order. Tips outside the loaded window are omitted. History is bounded by the locally available graph. Shallow checkouts may show less. Missing objects may prevent generation.
- Merge diffs and submodules are skipped. Merge commits still count. Renames appear as deletions and additions. Binary changes count toward file activity without a line count. Git output is capped at 32 MiB and each command at 30 seconds.
- The File patterns view skips commits with more than 250 files and caps its index at 5,000 paths. The view shows how many commits were omitted.

## Add optional team activity

Git tracks commits and branches. Details such as approvals, agent runs and release checks live in other tools. To include them, supply an export in the format below. You can prepare this file by hand or have your tools write it. Each report uses the activity you supply at generation time. The CLI never signs in, calls a service, runs checks or merges code.

Copy [the example](../examples/activity.json) to a private directory outside the checkout. Use the copy for your project. To connect a pull request to a commit on the canvas, add its full Git ID to `commits`. Get the current commit ID with `git rev-parse HEAD` in that project.

```sh
node cli.mjs "/path/to/test-project" --activity "/path/to/activity.json" --open
```

You can omit any array. Missing arrays default to empty. Use a UTF-8 JSON object up to 2 MiB. Use only the fields described here. Each object must match its section in the table. Supply times as Unix milliseconds or ISO timestamps with seconds and a time zone, such as `2026-12-28T09:00:00-04:00`. The report converts them to UTC. Each check or step has a `name` and a `status` of `passed`, `failed` or `pending`.

| Section | Fields and limits | How to read it |
| --- | --- | --- |
| `pulls` | Up to 500 unique positive pull request numbers. Include a title, branch, opening time, state (`open`, `draft`, `merged`, `closed`) and review (`waiting`, `approved`, `changes`). Each can have 240 unique full Git IDs and 64 checks. | Set `reviewedAt` to the first review time when available. Ready means open and approved, with at least one check, all recorded checks passing and all listed prerequisites merged. Only an open pull request with a queue time appears under Queued. Branch rules still apply in your repository. |
| `runs` | Up to 1,000 runs with an agent name, start time and up to 128 ordered steps. | Include `queuedAt` for wait times and `pr` for the related pull request. Workload counts starts by hour. |
| `releases` | Up to 100 releases with a name, stage (`staging` or `production`), up to 500 unique pull request numbers and 64 checks. | Include `time` when known. Open Release gates in Reports to inspect the checks and linked pull requests. |
| `dependencies` | Up to 2,000 pairs of repository-relative paths with forward slashes. The file in `from` imports the one in `to`. | Simulate a failure to trace other files that depend on the selected file. The map follows only the supplied links. |

### Optional metadata

- A pull request can include `author`, `targetBranch`, `updatedAt`, `queuedAt`, `reviewers`, `labels` and `dependsOn`. The three lists accept up to 64 unique entries each. Reviewers and labels are names. Dependencies are positive PR numbers excluding the PR itself. Only merged records can include `mergedAt` and `mergedBy`.
- A release can include its PR `number`, `sourceBranch`, `targetBranch`, `author` and `mergedBy`. The roadmap uses the supplied merger, without inferring who merged from who wrote the code.
- A run can include `tool`, `finishedAt`, `tokens` (up to 10 billion) and `costUsd` (up to 10 million). Its steps can include `durationMs` (up to 31 days). Use nonnegative values and whole numbers for counts and durations. Leave unknown values out. Zero represents a recorded zero.

The optional values `reviewedAt`, run `queuedAt`, `pr` and release `time` can be omitted or set to `null`. Use single-line labels up to 120 characters, titles up to 250, branches up to 255 and paths up to 512. Commit IDs and pull request numbers can refer to older activity outside the current snapshot. If the file fails validation, no report is written.

## Privacy

Use trusted local repositories. The reader runs Git directly with fixed arguments, disables hooks, external diffs, text conversion and lazy fetching, and blocks Git transports. It reads committed history and does not collect working changes. The standalone HTML uses no remote assets, analytics or external API. The browser report does not upload data.

Treat the generated HTML as sensitive. It embeds the repository's directory name, branch names, commit IDs and parents, author display names, subjects, dates, changed paths, line counts and imported activity. The Git reader excludes source bodies, patches, author email fields and remote URLs. Review titles, filenames and labels for private information before sharing. Keep tokens, logs and source code out of activity fields. Validation checks the format and cannot recognize every secret in free text. No sample data is substituted on a read failure.
