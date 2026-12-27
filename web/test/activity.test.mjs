import assert from 'node:assert/strict'
import test from 'node:test'
import { readActivity } from '../src/activity.ts'

function composer() {
  return {
    isConnected: true,
    controls: [],
    ownerDocument: {
      defaultView: { getComputedStyle: control => ({ visibility: control.visibility }) },
    },
    querySelectorAll(selector) {
      assert.equal(selector, 'button:is([aria-label="Stop response" i], [data-testid="stop-button"]):not(:disabled, [aria-disabled="true"])')
      return this.controls
    },
    get textContent() { assert.fail('Activity detection must not read text') },
    get value() { assert.fail('Activity detection must not read input') },
  }
}

function stopControl({ hidden = false, rendered = true, visibility = 'visible' } = {}) {
  return {
    visibility,
    closest(selector) {
      assert.equal(selector, '[hidden], [aria-hidden="true"], [inert]')
      return hidden ? {} : null
    },
    getClientRects: () => rendered ? [{}] : [],
  }
}

test('tracks generation and returns quietly to idle across consecutive turns', () => {
  const anchor = composer()
  assert.equal(readActivity(anchor), 'idle')

  for (let turn = 0; turn < 2; turn++) {
    anchor.controls = [stopControl()]
    assert.equal(readActivity(anchor), 'working')
    assert.equal(readActivity(anchor), 'working')
    anchor.controls = []
    assert.equal(readActivity(anchor), 'idle')
  }
})

test('ignores hidden, ambiguous and detached controls', () => {
  const anchor = composer()
  anchor.controls = [stopControl({ hidden: true }), stopControl({ rendered: false }), stopControl({ visibility: 'hidden' })]
  assert.equal(readActivity(anchor), 'idle')
  anchor.controls.push(stopControl())
  assert.equal(readActivity(anchor), 'working')
  anchor.controls.push(stopControl())
  assert.equal(readActivity(anchor), 'idle')

  anchor.controls = [stopControl()]
  anchor.isConnected = false
  assert.equal(readActivity(anchor), 'idle')
})
