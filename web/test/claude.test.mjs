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

const row = (state, label) => ({
  getAttribute: () => state,
  querySelector: () => label === undefined ? null : { getAttribute: () => 'busy|' + label },
  get textContent() { assert.fail('Step detection must not read text') },
})
let slots = []
const showing = (...rows) => {
  globalThis.document = {
    querySelectorAll: selector => selector.includes('code-working-line') ? slots.map(textContent => ({ textContent })) : rows,
  }
}
showing()

test('reports only visible, unambiguous stop controls without reading content', () => {
  const unusable = [{ excluded: true }, { rendered: false }, { visible: false }].map(stopControl)
  assert.deepEqual(readSignals(composer(...unusable)), { generating: false })
  assert.deepEqual(readSignals(composer(...unusable, stopControl())), { generating: true })
  assert.deepEqual(readSignals(composer(stopControl(), stopControl())), { generating: false, reset: true })
})

test('names the newest running step by its general label', t => {
  t.after(() => showing())
  const step = (...rows) => {
    showing(...rows)
    return readSignals(composer(stopControl())).step
  }
  for (const [label, expected] of [
    ['Running a command', 'command'], ['Running 3 commands', 'command'],
    ['Editing', 'code'], ['Writing a file', 'code'],
    ['Reading', 'read'], ['Searching', 'read'],
    ['Searching the web', 'web'], ['Fetching', 'web'],
    ['Running an agent', 'team'], ['Running 2 agents', 'team'],
    ['Loading tools', 'read'], ['Sending a message', 'message'],
    ['Thinking', 'thinking'],
    // Claude's own words for a command.
    ['Render the arrivals', 'command'], ['Pushing', 'command'], ['Sync, then check the plan', 'command'],
    ['Read the failing log', 'read'], ['Write the tests', 'code'], ['Rewriting', 'command'],
    ['Tidying up', 'command'], ['Updating todos', undefined], ['', undefined], [undefined, undefined],
  ]) assert.equal(step(row('busy', label)), expected, label)
  assert.equal(step(row('busy', 'Editing'), row('busy', 'Running a command')), 'command')
  assert.equal(step(row('busy', 'Editing'), row('done')), undefined)
  // A step left running does not matter once Claude has stopped.
  showing(row('busy', 'Editing'))
  assert.deepEqual(readSignals(composer()), { generating: false })
})

test('thinks while the working line says so, unless a step is running', t => {
  t.after(() => { slots = []; showing() })
  const step = (texts, ...rows) => {
    slots = texts
    showing(...rows)
    return readSignals(composer(stopControl())).step
  }
  assert.equal(step(['1.5K tokens', 'Thinking']), 'thinking')
  assert.equal(step(['1.5K tokens', 'Thinking'], row('done')), 'thinking')
  assert.equal(step(['1.5K tokens', 'Thinking'], row('busy', 'Editing')), 'code')
  assert.equal(step(['1.5K tokens']), undefined)
  assert.deepEqual(readSignals(composer()), { generating: false })
})
