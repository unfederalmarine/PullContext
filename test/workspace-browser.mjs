import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { example } from '../src/example.mjs'
import { activity } from '../src/activity.mjs'
import { render } from '../src/report.mjs'

test('offline branch destinations, appearance, run evidence and tab-only settings', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'workspace-check-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const errors = []
  const demo = example()
  function url(name, snapshot) {
    const file = join(dir, name + '.html')
    writeFileSync(file, render(snapshot), { mode: 0o600 })
    return pathToFileURL(file).href
  }
  const sample = url('example', demo)
  const title = 'Unlinked pull request'
  const long = 'Long '.repeat(22).trim()
  const partial = url('partial', {
    ...demo,
    demo: false,
    activity: activity({
      pulls: [
        { number: 1, title, branch: 'feature', openedAt: 1, review: 'waiting', state: 'open' },
      ],
      runs: [{ agent: long, startedAt: 2, pr: 1, tool: long, tokens: 0, costUsd: 0 }],
    }),
  })
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({
      offline: true,
      viewport: { width, height: 850 },
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(7000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('request', (r) => {
      if (!r.url().startsWith('file:')) errors.push('Unexpected request')
    })
    page.on('websocket', () => errors.push('Unexpected socket'))
    const button = (name) => page.getByRole('button', { name, exact: true })
    const label = (name) => page.getByLabel(name, { exact: true })
    const main = page.locator('main')
    const nav = async () => {
      if (width < 900) await button('Open navigation').click()
    }
    const fit = async () =>
      assert(
        await main.evaluate(
          (m) =>
            m.scrollWidth <= m.clientWidth + 1 &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
      )
    await page.goto(sample + '#canvas')
    const staging = page.locator('.wt-source').filter({ hasText: 'staging' })
    await staging.waitFor()
    assert.equal(await staging.getAttribute('data-ref'), 'Staging')
    if (width === 1440) {
      assert.equal(await main.locator('.wt-root').count(), 2)
      assert.equal(await staging.locator('..').locator('.wt-pull').count(), 2)
    }
    await button('Configure staging').click()
    await label('Branch').selectOption({ index: 1 })
    await label('Compare with').selectOption('main')
    await page
      .locator('.ls-compare')
      .getByText(/unique to/)
      .waitFor()
    await label('Production branch').selectOption('staging')
    assert.equal(await label('Staging branch').inputValue(), 'main')
    await page.keyboard.press('Escape')
    await main.locator('.wt-source[data-ref="Production"]').filter({ hasText: 'staging' }).waitFor()
    await button('Zoom in').click()
    assert.equal(await button('Reset zoom').innerText(), '110%')
    await button('Fit to screen').click()
    await button('Reset zoom').click()
    assert.equal(await button('Reset zoom').innerText(), '100%')
    await nav()
    await button('Change background').click()
    await button('Paper Sky').click()
    await button('Green').click()
    await label('Compact rows').check()
    await label('Dashed history lines').check()
    await label('Avatar').selectOption('-1')
    await page.keyboard.press('Escape')
    await page.locator('.app.sky[data-compact][data-dashed]').waitFor()
    await fit()
    await page.reload()
    await page.locator('.wt-source[data-ref="Staging"]').filter({ hasText: 'staging' }).waitFor()
    assert.equal(await page.locator('.app.sky').count(), 0)
    await page.goto(sample + '#agents')
    await button('Inspect run').click()
    await label('Run details').getByText('9s', { exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await button('Replay').click()
    await main.getByText('Find citations', { exact: true }).first().waitFor()
    await main.getByRole('button', { name: 'Pull requests', exact: true }).click()
    await label('Pull request').selectOption('287')
    await main.getByRole('radio', { name: 'Branches', exact: true }).click()
    await main
      .getByText(/#286 · Link citations/)
      .last()
      .waitFor()
    await main.getByRole('radio', { name: 'Shared files', exact: true }).click()
    await main
      .getByText(/ingest\/documents.ts/)
      .first()
      .waitFor()
    await fit()
    await page.goto(sample + '#workload')
    await label('Start hour').selectOption(
      '' + String(new Date(demo.activity.runs[0].startedAt).getUTCHours()).padStart(2, '0') + ':00',
    )
    await main.locator('button.pcx-row').first().click()
    await label('Run details').waitFor()
    await page.keyboard.press('Escape')
    await page.goto(partial + '#canvas')
    await main.getByText(title).waitFor()
    assert.equal(await main.locator('.wt-source').getAttribute('data-ref'), 'Source branch')
    await page.goto(partial + '#agents')
    await button('Inspect run').click()
    await label('Run details')
      .getByText(/0 tokens/)
      .waitFor()
    await label('Run details').getByText('No steps recorded.').waitFor()
    await page.keyboard.press('Escape')
    await fit()
    await page.close()
  }
  assert.deepEqual(errors, [])
})
