import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

const read = (name, encoding = 'utf8') =>
  readFileSync(new URL('../' + name, import.meta.url), encoding)
const embedded = (name, type) => 'data:' + type + ';base64,' + read('brand/' + name, 'base64')
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const credits = [
  'NOTICE',
  'LICENSE',
  'brand/Inter-LICENSE.txt',
  'licenses/affectui.txt',
  'licenses/react.txt',
  'licenses/react-dom.txt',
  'licenses/scheduler.txt',
  'licenses/lucide-react.txt',
  'licenses/hugeicons.txt',
]

export function render(data) {
  const nonce = randomBytes(18).toString('base64')
  const encoded = JSON.stringify(data).replaceAll('<', '\\u003c')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data:; font-src data:">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="${embedded('mark.svg', 'image/svg+xml')}">
<title>PullContext Local</title>
<style nonce="${nonce}">
@font-face { font-family: 'Inter Variable'; font-weight: 100 900; font-display: swap; src: url("${embedded('inter.woff2', 'font/woff2')}") format("woff2") }
${read('viewer/app.css')}</style>
</head>
<body>
<div id="app"></div>
<template id="licenses">${credits.map((name) => '<details><summary>' + name + '</summary><pre>' + escape(read(name)) + '</pre></details>').join('')}</template>
<noscript>Enable JavaScript to explore this offline Git report.</noscript>
<script type="application/json" id="history">${encoded}</script>
<script nonce="${nonce}">${read('viewer/app.js')}</script>
</body>
</html>`
}
