import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import test from 'node:test'

const script = await readFile('dist/busy-clawd-web.user.js', 'utf8')
const composer = '<fieldset><div contenteditable="true" class="ProseMirror"><br></div><button>Control</button></fieldset>'

test('isolated content script on a synthetic page under restrictive CSP', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' })
  t.after(() => browser.close())
  const page = await browser.newPage({ deviceScaleFactor: 2 })
  page.setDefaultTimeout(3000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.route('**/*', route => route.fulfill({
    contentType: 'text/html',
    headers: { 'Content-Security-Policy': "default-src 'none'; style-src 'none'; script-src 'none'" },
    body: '<!doctype html><main></main>',
  }))
  await page.goto('https://claude.ai/new')
  const session = await page.context().newCDPSession(page)
  const { frameTree } = await session.send('Page.getFrameTree')
  const { executionContextId } = await session.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id })
  for (let i = 0; i < 2; i++) {
    const result = await session.send('Runtime.evaluate', { expression: script, contextId: executionContextId })
    assert.equal(result.exceptionDetails, undefined)
  }
  const marker = page.locator('canvas[data-busy-clawd]')
  assert.equal(await marker.count(), 1)
  assert.ok(await marker.isHidden())
  await page.evaluate(html => {
    const main = document.querySelector('main')
    main.style.marginTop = '200px'
    main.innerHTML = html
    main.querySelector('div').focus()
  }, composer)
  await marker.waitFor({ state: 'visible' })
  assert.equal(await marker.evaluate(c => c.width), 192)
  assert.equal(await marker.evaluate(c => getComputedStyle(c).pointerEvents), 'none')
  assert.ok(await page.locator('.ProseMirror').evaluate(e => e === document.activeElement))
  const idle = await marker.evaluate(c => c.toDataURL())
  await page.locator('button').evaluate(b => b.setAttribute('aria-label', 'Stop response'))
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, idle)
  await page.locator('button').evaluate(b => b.removeAttribute('aria-label'))
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, idle)
  await page.locator('main').evaluate(m => { m.style.marginTop = '100px' })
  await page.waitForFunction(() => document.querySelector('canvas').getBoundingClientRect().bottom ===
    Math.floor(document.querySelector('fieldset').getBoundingClientRect().top) - 8)
  await page.locator('main').evaluate((m, html) => m.insertAdjacentHTML('beforeend', html), composer)
  await marker.waitFor({ state: 'hidden' })
  await page.locator('main').evaluate((m, html) => { history.pushState({}, '', '/new'); m.innerHTML = html }, composer)
  await marker.waitFor({ state: 'visible' })
  assert.equal(await marker.count(), 1)
  assert.deepEqual(errors, [])
})
