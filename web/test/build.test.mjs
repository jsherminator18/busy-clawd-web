import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const script = await readFile('dist/busy-clawd-web.user.js', 'utf8')
// Only builds on GitHub know where new versions are.
const repository = process.env.GITHUB_REPOSITORY
const latest = repository && `https://github.com/${repository}/releases/latest/download/busy-clawd-web.user.js`
const icon = await readFile('web/icon.png', 'base64')
const license = await readFile('LICENSE', 'utf8')

for (const file of ['busy-clawd-web.user.js', 'busy-clawd-web-debug.user.js']) {
  const bundle = await readFile('dist/' + file, 'utf8')
  test(file + ' metadata requests DOM access on Claude.ai without grants or remote dependencies', () => {
    assert.ok(bundle.includes(license))
    assert.ok(bundle.startsWith('// ==UserScript=='))
    const directives = [...bundle.matchAll(/^\/\/\s+@(\S+)(.*)$/gm)].map(([, key, value]) => [key, value.trim()])
    assert.deepEqual(directives.filter(([key]) => !['name','namespace','version','description'].includes(key)), [
      ['icon', 'data:image/png;base64,' + icon], ['match', 'https://claude.ai/*'], ['run-at', 'document-idle'], ['noframes', ''],
      ['sandbox', 'DOM'], ['inject-into', 'content'],
      ...(latest && !file.includes('debug') ? [['updateURL', latest], ['downloadURL', latest]] : []),
    ])
    assert.doesNotMatch(bundle, /claude-code|unsafeWindow|\beval\(|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|document\.cookie/)
    // What is picked in his menu and what he did last is all that is kept, each in one place.
    const uses = [...bundle.matchAll(/localStorage\.(\w+)\((\w+)/g)]
    assert.deepEqual(uses.map(([, use]) => use).sort(), ['getItem', 'getItem', 'setItem', 'setItem'])
    const places = new Set(uses.map(([, , key]) => new RegExp(`var ${key} = "(.*)";`).exec(bundle)?.[1]))
    assert.deepEqual([...places].sort(), ['busy-clawd-web', 'busy-clawd-web-last'])
    assert.equal(bundle.match(/localStorage/g).length, uses.length)
    // Only the diagnostic build keeps a list of labels and page parts, in this tab.
    assert.equal(/sessionStorage|Phrases|Page parts/.test(bundle), file.includes('debug'))
    assert.doesNotMatch(bundle, /sourceMappingURL|new Function\(/)
  })
}

test('subframes and unrelated origins never access the DOM', () => {
  const top = {}
  top.top = top
  runInNewContext(script, { window: { top }, location: { origin: 'https://claude.ai' } })
  runInNewContext(script, { window: top, location: { origin: 'https://claude.ai.example.org' } })
})
