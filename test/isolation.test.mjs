import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { render } from '../src/report.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (path) => readFileSync(join(root, path), 'utf8')
const allowedImports = new Set([
  'node:fs',
  'node:os',
  'node:path',
  'node:child_process',
  'node:crypto',
  'node:url',
])
const prohibited = [
  /\b(?:fetch|XMLHttpRequest|EventSource|WebSocket|WebTransport|RTCPeerConnection|sendBeacon|serviceWorker|indexedDB|localStorage|sessionStorage|importScripts)\b/,
  /\b(?:clerk|supabase|firebase|postgres(?:ql)?|mongodb|sentry|posthog|telemetry|prisma)\b/i,
  /\b(?:document\.cookie|process\.env\.(?:GH|GITHUB|AWS|DB|CLERK|DATABASE|VERCEL)_\w+)/,
  /(?:wss?|ftp|redis|mysql|postgres(?:ql)?|mongodb):\/\//i,
  /(?:gh[pousr]_|github_pat_|sk_(?:live|test)_)[\w-]{12,}|-----BEGIN [\w ]*PRIVATE KEY-----/,
  /(?:\/api\/|@import\s+['"url])/i,
]

function inspect(file) {
  const text = read(file)
  // Library error documentation and SVG/XML namespaces are inert identifiers.
  // A new hostname, including an asset origin, requires a review.
  const clean = text.replaceAll('--no-lazy-fetch', '')
    .replaceAll('https://react.dev/errors/', '')
    .replace(
      /http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xhtml|1999\/xlink|1998\/Math\/MathML|XML\/1998\/namespace)/g,
      '',
    )
  assert.ok(!/https?:\/\/[\w.-]+/i.test(clean), 'Unexpected external URL in ' + file)
  for (const pattern of prohibited)
    assert.ok(
      !pattern.test(clean),
      'Review offline boundary in ' + file + ' (' + pattern.source + ')',
    )
}

test('CLI uses only local modules and the reviewed built-ins', () => {
  for (const file of ['cli.mjs', ...readdirSync(join(root, 'src')).map((n) => 'src/' + n)]) {
    inspect(file)
    const text = read(file)
    for (const [, dep] of text.matchAll(/^import\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)) {
      assert.ok(
        allowedImports.has(dep) || /^\.\/(?:src\/)?[a-z]+\.mjs$/.test(dep),
        'Unexpected CLI import in ' + file,
      )
    }
    assert.doesNotMatch(text, /\b(?:require|import|eval|Function)\s*\(/)
  }
  const git = read('src/history.mjs')
  for (const guard of [
    "GIT_ALLOW_PROTOCOL: ''",
    "GIT_TERMINAL_PROMPT: '0'",
    "GIT_NO_LAZY_FETCH: '1'",
    "'protocol.allow=never'",
    "'--no-lazy-fetch'",
  ]) {
    assert.ok(git.includes(guard))
  }
})

test('viewer inputs and shipped artifacts exclude external services and persistent storage', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['lucide-react', 'react', 'react-dom'])
  for (const file of ['Portrait.tsx', 'viewer/app.js', 'viewer/app.css', 'brand/mark.svg'])
    inspect(file)
  for (const dir of ['components', 'workspace', 'worktree', 'views', 'insights']) {
    for (const path of readdirSync(join(root, dir), { recursive: true })) {
      if (/\.(css|tsx?|jsx?|svg)$/.test(path)) inspect(join(dir, path))
    }
  }
  const html = render({})
  for (const rule of [
    'default-src',
    'connect-src',
    'object-src',
    'worker-src',
    'frame-src',
    'form-action',
    'base-uri',
  ]) {
    assert.ok(html.includes(rule + " 'none'"), rule)
  }
  assert.doesNotMatch(
    html,
    /<(?:iframe|object|embed|script|link)\b[^>]*\s(?:href|src)=["'](?:https?:)?\/\//i,
  )
})
