import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import test from 'node:test'

const composer = '<fieldset><div contenteditable="true" class="ProseMirror"><br></div><button>Control</button></fieldset>'

const label = (button, text) => button.evaluate((b, value) => b.setAttribute('aria-label', value), text)

/** Has the page show this with him held still, and answers what the tests of his menu and his pictures need. */
async function still(page, marginTop, html = composer) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(([top, content]) => {
    document.querySelector('main').style.marginTop = top
    document.querySelector('main').innerHTML = content
  }, [marginTop, html])
  const canvas = page.locator('canvas[data-busy-clawd]')
  const menu = page.locator('[data-busy-clawd-menu]')
  await canvas.waitFor({ state: 'visible' })
  return {
    canvas, menu,
    button: name => menu.getByRole('button', { name, exact: true }),
    pixels: () => canvas.evaluate(c => c.toDataURL()),
    check: state => page.locator('[data-busy-clawd-status]').filter({ hasText: 'Busy Clawd · ' + state }).waitFor(),
    /** Right-clicks on him. */
    open: async () => {
      const { x, y, width } = await canvas.boundingBox()
      await page.mouse.click(x + width - 96 + 30, y + 40, { button: 'right' })
    },
  }
}

/** It is midnight in June, unless it is said to be something else: in December he has a hat on. `past` is how many seconds after midnight. */
async function fixture(t, file, month = 6, past = 0) {
  const script = `Date.now = () => ${new Date(2026, month - 1, 10, 0, 0, past).getTime()} + performance.now();\n` + await readFile('dist/' + file, 'utf8')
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
  /** Opens the page, or opens it afresh. */
  const load = async () => {
    await page.goto('https://claude.ai/code')
    await page.evaluate(() => {
      history.pushState({}, '', '/code/session_example')
      sessionStorage.setItem('busy-clawd-failed-parts', JSON.stringify([JSON.stringify(['no longer wanted', 'in page: <i></i>'])]))
    })
    const session = await page.context().newCDPSession(page)
    const { frameTree } = await session.send('Page.getFrameTree')
    const { executionContextId } = await session.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id })
    for (let i = 0; i < 2; i++) {
      const result = await session.send('Runtime.evaluate', { expression: script, contextId: executionContextId })
      assert.equal(result.exceptionDetails, undefined)
    }
  }
  await load()
  return { page, errors, load }
}

