import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const script = await readFile('dist/busy-clawd-web.user.js', 'utf8')

test('metadata requests DOM access on Claude.ai without grants or remote dependencies', () => {
  assert.ok(script.startsWith('// ==UserScript=='))
  const directives = [...script.matchAll(/^\/\/\s+@(\S+)(.*)$/gm)].map(([, key, value]) => [key, value.trim()])
  assert.deepEqual(directives.filter(([key]) => !['name','namespace','version','description'].includes(key)), [
    ['match', 'https://claude.ai/*'], ['run-at', 'document-idle'], ['noframes', ''],
    ['sandbox', 'DOM'], ['inject-into', 'content'],
  ])
  assert.doesNotMatch(script, /claude-code|unsafeWindow|\beval\(/)
})

test('subframes and unrelated origins never access the DOM', () => {
  const top = {}
  top.top = top
  runInNewContext(script, { window: { top }, location: { origin: 'https://claude.ai' } })
  runInNewContext(script, { window: top, location: { origin: 'https://claude.ai.example.org' } })
})
