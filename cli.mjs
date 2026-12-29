#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readRepository } from './src/history.mjs'
import { activity, readActivity } from './src/activity.mjs'
import { example } from './src/example.mjs'
import { render } from './src/report.mjs'

const usage = `PullContext Local · offline Git snapshot

  node cli.mjs --demo [--open] [--out my-app.html]
  node cli.mjs <local-repository> [--open] [--activity activity.json] [--out snapshot.html]

Start with --demo --open to explore fictional data without Git.
Use --activity for optional pull requests, runs, releases and dependency links.
By default the report goes in a new temporary directory. Use --out to choose
a new HTML file. Existing files are never overwritten.

Open the printed file URL in your browser, or use --open to launch it.
Keep reports private. They include author names, commit subjects, IDs,
branch names, paths, line counts and any imported activity.`

function localPath(value) {
  if (/^(?:[a-z][a-z0-9+.-]*:\/\/|[\\/]{2})/i.test(value)) {
    throw Error('Choose a local path on this computer.')
  }
  return resolve(value)
}

function options(args) {
  const [source, ...flags] = args
  if (!source || (source.startsWith('-') && source !== '--demo')) throw Error(usage)
  const demo = source === '--demo'
  let open = false, target, input
  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i]
    if (flag === '--open' && !open) {
      open = true
      continue
    }
    const value = flags[++i]
    if (!value || value.startsWith('--')) throw Error(usage)
    if (flag === '--out' && !target && /\.html$/i.test(value)) target = localPath(value)
    else if (flag === '--activity' && !input && !demo) input = localPath(value)
    else throw Error(usage)
  }
  return { repo: demo ? null : localPath(source), open, target, input }
}

function save(html, target) {
  try {
    const file = target ?? join(mkdtempSync(join(tmpdir(), 'pullcontext-')), 'index.html')
    // Avoid writing exports into Git's internal data, including through a linked directory.
    if (realpathSync(dirname(file)).split(sep).some(part => part.toLowerCase() === '.git')) {
      throw Error()
    }
    writeFileSync(file, html, { flag: 'wx', mode: 0o600 })
    return pathToFileURL(file).href
  } catch (error) {
    if (error.code === 'EEXIST') throw Error('Output already exists. Choose a new .html filename.')
    throw Error('Could not save the report. Choose an existing writable directory outside .git.')
  }
}

function openReport(url) {
  // Pass exactly the generated file URL as an argument. Never invoke a shell.
  const [command, ...args] = process.platform === 'win32'
    ? [join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), 'url.dll,FileProtocolHandler']
    : [process.platform === 'darwin' ? 'open' : 'xdg-open']
  const result = spawnSync(command, [...args, url], {
    stdio: 'ignore', timeout: 10000, windowsHide: true,
  })
  if (result.status !== 0) {
    console.error('Report saved. Open the printed file URL in your browser.')
  }
}

function run(args) {
  if (!args.length || args[0] === '--help' || args[0] === '-h') return console.log(usage)
  const { repo, open, target, input } = options(args)
  const data = repo ? {
    ...readRepository(repo),
    activity: input ? readActivity(input) : activity(),
  } : example()
  const url = save(render(data), target)
  console.log(url)
  if (open) openReport(url)
}

try { run(process.argv.slice(2)) } catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
