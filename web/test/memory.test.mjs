import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemory } from '../src/memory.ts'

test('knows what he did last after a reload, and does without storage', () => {
  const kept = new Map()
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }
  const memory = createMemory()
  assert.equal(memory.last('arrival'), undefined)
  memory.keep('arrival', 'pops')
  // Another tab has him do something else meanwhile.
  createMemory().keep('spent', 'bar')
  memory.keep('arrival', 'drops')
  assert.deepEqual([...kept], [['busy-clawd-web-last', '{"arrival":"drops","spent":"bar"}']])
  assert.equal(createMemory().last('spent'), 'bar')
  for (const odd of ['not json', '3', '[]', '{"arrival":4}']) {
    kept.set('busy-clawd-web-last', odd)
    assert.equal(createMemory().last('arrival'), undefined)
  }
  globalThis.localStorage = { getItem() { throw new Error() }, setItem() { throw new Error() } }
  const without = createMemory()
  without.keep('spent', 'slump')
  assert.equal(without.last('spent'), 'slump')
})