test('diagnostic build follows composer changes under restrictive CSP', async t => {
  const { page, errors } = await fixture(t, 'busy-clawd-web-debug.user.js')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const status = page.locator('[data-busy-clawd-status]')
  const check = state => status.filter({ hasText: 'Busy Clawd · ' + state }).waitFor()
  // Before the first response, or after one: finished or stopped.
  const rests = () => status.filter({ hasText: /· (idle|done|stopped)( |$|P)/ }).waitFor()
  const aligned = selector => page.waitForFunction(sel => {
    const canvas = document.querySelector('canvas[data-busy-clawd]')
    const target = document.querySelector(sel)
    return canvas && !canvas.hidden && target &&
      canvas.getBoundingClientRect().bottom === Math.floor(target.getBoundingClientRect().top)
  }, selector)
  const marker = page.locator('canvas[data-busy-clawd]')
  assert.equal(await marker.count(), 1)
  await check('no unique composer')
  assert.ok(await marker.isHidden())
  await page.evaluate(html => {
    const main = document.querySelector('main')
    main.style.marginTop = '200px'
    main.innerHTML = html
    main.querySelector('div').focus()
  }, composer)
  await marker.waitFor({ state: 'visible' })
  assert.equal(await marker.evaluate(c => c.width), 572)
  assert.equal(await marker.evaluate(c => getComputedStyle(c).pointerEvents), 'none')
  assert.ok(await page.locator('.ProseMirror').evaluate(e => e === document.activeElement))
  await check('idle')
  // What ends right after he turns up belongs to the previous session.
  await label(page.locator('main button'), 'Stop response')
  await check('working')
  await page.locator('main button').evaluate(b => b.removeAttribute('aria-label'))
  await check('idle')
  await page.waitForTimeout(3000)
  const idle = await marker.evaluate(c => c.toDataURL())
  await label(page.locator('main button'), 'Stop response')
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, idle)
  await check('working')
  await page.locator('main button').evaluate(b => b.removeAttribute('aria-label'))
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, idle)
  await check('done')
  await page.keyboard.press('Escape')
  await page.evaluate(() => { document.querySelector('main').dataset.cds = '' })
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 100)))
  await check('done') // Escape has nothing left to stop.
  // A response that ends right after its stop button is pressed was stopped.
  await label(page.locator('main button'), 'Stop response')
  await check('working')
  await page.locator('main button').click()
  await page.locator('main button').evaluate(b => b.removeAttribute('aria-label'))
  await check('stopped')
  await page.locator('main').evaluate(m => { m.style.marginTop = '100px' })
  await aligned('fieldset')
  await page.locator('main').evaluate((m, html) => m.insertAdjacentHTML('beforeend', html), composer)
  await marker.waitFor({ state: 'hidden' })
  await page.locator('main').evaluate((m, html) => { history.pushState({}, '', '/code/session_example'); m.innerHTML = html }, composer)
  await marker.waitFor({ state: 'visible' })
  assert.equal(await marker.count(), 1)
  // Chat and the page for a new session have the same kind of composer, and are reached without a reload.
  for (const path of ['/new', '/chat/example', '/code', '/code/', '/code/projects/browse']) {
    await page.locator('main').evaluate((m, [to, html]) => { history.pushState({}, '', to); m.innerHTML = html }, [path, composer])
    await check('not in a session')
    await marker.waitFor({ state: 'hidden' })
    await page.locator('main').evaluate((m, html) => { history.pushState({}, '', '/code/session_example'); m.innerHTML = html }, composer)
    await rests()
    await marker.waitFor({ state: 'visible' })
  }
  await page.locator('fieldset').evaluate(f => f.replaceWith(...f.children))
  await check('no unique composer')
  await marker.waitFor({ state: 'hidden' })
  await page.locator('main').evaluate(m => {
    m.innerHTML = '<form><textarea></textarea><button aria-label="Send"></button></form>' +
      '<div data-testid="chat-input"><div class="ProseMirror" contenteditable="true"><br></div></div>'
  })
  await aligned('[data-testid="chat-input"]')
  await rests()
  await page.locator('main').evaluate(m => {
    m.innerHTML = '<fieldset><div data-testid="chat-input"><div class="ProseMirror" contenteditable="true"><br></div></div>' +
      '<button aria-label="Stop response"></button></fieldset>'
  })
  await aligned('fieldset')
  await check('working')
  await page.locator('main').evaluate(m => { m.style.marginTop = '0px' })
  await check('no room')
  await page.locator('main').evaluate(m => {
    m.style.marginTop = '150px'
    m.innerHTML = '<textarea data-testid="chat-input"></textarea>'
  })
  await rests()
  await marker.waitFor({ state: 'visible' })
  // Without a fieldset, the stop button can sit beside the input, in a form or in plain containers.
  const input = '<div data-testid="chat-input"><div class="ProseMirror" contenteditable="true"><br></div></div>'
  const bare = '<div data-testid="chat-input" class="ProseMirror" contenteditable="true"><br></div>'
  const stop = '<div><button aria-label="Stop response"></button></div>'
  const place = async html => {
    await page.locator('main').evaluate((m, value) => { m.innerHTML = value }, html)
    await aligned('[data-testid="chat-input"]')
  }
  const top = () => marker.evaluate(c => c.style.top)
  for (const html of [`<form>${input}${stop}</form>`, `<div>${input}${stop}</div>`, `<div><div>${bare}</div>${stop}</div>`]) {
    await place(html)
    await check('working')
    const before = await top()
    await label(page.locator('main button'), 'Voice')
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 60)))
    await check('working') // A brief gap is not the end of a turn.
    await rests()
    assert.equal(await top(), before)
  }
  // Another editor's stop button, or one far from the input, does not count.
  for (const [html, gap] of [[`<div>${input}<section><textarea></textarea>${stop}</section></div>`, '0px'],
    [`<div>${input}${stop}</div>`, '200px']]) {
    await place(html)
    await page.locator('main button').evaluate((b, margin) => { b.style.marginTop = margin }, gap)
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 300)))
    await rests()
  }
  // A stop button inside the message itself is content, and "Stop" alone is too vague outside Claude Code.
  await page.locator('main').evaluate(m => {
    m.innerHTML = '<fieldset><div class="ProseMirror" contenteditable="true"><button aria-label="Stop response"></button></div>' +
      '<button id="outside" aria-label="Stop"></button></fieldset>'
  })
  await aligned('fieldset')
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 250)))
  await rests()
  await label(page.locator('#outside'), 'Stop response')
  await check('working')
  // Claude Code has a separate editor and action row, with no fieldset.
  await page.locator('main').evaluate(m => {
    m.innerHTML = `<div data-perf-region="composer">
      <div data-cds="ChatComposer">
        <div data-cds="ChatComposerEditor">
          <div role="textbox" data-testid="code-prompt-input" data-message-box
            class="tiptap ProseMirror" contenteditable="true"><br></div>
        </div>
        <div data-cds="ChatComposerActions"><button data-testid="code-prompt-send" aria-label="Send"></button></div>
      </div>
    </div>`
    m.querySelector('[data-cds="ChatComposer"]').style.padding = '24px'
  })
  await aligned('[data-cds="ChatComposer"]')
  await rests()
  await label(page.locator('main button'), 'Stop response')
  await check('working')
  await label(page.locator('main button'), 'Send')
  await rests()
  // The short label only counts in Claude Code, and only on a usable, visible control.
  const button = page.locator('main button')
  await label(button, 'Stop')
  await check('working')
  for (const [key, value] of [['disabled', ''], ['aria-disabled', 'true'], ['hidden', '']]) {
    await button.evaluate((b, attribute) => b.setAttribute(...attribute), [key, value])
    await rests()
    await button.evaluate((b, name) => b.removeAttribute(name), key)
    await check('working')
  }
  // The restrictive CSP blocks style attributes, but not the style property.
  for (const [key, value] of [['visibility', 'hidden'], ['opacity', '0']]) {
    await button.evaluate((b, [name, setting]) => { b.style[name] = setting }, [key, value])
    await rests()
    await button.evaluate((b, name) => { b.style[name] = '' }, key)
    await check('working')
  }
  // He follows the newest step while it runs.
  await page.locator('main').evaluate(m => m.insertAdjacentHTML('afterbegin',
    '<div data-cds="TurnStatus" data-tool-anchor="1" data-state="busy">' +
    '<span data-morph-key="busy|Running a command">Running a command</span></div>'))
  await check('command')
  const step = page.locator('[data-tool-anchor]')
  for (const [text, state] of [['Editing', 'code'], ['Something new', 'command'], ['Updating todos', 'working'], ['Reading', 'read']]) {
    await step.locator('span').evaluate((s, value) => { s.dataset.morphKey = 'busy|' + value }, text)
    await check(state)
  }
  // Between steps, the working line says when Claude is thinking. Only its text changes.
  await step.evaluate(s => { s.dataset.state = 'done' })
  await check('working')
  await page.locator('main').evaluate(m => m.insertAdjacentHTML('beforeend', '<div data-testid="code-working-line">' +
    '<span>18s</span><span class="epitaxy-status-slot"><span>1.5K tokens</span></span>' +
    '<span class="epitaxy-status-slot"><span>Thinking</span></span></div>'))
  await check('thinking')
  const slot = index => page.locator('.epitaxy-status-slot span').nth(index)
  const rewrite = (index, text) => slot(index).evaluate((s, value) => { s.firstChild.data = value }, text)
  await rewrite(0, '12,345 tokens')
  await rewrite(1, 'Pondering')
  await check('working')
  await rewrite(1, 'Thinking')
  await check('thinking')
  // The stop button can make way for the send button while the turn goes on.
  const line = page.getByTestId('code-working-line')
  await line.evaluate(l => { l.dataset.turnWorking = 'true' })
  await label(button, 'Send')
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 250)))
  await check('thinking')
  await line.evaluate(l => { l.dataset.turnWorking = 'false' })
  await check('done')
  // The page's own words settle how it ended, even when only their text changes.
  await page.locator('main').evaluate(m => m.insertAdjacentHTML('beforeend',
    '<div role="status" data-testid="response-status-announcer"><span>Claude finished the response</span></div>'))
  const announce = text => page.getByTestId('response-status-announcer').locator('span')
    .evaluate((s, value) => { s.firstChild.data = value }, text)
  await announce('Claude’s response was interrupted.')
  await check('stopped')
  await page.locator('main').evaluate(m => m.insertAdjacentHTML('beforeend',
    '<button id="usage" aria-label="Usage: 100% of 5-hour limit"></button>'))
  await check('spent')
  await page.locator('#usage').evaluate(b => b.remove())
  await announce('Claude is responding')
  // Agents and commands can go on after a response, and the line says how many.
  await rewrite(1, '2 subagents working, 1 background command running')
  await check('team + 2 agents + background command')
  await rewrite(1, '1 background command running')
  await check('stopped + background command')
  // The steps can still mention an agent that has left.
  await step.evaluate(s => { s.dataset.state = 'busy' })
  await step.locator('span').evaluate(s => { s.dataset.morphKey = 'busy|Ran 2 subagents, 1 still running' })
  await rewrite(1, '1 task running')
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 100)))
  await check('stopped + background command')
  await step.evaluate(s => { s.dataset.state = 'done' })
  await step.locator('span').evaluate(s => { s.dataset.morphKey = 'busy|Reading' })
  await rewrite(1, 'Thinking')
  await status.filter({ hasNotText: 'background' }).waitFor({ timeout: 8000 })
  await page.locator('main').evaluate(m => m.insertAdjacentHTML('beforeend', '<div id="ended" data-testid="task-row-open">' +
    '<span data-morph-key="done|">Background command failed</span></div>'))
  await check('stopped + command failed')
  await page.locator('#ended').evaluate(row => row.remove())
  // With an earlier part of the transcript in view, the working line can be missing while the response goes on.
  await label(button, 'Stop')
  await check('thinking')
  await announce('Claude is responding')
  await page.locator('main').evaluate(m => {
    const scroller = document.createElement('div')
    scroller.dataset.testid = 'epitaxy-virtual-transcript'
    Object.assign(scroller.style, { height: '20px', overflow: 'auto' })
    scroller.append(document.createElement('div'))
    scroller.firstChild.style.height = '900px'
    m.append(scroller)
  })
  await label(button, 'Send')
  await page.waitForTimeout(400)
  await check('thinking')
  await page.getByTestId('epitaxy-virtual-transcript').evaluate(s => { s.scrollTop = 900 })
  await check('done')
  await page.getByTestId('epitaxy-virtual-transcript').evaluate(s => s.remove())
  await label(button, 'Stop')
  await step.evaluate(s => { s.dataset.state = 'busy' })
  await check('read')
  // While Claude waits for an answer the line only says that, whatever its words. Whoever was at work stays.
  await rewrite(1, '2 subagents working')
  await check('read + 2 agents')
  await line.evaluate(l => l.insertAdjacentHTML('beforeend', '<div id="blocked" data-cds="TurnStatus" data-state="blocked"></div>'))
  await rewrite(1, 'Thinking')
  await check('waiting + 2 agents')
  await label(button, 'Send')
  await page.waitForTimeout(5300)
  await check('waiting + 2 agents')
  await page.locator('#blocked').evaluate(row => row.remove())
  await label(button, 'Stop')
  await check('read')
  await status.filter({ hasNotText: 'agents' }).waitFor({ timeout: 8000 })
  // Compacting is in the working line rather than in a step, whether or not there is a stop button.
  for (const name of ['Send', 'Stop']) {
    await label(button, name)
    await line.evaluate(l => l.insertAdjacentHTML('beforeend', '<div id="compacting" data-cds="TurnStatus" data-state="busy">' +
      '<span data-morph-key="busy|Compacting session">Compacting session</span></div>'))
    await check('compact')
    await page.locator('#compacting').evaluate(row => row.remove())
  }
  await check('read')
  // A command can be called anything. Its name leaves the list once it is known to be one.
  const names = page.locator('[data-busy-clawd-status] textarea')
  await step.locator('span').evaluate(s => { s.dataset.morphKey = 'busy|Read the private log' })
  await page.waitForFunction(() => document.querySelector('[data-busy-clawd-status] textarea').value.includes('private log'))
  await step.evaluate(s => s.insertAdjacentHTML('beforeend', '<button aria-label="Run in background: Read the private log"></button>'))
  await check('command')
  assert.doesNotMatch(await names.inputValue(), /private/)
  await step.locator('button').evaluate(b => b.remove())
  // Nor does it come back when the command fails.
  await step.evaluate(s => { s.dataset.state = 'failed' })
  await step.locator('span').evaluate(s => { s.dataset.morphKey = 'failed|Read the private log' })
  await page.waitForTimeout(150)
  assert.doesNotMatch(await names.inputValue(), /private/)
  await step.evaluate(s => { s.dataset.state = 'busy' })
  await step.locator('span').evaluate(s => { s.dataset.morphKey = 'busy|Reading' })
  await check('read')
  // The diagnostic build lists what it saw, the unknown labels first, without any finished label.
  await step.locator('span').evaluate(s => { s.dataset.morphKey = 'done|Private summary' })
  await page.locator('main').evaluate(m => m.insertAdjacentHTML('beforeend',
    '<div data-cds="Prose">Private agent message</div>' +
    '<div data-cds="TurnStatus" data-state="done"><span data-morph-key="done|">Check the private error log</span></div>' +
    '<div data-perf-region="side_pane"><p>Connecting to session…</p></div>' +
    '<div role="status" data-secret="Private agent 123" title="Private">Something went wrong with Private-notes.txt, 12% done</div>' +
    '<div data-cds="TurnStatus" data-state="busy"><span data-morph-key="busy|">Asking for permission from Private</span></div>' +
    '<section data-form><p>Delete the private notes?</p><button>Allow once</button><button>Deny</button></section>'))
  const phrases = page.getByRole('textbox', { name: 'Collected phrases' })
  // It also keeps the outline of the parts he can't act out yet, with only common interface words left in it.
  await page.getByRole('button', { name: 'Phrases: 18 · Page parts: 2/2' }).click()
  const listed = await phrases.inputValue()
  const [phraseList, missing, ...found] = listed.split('\n\n')
  const parts = found.join('\n\n')
  assert.deepEqual(phraseList.split('\n'), ['? | busy | Ran 2 subagents, 1 still running',
    '? | busy | Something new', '? | busy | Updating todos', 'code | busy | Editing',
    'command | busy | Running a command', 'compact | busy | Compacting session', 'read | busy | Reading', 'state | done', 'status | Claude finished the response',
    'status | Claude is responding', 'status | Claude’s response was interrupted.',
    'working line | # background command running', 'working line | # subagents working', 'working line | # subagents working, # background command running',
    'working line | # task running', 'working line | # tokens', 'working line | Pondering', 'working line | Thinking'])
  assert.match(missing, /^Script built: \d{4}-\d\d-\d\d \d\d:\d\d UTC\nPage parts not seen yet: none$/)
  assert.match(parts, /^== failure ==\nin page: /)
  assert.ok(parts.includes('<div role="status" data-secret="… agent #">Something went wrong with ….…, #% done</div>'), parts)
  assert.match(parts, /== permission ==\nin page: .*<button>Allow once<\/button><button>Deny<\/button>/)
  assert.doesNotMatch(listed, /private|notes/i)
  await page.locator('[data-form]').evaluateAll(forms => forms.forEach(form => form.remove()))
  await page.locator('main').evaluate(m => m.insertAdjacentHTML('beforeend', '<div id="failed" data-cds="TurnStatus" data-state="failed">' +
    '<span data-morph-key="failed|Running subagent">Running subagent</span></div>'))
  await page.waitForFunction(() => document.querySelector('[data-busy-clawd-status] textarea').value.includes('failed|Running subagent'))
  await page.locator('#failed').evaluate(row => row.remove())
  await page.getByRole('button', { name: 'Clear' }).click()
  await page.getByRole('button', { name: /^Phrases/ }).click()
  await phrases.waitFor({ state: 'hidden' })
  await step.locator('span').evaluate(s => { s.dataset.morphKey = 'busy|Reading' })
  await check('read')
  await page.locator('[data-testid="code-working-line"]').evaluate(line => line.remove())
  await step.evaluate(s => { s.dataset.state = 'done' })
  await check('working')
  await step.evaluate(s => { s.dataset.state = 'busy' })
  await check('read')
  await label(button, 'Send')
  await rests()
  // A second rich-text editor cannot displace a recognized composer.
  await page.locator('main').evaluate(m => {
    m.insertAdjacentHTML('afterbegin', '<section class="ProseMirror" contenteditable="true"><br></section>')
  })
  await aligned('[data-cds="ChatComposer"]')

  // Replace the entire editor, losing all framework classes and test IDs.
  await page.locator('main').evaluate(m => {
    m.innerHTML = '<section role="search"><textarea></textarea></section>' +
      '<form><div role="textbox" contenteditable="plaintext-only"><br></div><button aria-label="Send message"></button></form>'
    m.querySelector('form').style.padding = '18px'
  })
  await aligned('form')
  await label(page.locator('form button'), 'Stop response')
  await check('working')
  await page.locator('form').evaluate(f => f.setAttribute('inert', ''))
  await check('no unique composer')
  await marker.waitFor({ state: 'hidden' })
  await page.locator('form').evaluate(f => f.removeAttribute('inert'))
  await check('working')
  await page.evaluate(() => {
    document.querySelector('canvas[data-busy-clawd]').remove()
    document.querySelector('[data-busy-clawd-status]').remove()
  })
  await aligned('form')
  await check('working')
  assert.equal(await marker.count(), 1)
  assert.equal(await status.count(), 1)
  await page.locator('form').evaluate(f => f.remove())
  await check('no unique composer')
  await marker.waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
})

