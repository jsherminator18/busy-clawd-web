import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const script = await readFile('dist/busy-clawd-web.user.js', 'utf8')

test('userscript metadata limits injection to Claude.ai', () => {
  assert.ok(script.startsWith('// ==UserScript=='))
  assert.deepEqual(script.match(/^\/\/ @match.*$/gm)?.map(line => line.split(/\s+/).at(-1)), ['https://claude.ai/*'])
  assert.match(script, /^\/\/ @noframes$/m)
})

test('only starts in the top-level Claude.ai window', () => {
  function start(origin, nested = false) {
    const window = {}
    window.top = nested ? {} : window
    const messages = []
    runInNewContext(script, { window, location: { origin }, console: { debug: msg => messages.push(msg) } })
    return messages
  }
  assert.deepEqual(start('https://claude.ai'), ['[Busy Clawd Web] Userscript loaded'])
  assert.deepEqual(start('https://claude.ai', true), [])
  assert.deepEqual(start('https://claude.ai.example.org'), [])
})
