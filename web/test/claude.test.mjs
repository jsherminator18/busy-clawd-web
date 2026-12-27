import assert from 'node:assert/strict'
import test from 'node:test'
import { readSignals } from '../src/claude.ts'

// The browser test covers the selectors against real markup.
function composer(...controls) {
  return {
    matches: selector => selector.includes('fieldset'),
    contains: () => true,
    getBoundingClientRect: () => ({ top: 0, bottom: 0 }),
    querySelector: () => null,
    querySelectorAll: () => controls,
    get textContent() { assert.fail('Activity detection must not read text') },
    get value() { assert.fail('Activity detection must not read input') },
    get innerHTML() { assert.fail('Activity detection must not read HTML') },
  }
}

const stopControl = ({ excluded = false, rendered = true, visible = true } = {}) => ({
  closest: () => excluded ? {} : null,
  checkVisibility: () => visible,
  getBoundingClientRect: () => ({ top: 0, bottom: 0 }),
  getClientRects: () => rendered ? [{}] : [],
})

test('reports only visible, unambiguous stop controls without reading content', () => {
  const unusable = [{ excluded: true }, { rendered: false }, { visible: false }].map(stopControl)
  assert.deepEqual(readSignals(composer(...unusable)), { generating: false })
  assert.deepEqual(readSignals(composer(...unusable, stopControl())), { generating: true })
  assert.deepEqual(readSignals(composer(stopControl(), stopControl())), { generating: false, reset: true })
})