test('default build animates, respects reduced motion and cleans up', async t => {
  const { page, errors } = await fixture(t, 'busy-clawd-web.user.js')
  const canvasLocator = page.locator('canvas[data-busy-clawd]')
  await page.evaluate(html => {
    document.querySelector('main').style.marginTop = '180px'
    document.querySelector('main').innerHTML = html
  }, composer)
  await canvasLocator.waitFor({ state: 'visible' })
  assert.equal(await canvasLocator.count(), 1)
  assert.equal(await page.locator('[data-busy-clawd-status]').count(), 0)
  await label(page.locator('main button'), 'Stop response')
  const pixels = () => canvasLocator.evaluate(c => c.toDataURL())
  await page.waitForFunction(() => document.querySelector('canvas').width === 572)
  const initial = await pixels()
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, initial)
  // A menu covers him, but the page's own layer doesn't.
  const cover = isMenu => page.evaluate(last => {
    const layer = document.createElement('div')
    layer.id = 'layer'
    Object.assign(layer.style, { position: 'fixed', inset: '0', background: 'rgb(1, 2, 3)', zIndex: last ? '' : '0' })
    if (last) document.body.append(layer)
    else document.body.prepend(layer)
  }, isMenu)
  const shot = async () => (await page.screenshot({ clip: await canvasLocator.boundingBox() })).toString('base64')
  const fade = opacity => canvasLocator.evaluate((c, value) => { c.style.opacity = value }, opacity)
  for (const isMenu of [false, true]) {
    await cover(isMenu)
    const picture = await shot()
    await fade('0')
    assert.equal(picture === await shot(), isMenu)
    await fade('')
    await page.locator('#layer').evaluate(layer => layer.remove())
  }
  // A click on him also reaches the page behind him.
  const { x, y, width } = await canvasLocator.boundingBox()
  await page.evaluate(() => document.addEventListener('click', e => { document.body.dataset.clicked = e.target.tagName }))
  await page.mouse.click(x + width - 96 + 30, y + 40)
  assert.notEqual(await page.evaluate(() => document.body.dataset.clicked ?? 'CANVAS'), 'CANVAS')
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  // Wait for the media change to be delivered before comparing static frames.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const still = await pixels()
  await page.setViewportSize({ width: 480, height: 720 })
  await page.waitForFunction(() => document.querySelector('canvas').getBoundingClientRect().right <= innerWidth)
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 450)))
  assert.equal(await pixels(), still)
  await page.emulateMedia({ reducedMotion: 'no-preference', colorScheme: 'light' })
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, still)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await canvasLocator.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
})

