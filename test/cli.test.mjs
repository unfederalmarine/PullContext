import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { devNull, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readRepository } from '../src/history.mjs'
import { render } from '../src/report.mjs'
import { example } from '../src/example.mjs'

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url))
function temp(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'pullcontext test-'))
  t.after(() => rmSync(cwd, {recursive: true, force: true}))
  return cwd
}
function repo(t) {
  const cwd = temp(t)
  const env = { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:devNull }
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test Author', '-c', 'user.email=local@example.invalid',
    '-c', 'core.hooksPath=' + devNull, ...args], {cwd, env, encoding:'utf8'})
  git('init','-qb','main')
  const put = (name, text) => writeFileSync(join(cwd, name), text)
  return { cwd, git, put }
}
function extract(html) {
  return JSON.parse(html.match(/<script type="application\/json" id="history">(.+?)<\/script>/s)[1])
}

test('includes local branches and exact file counts without working tree contents or email', t => {
  const { cwd, git, put } = repo(t)
  git('config', 'log.showRoot', 'false')
  put('notes.txt', 'private file body\nline two\n')
  git('add','.')
  git('commit','-qm','Add evidence')
  git('checkout','-qb','feat/citations')
  put('notes.txt', 'line two\n')
  put('a\tnew\nname.txt', 'a line\n')
  put('binary', Buffer.from([0,1,0,2]))
  git('add','.')
  git('commit','-qm','Check citations')
  git('commit','--allow-empty','-qm','Empty')
  put('notes.txt', 'secret local edit')
  put('untracked', 'secret note')
  const before = git('status','--porcelain')
  const report = readRepository(cwd)
  assert.equal(git('status','--porcelain'), before)
  assert.equal(readFileSync(join(cwd,'notes.txt'),'utf8'), 'secret local edit')
  assert.equal(report.commits.length, 3)
  assert.deepEqual(report.branches.map(b => b.name), ['feat/citations','main'])
  assert.equal(report.branches[0].current, true)
  assert.deepEqual(report.commits[0].files, [])
  assert.deepEqual(report.commits[1].files, [
    { path: 'a\tnew\nname.txt', added: 1, removed: 0, binary: false },
    { path: 'binary', added: 0, removed: 0, binary: true },
    { path: 'notes.txt', added: 0, removed: 1, binary: false },
  ])
  assert.equal(report.commits[2].files[0].added, 2)
  assert.doesNotMatch(JSON.stringify(report), /secret|private file body|untracked|example\.invalid/)
})

test('does not use hooks, text conversion, external diffs or filesystem monitor', t => {
  const { cwd, git, put } = repo(t)
  put('.gitattributes','*.txt diff=different\n')
  put('notes.txt', 'case no. 1\n')
  git('add','.')
  git('commit','-qm','Initial')
  put('notes.txt', 'case no. 2\n')
  git('commit','-qam','Change notes')
  mkdirSync(join(cwd,'hooks'))
  const hook = join(cwd,'hooks','post-index-change')
  writeFileSync(hook, '#!/bin/sh\ntouch ran\n', {mode:0o700})
  git('config','core.hooksPath','hooks')
  git('config','core.fsmonitor',hook)
  git('config','diff.different.textconv','touch ran')
  git('config','diff.external','touch ran')
  const before = readdirSync(cwd)
  assert.equal(readRepository(cwd).commits.length, 2)
  assert.equal(existsSync(join(cwd,'ran')), false)
  assert.deepEqual(readdirSync(cwd), before)
})

test('handles merge commits, nested directories and detached HEAD', t => {
  const { cwd, git, put } = repo(t)
  put('base','x')
  git('add','.')
  git('commit','-qm','Base')
  git('checkout','-qb','fix')
  put('base','z')
  git('commit','-qam','Fix')
  git('checkout','-q','main')
  git('merge','-q','--no-ff','-m','Merge fix','fix')
  git('checkout','-q','--detach')
  mkdirSync(join(cwd,'nested'))
  const report = readRepository(join(cwd,'nested'))
  assert.equal(report.branches[0].name, 'HEAD (detached)')
  assert.equal(report.commits[0].parents.length, 2)
  assert.deepEqual(report.commits[0].files, [])
  assert.equal(report.commits.length, 3)
})

