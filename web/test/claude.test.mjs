import assert from 'node:assert/strict'
import test from 'node:test'
import { readSignals } from '../src/claude.ts'

function composer(code = false) {
  return {
    isConnected: true,
    controls: [],
    ownerDocument: {
      defaultView: { getComputedStyle: control => ({ visibility: control.visibility }) },
    },
    querySelector(selector) {
      assert.equal(selector, '[data-testid="code-prompt-input"]')
      return code ? {} : null
    },
    querySelectorAll(selector) {
      assert.ok(selector.startsWith('button:is([aria-label="Stop response" i], [data-testid="stop-button"]'))
      assert.ok(selector.endsWith(':not(:disabled, [aria-disabled="true"])'))
      assert.equal(selector.includes('[aria-label="Stop" i]'), code)
      return this.controls
    },
    get textContent() { assert.fail('Activity detection must not read text') },
    get value() { assert.fail('Activity detection must not read input') },
    get innerHTML() { assert.fail('Activity detection must not read HTML') },
  }
}

function stopControl({ hidden = false, rendered = true, transparent = false, visibility = 'visible' } = {}) {
  return {
    visibility,
    closest(selector) {
      assert.ok(selector.startsWith('[hidden], [aria-hidden="true"], [inert]'))
      assert.ok(selector.includes('[contenteditable="true" i]'))
      return hidden ? {} : null
    },
    checkVisibility(options) {
      assert.deepEqual(options, { opacityProperty: true })
      return !transparent
    },
    getClientRects: () => rendered ? [{}] : [],
  }
}

test('reports only visible, unambiguous structural stop controls', () => {
  const anchor = composer()
  anchor.controls = [
    stopControl({ hidden: true }),
    stopControl({ rendered: false }),
    stopControl({ transparent: true }),
    stopControl({ visibility: 'hidden' }),
  ]
  assert.deepEqual(readSignals(anchor), { generating: false })
  anchor.controls.push(stopControl())
  assert.deepEqual(readSignals(anchor), { generating: true })
  anchor.controls.push(stopControl())
  assert.deepEqual(readSignals(anchor), { generating: false, reset: true })

  anchor.isConnected = false
  assert.deepEqual(readSignals(anchor), { generating: false, reset: true })
})

test('looks for the short stop label within a Claude Code composer', () => {
  const anchor = composer(true)
  anchor.controls = [stopControl()]
  assert.deepEqual(readSignals(anchor), { generating: true })
})