test('a right-click on him opens his menu, and what is picked there is kept', async t => {
  const { page, errors } = await fixture(t, 'busy-clawd-web.user.js')
  const { canvas, menu, button, pixels, open } = await still(page, '400px')
  await page.evaluate(() => {
    for (const type of ['contextmenu', 'keydown', 'click']) {
      document.addEventListener(type, () => { document.body.dataset[type] = String(Number(document.body.dataset[type] ?? 0) + 1) })
    }
    document.querySelector('.ProseMirror').focus()
  })
  const { x, y } = await canvas.boundingBox()
  const heard = type => page.evaluate(name => document.body.dataset[name], type)
  // Beside him the browser's own menu opens.
  await page.mouse.click(x + 5, y + 5, { button: 'right' })
  assert.equal(await heard('contextmenu'), '1')
  assert.equal(await menu.count(), 0)
  await page.locator('.ProseMirror').focus()
  await open()
  await menu.waitFor()
  assert.equal(await heard('contextmenu'), '1')
  const bare = await pixels()
  await button('Pirates').click()
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, bare)
  assert.equal(await button('Pirates').getAttribute('aria-pressed'), 'true')
  assert.ok(await button('Pirates').evaluate(b => b.getRootNode().activeElement === b))
  const pirates = await pixels()
  await button('☆ Save this look').click()
  await button('★ Remove from favourites').waitFor()
  // One of them at a time, or a single thing.
  await button('Undress Clawd').click()
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, bare)
  await button('Mini 1: Sailor’s cap, Striped jumper').click()
  await button('Hats').click()
  assert.equal(await button('Sailor’s cap').getAttribute('aria-pressed'), 'true')
  await button('Sailor’s cap').click()
  await button('Mini 1: Striped jumper').waitFor()
  await button('Sets').click()
  await button('Pirates 1').click()
  await button('Mini 1: Sailor’s cap, Striped jumper').waitFor()
  await button('Undress everyone').click()
  await button('Teams').click()
  await button('Just the minis').click()
  await button('Pirates').click()
  await button('Clawd: nothing on').waitFor()
  await button('Mini 1: Sailor’s cap, Striped jumper').waitFor()
  await button('Everyone').click()
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, bare)
  await button('Animations').click()
  await menu.getByRole('button', { name: /At the computer/ }).click()
  await button('Laptop').click()
  await menu.getByText('4 of 5').waitFor()
  // At work he moves all the time, unless he is held still.
  const moves = async () => {
    const seen = new Set()
    for (let i = 0; i < 8; i++) {
      seen.add(await pixels())
      await page.waitForTimeout(100)
    }
    return seen.size > 1
  }
  await label(page.locator('main button'), 'Stop response')
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, bare)
  assert.equal(await moves(), false)
  // With animations off on the computer, so is this to begin with.
  const isOn = name => button('Movement: ' + name).getAttribute('aria-pressed')
  assert.equal(await isOn('Off'), 'true')
  await button('Movement: On').click()
  await page.waitForTimeout(300)
  assert.equal(await moves(), true)
  await button('Movement: Off').click()
  await page.waitForTimeout(300)
  assert.equal(await moves(), false)
  // The system changes, and he goes along until something else is picked.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForTimeout(300)
  assert.equal(await isOn('On'), 'true')
  assert.equal(await moves(), true)
  await button('Movement: Off').click()
  await page.waitForTimeout(300)
  assert.equal(await isOn('Off'), 'true')
  assert.equal(await moves(), false)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('main button').evaluate(b => b.removeAttribute('aria-label'))
  // Escape closes it, and the page, where it would stop Claude, hears of neither that nor the clicks.
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'detached' })
  assert.equal(await heard('keydown'), undefined)
  assert.equal(await heard('click'), undefined)
  assert.ok(await page.locator('.ProseMirror').evaluate(e => e === document.activeElement))
  const kept = JSON.parse(await page.evaluate(() => localStorage.getItem('busy-clawd-web')))
  assert.deepEqual(kept.everyone.him, {})
  assert.equal(kept.favourites.length, 1)
  assert.deepEqual(kept.chosen, { 'computer/laptop': false })
  await open()
  await button('Favourites').click()
  await button('Pirates').click()
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, pirates)
  await page.mouse.click(5, 5)
  await menu.waitFor({ state: 'detached' })
  await open()
  await menu.waitFor()
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await menu.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
})