test('rejects empty or missing repositories without silently showing sample data', t => {
  const { cwd } = repo(t)
  assert.throws(() => readRepository(cwd), /No commits found/)
  assert.throws(() => readRepository(temp(t)), /Git working tree/)
})

test('escapes script boundaries and constrains the single HTML document', t => {
  const { cwd, git, put } = repo(t)
  const subject = '</script><script>alert("example")</script>'
  put('sample', 'abc')
  git('add','.')
  git('commit','-qm',subject)
  const html = render(readRepository(cwd))
  assert.equal(extract(html).commits[0].subject, subject)
  assert.equal(html.includes(subject), false)
  assert.match(html, /default-src 'none'/)
  const nonce = html.match(/script-src 'nonce-([^']+)'/)[1]
  assert.ok(html.includes(`style-src 'nonce-${nonce}'`))
  assert.ok(html.includes(`<script nonce="${nonce}">`))
  assert.ok(html.includes(`<style nonce="${nonce}">`))
  assert.equal(render(example()).includes(nonce), false)
  assert.doesNotMatch(html, /unsafe-inline|unsafe-eval/)
  assert.match(html, /name="referrer" content="no-referrer"/)
  assert.match(html, /img-src data:; font-src data:/)
  assert.equal(html.match(/<\/script>/g).length,2)
})

test('CLI creates a private report, accepts real local paths with spaces, never overwrites', t => {
  const { cwd, git, put } = repo(t)
  put('base','x')
  git('add','.')
  git('commit','-qm','Base')
  const out = join(temp(t), 'report file.html')
  const url = execFileSync(process.execPath,[cli,cwd,'--out',out],{encoding:'utf8'})
  assert.equal(fileURLToPath(url.trim()),out)
  const html = readFileSync(out,'utf8')
  assert.equal(extract(html).demo, false)
  if (process.platform !== 'win32') assert.equal(statSync(out).mode & 0o777, 0o600)
  const again = spawnSync(process.execPath,[cli,'--demo','--out',out])
  assert.equal(again.status,1)
  assert.equal(readFileSync(out,'utf8'),html)
})

test('sample works independently without Git or a checkout', t => {
  const cwd = temp(t)
  const out = join(cwd, 'example.html')
  execFileSync(process.execPath,[cli,'--demo','--out',out],{cwd,env:{PATH:''}})
  const report = extract(readFileSync(out,'utf8'))
  assert.equal(report.demo, true)
  assert.equal(report.name, 'My-App')
  assert.ok(report.commits.length > 40)
  assert.deepEqual(report, example(report.created))
})

test('help explains how to get started without touching the checkout', t => {
  const cwd = temp(t)
  const help = execFileSync(process.execPath, [cli], { cwd, encoding: 'utf8' })
  assert.match(help, /--demo --open/)
  assert.match(help, /Keep reports private/)
  assert.deepEqual(readdirSync(cwd), [])
})

test('only --open hands off the new file URL, even with spaces and URL punctuation', {
  skip: process.platform === 'win32',
}, t => {
  const cwd = temp(t)
  const stub = join(cwd, process.platform === 'darwin' ? 'open' : 'xdg-open')
  const called = join(cwd, 'opened')
  writeFileSync(stub, '#!/bin/sh\nprintf "%s\\n" "$@" > "$OUTPUT"\n', { mode: 0o700 })
  const settings = { cwd, env: { PATH: cwd, OUTPUT: called }, encoding: 'utf8' }
  execFileSync(process.execPath, [cli, '--demo', '--out', 'first.html'], settings)
  assert.equal(existsSync(called), false)
  const file = join(cwd, 'a #1 & notes.html')
  const result = execFileSync(process.execPath, [cli, '--demo', '--open', '--out', file], settings)
  assert.equal(readFileSync(called, 'utf8'), result)
  assert.equal(fileURLToPath(result.trim()), file)
  const duplicate = spawnSync(process.execPath, [cli, '--demo', '--out', 'first.html', '--open'], settings)
  assert.equal(duplicate.status, 1)
  assert.equal(readFileSync(called, 'utf8'), result)
})

