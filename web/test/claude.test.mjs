import assert from 'node:assert/strict'
import test from 'node:test'
import { readCrew, readSignals } from '../src/claude.ts'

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

const row = (state, label, isCommand = false) => ({
  getAttribute: () => state,
  querySelector: selector => selector.startsWith('button') ? isCommand ? {} : null
    : label === undefined ? null : { getAttribute: () => 'busy|' + label },
  get textContent() { assert.fail('Step detection must not read text') },
})
let slots = []
let page = {}
const showing = (...rows) => {
  globalThis.document = {
    querySelector: selector => selector.includes('announcer') ? page.says && { textContent: page.says }
      : selector.includes('Usage') ? page.usage && { getAttribute: () => page.usage } : null,
    querySelectorAll: selector => selector.includes('code-working-line') ? slots.map(textContent => ({ textContent })) : rows,
  }
}
showing()

test('reports only visible, unambiguous stop controls without reading content', () => {
  const unusable = [{ excluded: true }, { rendered: false }, { visible: false }].map(stopControl)
  assert.deepEqual(readSignals(composer(...unusable)), { generating: false, spent: false, ending: undefined })
  assert.deepEqual(readSignals(composer(...unusable, stopControl())), { generating: true })
  assert.deepEqual(readSignals(composer(stopControl(), stopControl())), { generating: false, spent: false, reset: true })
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
    ['Thinking', 'thinking'], ['Compacting the conversation', 'compact'], ['Edited', 'code'],
    ['Ran 2 subagents, ran 2 commands, 1 still running', undefined], ['Report from subagent', 'read'],
    ['Running subagent', 'team'], ['Stopping', undefined], ['Stopping task abc123', undefined], ['Stopping the server', 'command'], ['Waiting for the build', 'command'],
    // Claude's own words for a command.
    ['Render the arrivals', 'command'], ['Pushing', 'command'], ['Sync, then check the plan', 'command'],
    ['Read the failing log', 'read'], ['Write the tests', 'code'], ['Rewriting', 'command'],
    ['Tidying up', 'command'], ['Running the user agent tests', 'command'], ['Waiting for 2 agents', 'team'], ['Starting agent setup', 'command'],
    ['Running 2 agents, running a command', 'team'], ['Updating todos', undefined], ['', undefined], [undefined, undefined],
  ]) assert.equal(step(row('busy', label)), expected, label)
  assert.equal(step(row('busy', 'Editing'), row('busy', 'Running a command')), 'command')
  assert.equal(step(row('busy', 'Editing'), row('done')), undefined)
  // The page lets a running command go on in the background, whatever the command is called.
  assert.equal(step(row('busy', 'Reading the log', true)), 'command')
  assert.equal(step(row('busy', 'Running an agent', true)), 'team')
  assert.equal(step(row('busy', 'Running the agent tests', true)), 'command')
  // A step left running does not matter once Claude has stopped.
  showing(row('busy', 'Editing'))
  assert.deepEqual(readSignals(composer()), { generating: false, spent: false, ending: undefined })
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
  assert.deepEqual(readSignals(composer()), { generating: false, spent: false, ending: undefined })
})

test('takes the ending and the usage from what the page says', t => {
  t.after(() => { page = {} })
  const read = says => { page = says; return readSignals(composer()) }
  for (const [says, ending] of [['Claude is responding', undefined], ['Claude finished the response', 'done'],
    ['Claude’s response was interrupted.', 'stopped'], ['Claude’s response failed.', 'stopped'],
    ['Claude hat die Antwort beendet', undefined]]) {
    assert.equal(read({ says }).ending, ending, says)
  }
  for (const [amount, spent] of [['55%', false], ['100%', true]]) {
    assert.equal(read({ usage: `Usage: ${amount} of 5-hour limit, Resets at 3 PM` }).spent, spent)
  }
})

test('counts who else is at work', t => {
  t.after(() => { slots = []; showing() })
  const read = (text, ...labels) => {
    slots = ['1.5K tokens', text, 'Thinking']
    showing(...labels.map(label => ({ getAttribute: () => 'busy|' + label })))
    return readCrew()
  }
  for (const [text, expected, ...labels] of [
    ['2 subagents working, 2 background commands running', { agents: 2, commands: 2, started: 0 }],
    ['1 subagent working, 1 background command running', { agents: 1, commands: 1, started: 2 }, 'Ran 2 subagents, 1 still running'],
    ['12 subagents working', { agents: 12, commands: 0, started: 0 }],
    ['1 background command running', { agents: 0, commands: 1, started: 0 }, 'Running a command'],
    ['3 tasks running', { tasks: 3, started: 2 }, 'Ran 2 subagents, ran 2 commands, 1 still running'],
    ['2 tasks running', { tasks: 2, started: 0 }, 'Running agent tests', 'Running the user agent check'],
    ['1 task running', { tasks: 1, started: 2 }, 'Running subagent', 'Ran a subagent, ran a command, 1 still running'],
  ]) assert.deepEqual(read(text, ...labels), expected, text)
  for (const text of ['1 task finished', 'Pondering']) assert.equal(read(text), undefined)
})
