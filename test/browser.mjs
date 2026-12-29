import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { render } from '../src/report.mjs'
import { example } from '../src/example.mjs'
import { activity } from '../src/activity.mjs'

const sizes = [1440, 390, 320]
const views = [
  'timeline',
  'canvas',
  'roadmap',
  'board',
  'list',
  'dependencies',
  'reviews',
  'queue',
  'people',
  'analytics',
  'reports',
  'agents',
  'workload',
  'patterns',
]
test('viewer is offline with example, Git-only and imported activity', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'local-browser-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const errors = []
  const sample = example()
  const title = '<img src=x> Sample commit'
  const git = {
    ...sample,
    demo: false,
    activity: activity(),
    name: 'Unpublished repo',
    commits: [{ ...sample.commits[0], subject: title, parents: [] }],
    branches: [{ name: 'main', id: sample.commits[0].id, current: true }],
  }
  const withActivity = {
    ...git,
    activity: activity({
      pulls: [{ ...sample.activity.pulls[0], title, commits: [git.commits[0].id] }],
    }),
  }
  function report(name, data) {
    const file = join(dir, name + '.html')
    writeFileSync(file, render(data))
    return pathToFileURL(file).href
  }
  const url = report('sample', sample)
  for (const width of sizes) {
    const page = await browser.newPage({
      offline: true,
      viewport: { width, height: 850 },
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(10000)
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('request', (r) => {
      if (!r.url().startsWith('file:')) errors.push('Unexpected request')
    })
    page.on('websocket', () => errors.push('Unexpected socket'))
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', () =>
        console.error('Privacy policy violation'),
      )
    })
    await page.goto(url)
    const button = (name) => page.getByRole('button', { name, exact: true })
    const main = page.locator('main')
    const nav = async () => {
      if (width <= 900) await button('Open navigation').click()
    }
    const go = async (label) => {
      await nav()
      await page.locator('.ui-as-side').getByRole('button', { name: label, exact: true }).click()
    }
    for (const view of views) {
      await page.goto(url + '#' + view)
      await page.waitForFunction(
        (key) =>
          document.querySelector('main')?.dataset.view === key &&
          document.querySelector('main')?.innerText.length > 25,
        view,
      )
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      )
      assert.ok(
        await main.evaluate(
          (m) =>
            m.scrollWidth <= m.clientWidth + 1 &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
        view + ' at ' + width,
      )
    }
    await go('Worktree')
    await page.locator('.pull-trigger').first().click()
    await button('View pull request').click()
    await page.locator('.ls-detail').getByText(/#287 /).first().waitFor()
    await page.keyboard.press('Escape')
    await nav()
    await button('Branch settings').click()
    assert.equal(await page.locator('.ls-detail select[aria-label="Branch"] option').count(), 5)
    await page.getByLabel('Branch', { exact: true }).selectOption({ index: 1 })
    await page.locator('.ls-detail .ls-row').first().click()
    await page.locator('.ls-detail pre').first().waitFor()
    await page.keyboard.press('Escape')
    await go('Agents')
    await page.getByLabel('Step results').selectOption({ label: 'Passed' })
    await main.getByText('Verify one copy was saved', { exact: false }).first().waitFor()
    await go('Dependencies')
    await button('Simulate failure').click()
    await main.getByText('Direct', { exact: true }).first().waitFor()
    await go('File patterns')
    await main.locator('article:last-child .ls-row').first().click()
    await page.locator('.ls-detail').waitFor()
    await page.keyboard.press('Escape')
    await go('Board')
    await main.getByLabel('Jump to column').waitFor({ state: 'attached' })
    await go('List')
    await main.getByRole('radio', { name: 'Merged', exact: true }).click()
    await go('Reports')
    const chooseReport = async (label) => {
      const menu = main.getByLabel('Report', {exact:true})
      if (await menu.isVisible()) await menu.selectOption({label})
      else await main.getByRole('button',{name:label,exact:true}).click()
    }
    await chooseReport('File overlap')
    await main
      .getByText(/with paths to compare/)
      .first()
      .waitFor()
    await go('Reviews')
    assert.equal(await main.locator('.pv-review-row').count(), 3)
    await main.getByText('Review waits', { exact: true }).first().click()
    await main
      .getByText(/draft PRs? (?:is|are) excluded/)
      .first()
      .waitFor()
    await go('Roadmap')
    await main
      .getByText(/Evidence export/)
      .first()
      .waitFor()
    assert.match(await main.innerText(), /#284/)
    assert.match(await main.innerText(), /#273/)
    await main.getByText('Commits', { exact: true }).first().click()
    await main
      .locator('.pc-map-summary')
      .getByText(/Snapshot|Partial history/)
      .first()
      .waitFor()
    await go('Merge queue')
    await main
      .getByText(/Target branch and queue membership/)
      .first()
      .waitFor()
    await main.getByText(/#285/).first().waitFor()
    await page.keyboard.press('Control+k')
    await page.waitForFunction(
      () => document.activeElement?.getAttribute('aria-label') === 'Search this view',
    )
    await page.keyboard.type('no-matching-content')
    await page.keyboard.press('Enter')
    await page.locator('dialog.ls-drawer[open]').waitFor({ state: 'detached' })
    await nav()
    await button('Dark mode').click()
    await button('Local settings and guide').click()
    await button('Licenses and notices').click()
    await page.locator('.ls-credits summary').first().waitFor()
    await page.keyboard.press('Escape')
    await page.goto(report('git' + width, git) + '#reviews')
    await main
      .getByText(/--activity/)
      .first()
      .waitFor()
    for (const label of ['Agents', 'Workload']) {
      await go(label)
      await main.getByText('Add agent runs', { exact: true }).first().waitFor()
    }
    await page.goto(report('import' + width, withActivity) + '#canvas')
    await main.getByText(title, { exact: false }).first().waitFor()
    assert.equal(await main.locator('img[src=x]').count(), 0)
    assert.doesNotMatch(await main.innerText(), /My-App/)
    await page.close()
  }
  assert.deepEqual(errors, [])
})