test('his Santa hat goes with the first thing that is picked', async t => {
  const { page, errors } = await fixture(t, 'busy-clawd-web.user.js', 12)
  const { button, open } = await still(page, '400px')
  await open()
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('busy-clawd-web'))?.everyone?.him)
  await button('Clawd: Santa hat').waitFor()
  await button('Animations').click()
  await button('Minis beside him: One').click()
  assert.equal(await kept(), undefined)
  await button('Outfits').click()
  await button('Clothes').click()
  await button('Suit').click()
  await button('Clawd: Suit').waitFor()
  assert.deepEqual(await kept(), { clothes: 'suit' })
  assert.deepEqual(errors, [])
})

test('a clock says when there is usage again if that is picked, and it is over on time', async t => {
  const { page, errors } = await fixture(t, 'busy-clawd-web-debug.user.js', 6, 45)
  const { button, pixels, check, open } = await still(page, '200px', composer + '<button id="usage"></button>')
  const say = text => label(page.locator('#usage'), text)
  await say('Usage: Weekly · all models: 63%, Resets Thu 5:00 AM')
  await check('idle')
  await page.waitForTimeout(3100)
  await say('Usage: Weekly · all models: 100%')
  await check('spent')
  const without = await pixels()
  await say('Usage: Weekly · all models: 100%, Resets Thu 5:00 AM')
  // The clock is only there for whoever wants it.
  await page.waitForTimeout(300)
  assert.equal(await pixels(), without)
  await open()
  await button('Animations').click()
  await button('Clock when out of usage: On').click()
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, without)
  await button('Clock when out of usage: Off').click()
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, without)
  // It is over a quarter of a minute after the page opened, and nothing on the page changes then.
  await say('Usage: 5-hour limit: 100%, Resets 12:01 AM')
  await page.waitForTimeout(300)
  await check('spent')
  assert.ok(await page.evaluate(() => performance.now()) < 14_500)
  await page.locator('[data-busy-clawd-status]').filter({ hasText: /· (idle|done|stopped)/ }).waitFor({ timeout: 16_000 })
  assert.ok(await page.evaluate(() => performance.now()) > 14_900)
  assert.deepEqual(errors, [])
})

