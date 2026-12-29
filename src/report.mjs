import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

export function render(data) {
  const asset = name => readFileSync(new URL(name, import.meta.url), 'utf8')
  const panels = ['code-views', 'activity-views', 'dashboard']
  const bundle = ext => panels.map(panel => asset(panel + '.' + ext)).join('\n')
  // Ship one offline file. No content from the repository becomes a URL or stylesheet.
  const embedded = (name, type) => {
    const bytes = readFileSync(new URL('../brand/' + name, import.meta.url))
    return 'data:' + type + ';base64,' + bytes.toString('base64')
  }
  const mark = embedded('mark.svg', 'image/svg+xml')
  const license = asset('../brand/Inter-LICENSE.txt').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  const nonce = randomBytes(18).toString('base64')
  const encoded = JSON.stringify(data).replaceAll('<', '\\u003c')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data:; font-src data:">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="${mark}">
<title>PullContext Local</title>
<style nonce="${nonce}">
@font-face { font-family: Inter; font-weight: 100 900; font-display: swap; src: url("${embedded('inter.woff2', 'font/woff2')}") format("woff2") }
.brand::before { background-image: url("${mark}") }
.plane::after { background-image: url("${embedded('plane.png', 'image/png')}") }
${bundle('css')}</style>
</head>
<body>
<div id="app"></div>
<dialog id="inspect" aria-labelledby="dialog-title"></dialog>
<template id="licenses">
  <div class="notice">
    <p>Required Notice: Copyright 2026 PullContext contributors</p>
    <p>PolyForm Noncommercial 1.0.0 applies to the PullContext Local software. It excludes your data and the Inter font.<br>https://polyformproject.org/licenses/noncommercial/1.0.0/</p>
    <details><summary>Inter font license</summary><pre>${license}</pre></details>
  </div>
</template>
<noscript>Enable JavaScript to explore this offline Git report.</noscript>
<script type="application/json" id="history">${encoded}</script>
<script nonce="${nonce}">${bundle('js')}</script>
</body>
</html>`
}
