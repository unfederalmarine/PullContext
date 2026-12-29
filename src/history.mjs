import { execFileSync } from 'node:child_process'
import { devNull } from 'node:os'
import { basename, resolve } from 'node:path'

export const MAX_COMMITS = 240
export const MAX_TIPS = 64

// Ignore inherited Git repository, global configuration, tracing and network
// settings. Use object IDs as revisions. Never interpolate paths into a shell.
function reader(cwd) {
  const env = {
    PATH: process.env.PATH,
    ...(process.platform === 'win32' && { SystemRoot: process.env.SystemRoot }),
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: devNull, GIT_ATTR_NOSYSTEM: '1',
    GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1',
    GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C',
  }
  return (...args) => {
    try {
      // Resolve the executable in the caller's environment before Git changes
      // into the checkout. The repository path is one absolute argument.
      return execFileSync('git', [
        '-C', cwd,
        '--no-pager', '--no-replace-objects', '--no-lazy-fetch',
        '-c', 'core.hooksPath=' + devNull, '-c', 'core.fsmonitor=false',
        '-c', 'log.showSignature=false', '-c', 'protocol.allow=never',
        ...args,
      ], { env, encoding: 'utf8', timeout: 30000, maxBuffer: 32 * 1024 * 1024, stdio: 'pipe' })
    } catch (error) {
      if (error.code === 'ENOENT') throw Error('Check the repository path and that Git is installed.')
      if (error.code === 'ENOBUFS') throw Error('Git output exceeded 32 MiB. Try a smaller local checkout.')
      if (error.code === 'ETIMEDOUT') throw Error('Git took over 30 seconds. Try a smaller local checkout.')
      if (error.stderr?.includes('unknown option: --no-lazy-fetch')) throw Error('Use a Git version that supports --no-lazy-fetch.')
      if (/not a git repository|cannot change to|must be run in a work tree/.test(error.stderr)) {
        throw Error('Choose a local Git working tree. Use --demo to explore an example.')
      }
      throw Error('Unable to read local Git history. Check repository access and that all objects are available offline.')
    }
  }
}

const isOid = value => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value)

// With -z and --no-renames every file record is count TAB count TAB path NUL.
// A commit starts with a bare object ID. Paths can contain tabs or newlines.
function parseLog(output) {
  if (!output.endsWith('\0')) throw Error('Incomplete Git history. Check the local checkout.')
  const fields = output.split('\0')
  const commits = []
  let i = 0
  while (i < fields.length - 1) {
    const id = fields[i++]
    if (!isOid(id) || i + 4 >= fields.length) throw Error('Unexpected Git log format.')
    const parents = fields[i++].split(' ').filter(Boolean)
    if (!parents.every(isOid)) throw Error('Unexpected Git parent reference.')
    const time = Number(fields[i++]) * 1000
    if (!Number.isFinite(new Date(time).getTime())) throw Error('Invalid Git commit date.')
    const author = fields[i++] || 'Unknown author'
    const subject = fields[i++] || '(No subject)'
    const files = []
    while (fields[i] && !isOid(fields[i])) {
      const match = /^\n?(\d+|-)\t(\d+|-)\t([\s\S]+)$/.exec(fields[i++])
      if (!match) throw Error('Unexpected Git file record.')
      files.push({ path: match[3], added: +match[1] || 0, removed: +match[2] || 0, binary: match[1] === '-' })
    }
    commits.push({ id, parents, time, author, subject, files })
  }
  return commits
}

export function readRepository(directory) {
  const git = reader(resolve(directory))
  const name = basename(git('rev-parse', '--show-toplevel').replace(/\n$/, '')) || 'Repository'
  const refs = git('for-each-ref', '--sort=-committerdate', '--format=%(HEAD)%00%(objectname)%00%(refname:strip=2)', 'refs/heads/')
  const branches = refs.split('\n').filter(Boolean).map(row => {
    const [mark, id, name] = row.split('\0')
    if (!isOid(id)) throw Error('Unexpected Git branch reference.')
    return { name, id, current: mark === '*' }
  })
  if (!branches.some(b => b.current)) {
    const head = git('rev-parse', '--revs-only', 'HEAD').trim()
    if (isOid(head)) branches.unshift({ name: 'HEAD (detached)', id: head, current: true })
  }
  if (!branches.length) throw Error('No commits found. Choose a repository with commits or use --demo.')
  branches.sort((a, b) => Number(b.current) - Number(a.current))
  const tips = branches.slice(0, MAX_TIPS)
  const commits = parseLog(git(
    'log', '-z', '--root', '--numstat', '--no-renames', '--no-color', '--no-notes', '--no-decorate',
    '--encoding=UTF-8', '--no-mailmap',
    '--no-show-signature', '--no-textconv', '--no-ext-diff', '--diff-merges=off', '--ignore-submodules=all',
    '--date-order', '--max-count=' + MAX_COMMITS, '--format=%H%x00%P%x00%ct%x00%an%x00%s',
    ...tips.map(b => b.id), '--',
  ))
  // Some tips may be older than the window. Don't show those as empty branches.
  const included = tips.filter(b => commits.some(c => c.id === b.id))
  return { name, demo: false, created: Date.now(), branches: included, excluded: branches.length - included.length, commits }
}
