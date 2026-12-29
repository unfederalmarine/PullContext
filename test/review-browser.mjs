import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { render } from '../src/report.mjs'
import { example } from '../src/example.mjs'

test('offline PR filters, drafts, bookmarks and merge evidence', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'local-reviews-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const path = join(dir, 'reviews.html')
  writeFileSync(path, render(example()))
  const errors = []
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({
      offline: true,
      viewport: { width, height: 850 },
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(5000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('request', (r) => {
      if (!r.url().startsWith('file:')) errors.push('Unexpected request')
    })
    page.on('websocket', () => errors.push('Unexpected socket'))
    await page.addInitScript(() =>
      document.addEventListener('securitypolicyviolation', () => console.error('Policy violation')),
    )
    const main = page.locator('main')
    const go = async (mode) => {
      await page.goto(pathToFileURL(path).href + '#' + mode)
      await page.locator('main[data-view="' + mode + '"] .pv-views').waitFor()
    }
    const click = (name, root = page) => root.getByRole('button', { name, exact: true }).click()
    const radio = (name, root = main) => root.getByRole('radio', { name, exact: true }).click()
    const modal = page.locator('.ls-detail[open]')
    await go('board')
    await click('Bookmark #287', main)
    await main.getByLabel('Filter by label').selectOption('Model')
    await click('Saved filters', main)
    await modal.getByLabel('Filter name').fill('Model changes')
    await modal.getByLabel('Filter name').press('Enter')
    await page.keyboard.press('Escape')
    await go('list')
    await click('Saved filters', main)
    await click('Apply Model changes', modal)
    assert.equal(await main.getByLabel('Filter by label').inputValue(), 'Model')
    assert.equal(await main.locator('.pv-entry').count(), 1)
    await radio('Saved')
    await main.locator('.pv-details').click()
    await modal.getByRole('button', { name: /#285 / }).click()
    await modal.getByRole('heading', { name: /#285 / }).waitFor()
    await click('Previous detail', modal)
    await radio('Notes', modal)
    await modal.getByLabel('Private review notes').fill('Check the sample')
    await modal.getByLabel('Private tags').fill('try-this')
    await modal.getByLabel('Private tags').press('Enter')
    await click('Prepare handoff', modal)
    await click('Start from brief', modal)
    await click('Add notes', modal)
    await page.keyboard.press('Escape')
    await go('reviews')
    await main.getByLabel('PR, author, branch or tag').fill('try-this')
    const row = main.locator('.pv-review-row')
    assert.equal(await row.count(), 1)
    await row.click()
    await click('Review later', main)
    await radio('Later')
    assert.equal(await row.count(), 1)
    await main.getByText('Draft review', { exact: true }).first().click()
    await row.click()
    const draft = await main.getByLabel('Private review draft').inputValue()
    assert.match(draft, /Check the sample/)
    assert.match(draft, /Dependency #285/)
    await go('queue')
    await main.getByLabel('Queue target').selectOption({ label: 'main' })
    await main.getByText('Queued', { exact: true }).first().click()
    await main.locator('.pv-queue-row').getByText(/#285/).waitFor()
    await go('people')
    await main.getByLabel('Filter by role').selectOption('review')
    await click('View activity for Ada Brooks', main)
    await main.locator('.pv-linked').filter({ hasText: '#287' }).waitFor()
    await page.reload()
    await go('list')
    await radio('Saved')
    await main.getByText('No bookmarks', { exact: true }).waitFor()
    await click('Saved filters', main)
    assert.equal(await modal.getByRole('button', { name: 'Apply Model changes' }).count(), 0)
    await page.keyboard.press('Escape')
    await go('reviews')
    await main.getByText('Draft review', { exact: true }).first().click()
    await main.getByText('No drafts yet', { exact: true }).waitFor()
    await page.close()
  }
  assert.deepEqual(errors, [])
})