test('what is scheduled is put on and taken off on time', async t => {
  // Four seconds before eight in the evening, when they are first scheduled to have a sleepover.
  const { page, errors } = await fixture(t, 'busy-clawd-web.user.js', 6, 20 * 3600 - 4)
  const { menu, button, pixels, open } = await still(page, '400px')
  const bare = await pixels()
  await open()
  const focused = name => button(name).evaluate(b => b.getRootNode().activeElement === b)
  await button('Schedule').click()
  await menu.getByRole('button', { name: /^Sleepover/ }).click()
  assert.ok(await focused('+ Add'))
  await menu.getByText(/^Next: Sleepover at (20:00|8:00 PM)$/).waitFor()
  assert.equal(await pixels(), bare)
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, bare, { timeout: 8000 })
  await button('Skip for today').click()
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, bare)
  assert.ok(await focused('Undo'))
  await button('Undo').click()
  const toggle = menu.getByRole('switch', { name: /^Sleepover, Every day/ })
  assert.equal(await toggle.getAttribute('aria-checked'), 'true')
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, bare)
  await toggle.click()
  assert.equal(await toggle.getAttribute('aria-checked'), 'false')
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, bare)
  assert.deepEqual(errors, [])
})

test('he keeps trying while the page says the connection is lost', async t => {
  const { page, errors } = await fixture(t, 'busy-clawd-web-debug.user.js')
  const { pixels, check } = await still(page, '200px', '<div id="cards"></div>' + composer)
  // The card as it was on Claude.ai in December 2026, without its icons and styles.
  const card = headline => page.evaluate(text => {
    document.querySelector('#cards').innerHTML = text && `<div class="epitaxy-card-outline-layer">
      <span role="alert" aria-live="assertive">${text} Check your internet connection, VPN, or proxy, then send a message to try again.</span>
      <div><span data-error-card-headline="">${text}</span><button type="button" aria-label="Dismiss"></button></div>
      <div><span data-error-card-said="">Check your internet connection, VPN, or proxy, then send a message to try again.</span></div></div>`
  }, headline)
  await check('idle')
  const idle = await pixels()
  await card('Connection lost')
  await check('offline')
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() !== data, idle)
  await card('')
  await check('idle')
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, idle)
  // Something else that went wrong is not about the connection.
  await card('Something went wrong')
  await page.waitForTimeout(300)
  await check('idle')
  // The same card can also say something new.
  await page.locator('[data-error-card-headline]').evaluate(e => { e.firstChild.data = 'Connection lost' })
  await check('offline')
  // Once Claude answers, a card that is still there doesn't matter.
  await label(page.locator('main fieldset button'), 'Stop response')
  await check('working')
  assert.deepEqual(errors, [])
})