test('missing desktop opener leaves a usable private report and a manual fallback', {
  skip: process.platform === 'win32',
}, t => {
  const cwd = temp(t)
  const out = join(cwd, 'demo.html')
  const result = spawnSync(process.execPath, [cli, '--demo', '--out', out, '--open'], {
    cwd, env: { PATH: cwd }, encoding: 'utf8',
  })
  assert.equal(result.status, 0)
  assert.equal(fileURLToPath(result.stdout.trim()), out)
  assert.match(result.stderr, /Open the printed file URL/)
  assert.equal(extract(readFileSync(out, 'utf8')).demo, true)
})

test('rejects malformed flags, nonlocal paths and private output locations before writing', t => {
  const cwd = temp(t)
  mkdirSync(join(cwd, '.git'))
  const output = join(cwd, 'unused.html')
  for (const args of [
    ['--demo', '--open', '--open', '--out', output],
    ['--demo', '--out', output, '--out', 'other.html'],
    ['--demo', '--out', '--open'],
    ['--demo', '--out', 'invalid.txt'],
    ['--demo', '--out', '.git/report.html'],
    ['--demo', '--out', 'missing/private-project.html'],
    ['--demo', '--out', 'https://example.invalid/report.html'],
    ['//example.invalid/project', '--out', output],
    ['https://example.invalid/project', '--out', output],
    ['.', '--activity', '\\\\example.invalid\\folder\\events.json', '--out', output],
  ]) {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd, env: { PATH: cwd }, encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /private-project|example\.invalid/)
  }
  assert.deepEqual(readdirSync(cwd), ['.git'])
  assert.deepEqual(readdirSync(join(cwd, '.git')), [])
})

test('Git environment cannot redirect a report into a different checkout', t => {
  const selected = repo(t)
  const other = repo(t)
  selected.git('commit', '--allow-empty', '-qm', 'Chosen repository')
  other.git('commit', '--allow-empty', '-qm', 'Other repository')
  const cwd = temp(t)
  const out = join(cwd, 'snapshot.html')
  execFileSync(process.execPath, [cli, selected.cwd, '--out', out], {
    cwd,
    env: {
      PATH: process.env.PATH, GIT_DIR: join(other.cwd, '.git'), GIT_WORK_TREE: other.cwd,
      GIT_TRACE: join(cwd, 'trace.txt'),
    },
  })
  const report = extract(readFileSync(out, 'utf8'))
  assert.deepEqual(report.commits.map(c => c.subject), ['Chosen repository'])
  assert.deepEqual(readdirSync(cwd), ['snapshot.html'])
})

test('offline viewer carries the project and font notices and excludes network dependencies', () => {
  const html = render(example())
  const required = readFileSync(new URL('../NOTICE', import.meta.url), 'utf8').split('\n')[0]
  assert.match(required, /^Required Notice: Copyright /)
  assert.ok(html.includes(required))
  const canonical = 'https://polyformproject.org/licenses/noncommercial/1.0.0'
  const notice = readFileSync(new URL('../NOTICE', import.meta.url), 'utf8')
  assert.ok(notice.split('\n').includes(canonical))
  assert.ok(html.includes(canonical))
  assert.ok(!html.includes(canonical + '/'))
  assert.ok(html.includes('SIL OPEN FONT LICENSE Version 1.1'))
  assert.doesNotMatch(html, /(?:src|href)\s*=\s*["'](?:https?:)?\/\//i)
  for (const name of readdirSync(new URL('../licenses/', import.meta.url))) {
    assert.ok(html.includes('<summary>licenses/' + name + '</summary>'))
  }
  assert.match(html, /font-src data:/)
  assert.match(html, /data:font\/woff2;base64,/)
})
