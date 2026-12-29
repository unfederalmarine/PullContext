import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { render } from '../src/report.mjs'
import { example } from '../src/example.mjs'
import { activity } from '../src/activity.mjs'

test('offline Analytics and Reports work with a keyboard, on narrow screens and with Git alone', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pc-analytics-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const b = await chromium.launch()
  t.after(() => b.close())
  const errors = []
  const sample = example()
  const make = (name, snapshot) => {
    const file = join(dir, name + '.html')
    writeFileSync(file, render(snapshot))
    return pathToFileURL(file).href
  }
  const sampleUrl = make('sample', sample)
  const gitUrl = make('git', { ...sample, demo: false, activity: activity() })
  for (const width of [1440, 390, 320]) {
    const page = await b.newPage({
      offline: true,
      viewport: { width, height: 850 },
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(3000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('Unexpected request')
    })
    page.on('websocket', () => errors.push('Unexpected socket'))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    const dashboard = page.locator('.pcx-dashboard')
    const report = page.locator('.pcx-report')
    const label = (v) => page.getByLabel(v, { exact: true })
    async function choose(v, section = 'Report') {
      const menu = label(section)
      if (await menu.isVisible()) await menu.selectOption({ label: v })
      else if (section === 'Report')
        await page.locator('.pcx-side').getByRole('button', { name: v, exact: true }).click()
      else await dashboard.getByRole('radio', { name: v, exact: true }).click()
    }
    async function fits(view) {
      await page.evaluate(() => document.fonts.ready)
      const sizes = await page
        .locator('.pcx-scroll')
        .evaluate((el) => [el.scrollWidth, el.clientWidth, document.documentElement.scrollWidth])
      assert(
        sizes[0] <= sizes[1] + 1 && sizes[2] <= width,
        view + ' at ' + width + ' overflow ' + sizes.join('/'),
      )
    }
    await page.goto(sampleUrl + '#analytics')
    await dashboard.getByText('PR activity', { exact: true }).waitFor()
    await dashboard.getByRole('button', { name: 'Filters', exact: true }).click()
    await label('PR status').selectOption('merged')
    await label('Commit dates').selectOption('custom')
    await label('From').fill('2099-01-01')
    await page.getByRole('alert').waitFor()
    await dashboard.getByRole('button', { name: 'Clear filters' }).click()
    await fits('filters')
    for (const tab of [
      'Overview',
      'Context',
      'Code churn',
      'Merge flow',
      'Feature map',
      'Reviews',
      'Brief',
    ]) {
      await choose(tab, 'Analytics view')
      await fits(tab)
      if (tab === 'Overview') {
        await dashboard.locator('.pcx-graph button:enabled').first().press('Enter')
        await dashboard.getByRole('button', { name: 'Clear selection' }).click()
      }
      if (tab === 'Context') {
        await label('Context view').selectOption('patterns')
        await dashboard.getByRole('button', { name: 'Reset', exact: true }).click()
      }
      if (tab === 'Feature map') {
        await dashboard.locator('.pcx-tile').first().click()
        await dashboard.getByRole('button', { name: 'Clear filter', exact: true }).click()
      }
    }
    await page.goto(sampleUrl + '#reports')
    await report.getByRole('heading', { name: 'Daily brief' }).waitFor()
    for (const name of [
      'Daily brief',
      'Release gates',
      'File overlap',
      'Calendar',
      'Assignments',
      'Review packet',
      'Research',
      'Run explorer',
      'Replay',
      'Access review',
      'Review rules',
      'Capacity',
      'Sources',
    ]) {
      await choose(name)
      await report.getByRole('heading', { name, exact: true }).waitFor()
      if (name === 'Daily brief') {
        await label('Report filters').click()
        await label('Open pull requests only').check()
        await report.getByRole('button', { name: 'Done', exact: true }).click()
        await report.getByRole('button', { name: 'Clear filters' }).click()
      }
      if (name === 'Replay') {
        await report.getByRole('button', { name: 'Next', exact: true }).click()
        await report.getByText(/Step 2 of/).waitFor()
      }
      if (name === 'Research') {
        await report.getByRole('checkbox').first().check()
        assert.match(await label('Cited brief').inputValue(), /\[#\d+\]/)
      }
      if (name === 'Capacity') {
        await report.getByLabel('USD per run').fill('0.25')
        await report.getByText(/Estimate ·/).waitFor()
      }
      await fits(name)
    }
    await page.goto(gitUrl + '#analytics')
    await dashboard.getByText('Commit activity', { exact: true }).waitFor()
    await choose('Reviews', 'Analytics view')
    await dashboard.getByText(/--activity/).waitFor()
    await page.goto(gitUrl + '#reports')
    await report.getByRole('heading', { name: 'Daily brief' }).waitFor()
    await choose('Assignments')
    await report.getByText(/--activity/).waitFor()
    await page.close()
  }
  assert.deepEqual(errors, [])
})