test('a right-click on what covers him is for that', async t => {
  const { page, errors } = await fixture(t, 'busy-clawd-web.user.js')
  const { menu, open } = await still(page, '400px')
  await page.evaluate(() => document.addEventListener('contextmenu', () => {
    document.body.dataset.heard = String(Number(document.body.dataset.heard ?? 0) + 1)
  }))
  // A dialog in a layer that only holds it. What is clicked is a bare piece of text in it.
  const cover = background => page.evaluate(color => {
    document.querySelector('#layer')?.remove()
    const [layer, dialog, text] = ['div', 'div', 'p'].map(tag => document.createElement(tag))
    layer.id = 'layer'
    Object.assign(layer.style, { position: 'fixed', inset: '0', zIndex: '5' })
    Object.assign(dialog.style, { height: '100%', background: color })
    Object.assign(text.style, { margin: '0', height: '100%' })
    dialog.append(text)
    layer.append(dialog)
    document.body.append(layer)
  }, background)
  await cover('rgb(255, 255, 0)')
  await open()
  assert.equal(await page.evaluate(() => document.body.dataset.heard), '1')
  assert.equal(await menu.count(), 0)
  // He can be seen through a layer with nothing painted in it.
  await cover('')
  await open()
  await menu.waitFor()
  assert.equal(await page.evaluate(() => document.body.dataset.heard), '1')
  assert.equal(await page.locator('canvas[data-busy-clawd]').evaluate(c => c.style.pointerEvents), 'none')
  assert.deepEqual(errors, [])
})

