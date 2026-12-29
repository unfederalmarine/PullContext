// Standalone offline checks for the map views. Use only fictional snapshots.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { activity } from '../src/activity.mjs'
import { example } from '../src/example.mjs'
import { render } from '../src/report.mjs'

test('offline maps preserve recorded attribution, branch history and file impact', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'maps-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const browser = await chromium.launch()
  t.after(() => browser.close())
  function report(name, data) {
    const path = join(dir, name + '.html')
    writeFileSync(path, render(data), { mode: 0o600 })
    return pathToFileURL(path).href
  }

  const sample = example()
  const url = report('demo', sample)
  const noFeed = report('git', { ...sample, demo: false, activity: activity() })
  const long = 'ui/' + 'long-label-'.repeat(15) + 'view.ts'
  const graph = report('cycle', {
    ...sample,
    demo: false,
    activity: activity({
      dependencies: [
        { from: long, to: 'a.ts' },
        { from: long, to: 'a.ts' },
        { from: 'a.ts', to: 'b.ts' },
        { from: 'b.ts', to: 'a.ts' },
      ],
      releases: [
        { name: 'Alpha', stage: 'staging', time: 1, prs: [1], targetBranch: 'candidate' },
        { name: 'Alpha', stage: 'production', time: 2, prs: [1], sourceBranch: 'other' },
      ],
    }),
  })
  const errors = []
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({
      offline: true,
      viewport: { width, height: 810 },
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(4000)
    page.on('pageerror', () => errors.push('page error'))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push('console error')
    })
    page.on('request', (request) => {
      if (!request.url().startsWith('file:')) errors.push('external request')
    })
    page.on('websocket', () => errors.push('socket'))
    const button = (name) => page.getByRole('button', { name, exact: true })
    const label = (name) => page.getByLabel(name, { exact: true })
    const panel = page.locator('dialog.pc-map-panel[open]')
    async function fits() {
      assert.ok(
        await page
          .locator('main')
          .evaluate(
            (main) =>
              main.scrollWidth <= main.clientWidth + 1 &&
              document.documentElement.scrollWidth <= innerWidth,
          ),
        'Map overflow at ' + width,
      )
    }

    await page.goto(url + '#roadmap')
    await label('Release environment').selectOption('production')
    assert.equal(await page.locator('.pc-rel-col').count(), 2)
    await label('Search history').fill('Jules Bell')
    await button('Release 2.7.0 · In production').click()
    assert.match(await panel.innerText(), /staging → main/)
    assert.match(await panel.innerText(), /Jules Bell/)
    await label('Filter release PRs').fill('Ada Brooks')
    await panel.getByRole('button', { name: /Inspect PR #273/ }).click()
    await page.locator('dialog.ls-detail[open]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('dialog.ls-detail[open]').waitFor({ state: 'detached' })
    await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'detached' })
    await page.getByText('Commits', { exact: true }).first().click()
    await label('History branch').selectOption('fix/model')
    await page.locator('.pc-map-point').first().waitFor()
    await fits()

    await page.goto(url + '#dependencies')
    await label('Pull request').selectOption('287')
    await button('Details').click()
    assert.match(await panel.innerText(), /Model evaluation/)
    assert.match(await panel.innerText(), /Depends on/)
    await page.keyboard.press('Escape')
    await button('Simulate failure').click()
    await page.locator('.dep-risk').getByText('Direct', { exact: true }).first().waitFor()
    await button('Restore').click()
    await fits()

    await page.goto(graph + '#dependencies')
    await label('Choose a file').selectOption('b.ts')
    await button('Simulate failure').click()
    assert.equal(await page.locator('.dep-risk-row').count(), 2)
    await page.getByText('2 steps away', { exact: true }).waitFor()
    await fits()
    await page.goto(graph + '#roadmap')
    await label('Release environment').waitFor()
    assert.equal(await page.locator('.pc-rel-col').count(), 2, 'different branches must not pair')
    assert.equal(await page.locator('.pc-rel-bridge img').count(), 0)
    await page.goto(noFeed + '#dependencies')
    await page.getByText('No dependency links imported', { exact: true }).waitFor()
    await fits()
    await page.goto(noFeed + '#roadmap')
    await label('History branch').waitFor()
    await page.keyboard.press('Control+k')
    await page.waitForFunction(
      () => document.activeElement?.getAttribute('aria-label') === 'Search this view',
    )
    await page.keyboard.press('Tab')
    await page.keyboard.press('Escape')
    await page.close()
  }
  assert.deepEqual(errors, [])
})