test('he stands on what the page puts right above the message box', async t => {
  const { page, errors } = await fixture(t, 'busy-clawd-web.user.js')
  const { canvas } = await still(page, '300px', `<div data-code-composer-column>
    <div id="floats"><button>Scroll to bottom</button></div>
    <div id="notices"></div>
    <div id="wrapper"><div id="inner"></div></div>
    <span id="status">Only for screen readers</span>
    <div class="epitaxy-prompt"><div data-cds="ChatComposer">
      <div data-testid="code-prompt-input" data-message-box class="ProseMirror" contenteditable="true"><br></div>
    </div></div>
  </div>`)
  await page.evaluate(() => {
    const style = (id, value) => Object.assign(document.getElementById(id).style, value)
    style('floats', { display: 'contents' })
    Object.assign(document.querySelector('#floats button').style, { position: 'absolute', top: '100px' })
    style('wrapper', { display: 'contents' })
    style('status', { position: 'absolute', top: '120px' })
  })
  const standsOn = selector => page.waitForFunction(s => {
    const feet = document.querySelector('canvas[data-busy-clawd]').getBoundingClientRect().bottom
    return feet === Math.floor(document.querySelector(s).getBoundingClientRect().top)
  }, selector)
  await standsOn('[data-cds="ChatComposer"]')
  const banner = id => page.evaluate(to => {
    document.querySelector('[role="status"]')?.remove()
    if (!to) return
    const card = document.createElement('div')
    card.setAttribute('role', 'status')
    card.style.marginBottom = '8px'
    card.textContent = 'Approaching weekly usage limit'
    document.getElementById(to).append(card)
  }, id)
  for (const place of ['notices', 'inner']) {
    await banner(place)
    await standsOn('[role="status"]')
    // It gets taller, for example when its text wraps.
    await page.locator('[role="status"]').evaluate(card => { card.style.height = '90px' })
    await standsOn('[role="status"]')
    await banner(null)
    await standsOn('[data-cds="ChatComposer"]')
  }
  assert.equal(await canvas.isVisible(), true)
  assert.deepEqual(errors, [])
})

test('turns up in another way after a reload', async t => {
  const { page, errors, load } = await fixture(t, 'busy-clawd-web.user.js')
  const arrival = async () => {
    await still(page, '400px')
    return page.evaluate(() => JSON.parse(localStorage.getItem('busy-clawd-web-last')).arrival)
  }
  assert.ok(await arrival())
  // With two ways ticked he takes turns.
  await page.evaluate(() => localStorage.setItem('busy-clawd-web', JSON.stringify({ chosen: { 'arrive/*': false, 'arrive/climb': true, 'arrive/drop': true } })))
  const seen = []
  for (let i = 0; i < 5; i++) {
    await load()
    seen.push(await arrival())
  }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1])
  assert.deepEqual([...new Set(seen)].sort(), ['climb', 'drop'])
  assert.deepEqual(errors, [])
})

test('everything can be reset, once that is confirmed', async t => {
  const { page, errors } = await fixture(t, 'busy-clawd-web.user.js')
  const { menu, button, pixels, open } = await still(page, '700px')
  const bare = await pixels()
  await open()
  await button('Pirates').click()
  await button('☆ Save this look').click()
  const favourites = () => page.evaluate(() => JSON.parse(localStorage.getItem('busy-clawd-web')).favourites.length)
  const isFocused = name => button(name).evaluate(b => b.getRootNode().activeElement === b)
  await button('Animations').click()
  await button('Minis beside him: None').click()
  await button('Reset to default').click()
  assert.ok(await isFocused('Cancel'))
  await button('Cancel').click()
  assert.ok(await isFocused('Reset to default'))
  assert.equal(await favourites(), 1)
  await button('Reset to default').click()
  // Going elsewhere takes the question back.
  await button('Outfits').click()
  assert.equal(await button('Reset everything').count(), 0)
  await button('Reset to default').click()
  await button('Reset everything').click()
  assert.ok(await isFocused('Reset to default'))
  assert.equal(await favourites(), 0)
  await page.waitForFunction(data => document.querySelector('canvas').toDataURL() === data, bare)
  await button('Animations').click()
  assert.equal(await button('Minis beside him: Up to five').getAttribute('aria-pressed'), 'true')
  assert.equal(await menu.count(), 1)
  assert.deepEqual(errors, [])
})
