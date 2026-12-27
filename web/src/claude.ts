import type { Signals, Step } from './activity'
import { visibleRect } from './placement.ts'

// Everything that depends on the markup of Claude.ai lives here.
const standardStop = '[aria-label="Stop response" i], [data-testid="stop-button"]'
const stopControl = standardStop + ', [data-testid="code-prompt-stop"], [data-testid="code-prompt-cancel"]'
const codeStopControl = '[aria-label="Stop" i], [aria-label="Stop generation" i], ' +
  '[aria-label="Stop generating" i], [aria-label="Stop task" i]'
const excludedContainer = '[hidden], [aria-hidden="true"], [inert], ' +
  '[contenteditable="true" i], [contenteditable=""], [contenteditable="plaintext-only" i]'

const composerRoot = '[data-cds="ChatComposer"], [data-perf-region="composer"]'
const codeInput = '[data-testid="code-prompt-input"]'
const knownInput = codeInput + ', [data-testid="chat-input"], [data-message-box]'
const editorSelector = 'textarea, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]'
const sendControl = 'button:is([aria-label="Send" i], [aria-label="Send message" i], [data-testid="code-prompt-send"], ' +
  standardStop + ')'
const hiddenEditor = '[hidden], [inert], [aria-hidden="true"], [role="search"]'

// A step in the transcript. Its label is a general one such as "Running a command", kept apart from any file name.
const stepRow = '[data-cds="TurnStatus"][data-tool-anchor]'
const busyLabel = 'busy|'
const steps: readonly (readonly [RegExp, Step])[] = [
  [/^(running|starting|launching|waiting)\b.*\b((sub-?)?agents?|workflows?)\b/i, 'team'],
  [/^(browsing|fetching)\b|^(searching|opening|reading)\b.*\b(web|websites?|web ?pages?|browser)\b/i, 'web'],
  [/^(editing|writing|creating)\b/i, 'code'],
  [/^(reading|searching|finding|listing|viewing)\b/i, 'read'],
  [/^running\b/i, 'command'],
]

// The line under a running turn: a timer, then slots such as "1.5K tokens" and "Thinking".
const workingLine = '[data-testid="code-working-line"]'
const workingSlot = workingLine + ' .epitaxy-status-slot'

// How far from a bare input its stop button can be, in pixels.
const nearby = 80

// Attributes that can change what the selectors match or what is visible.
export const observedAttributes = ['aria-label', 'aria-hidden', 'data-testid', 'contenteditable', 'class',
  'data-cds', 'data-perf-region', 'data-message-box', 'role', 'style', 'disabled', 'aria-disabled', 'hidden', 'inert',
  'data-state', 'data-morph-key', 'data-tool-anchor']

/**
 * He only belongs in a Claude Code session. The page for starting one already has a Claude of its own.
 * Moving between pages doesn't reload them, so this is checked each time.
 */
export const isSession = (): boolean => /^\/code\/session_/.test(location.pathname)

export function findComposer(): HTMLElement | null {
  // A second editor (for example, a document pane) must not displace the chat input.
  const candidates = new Set<HTMLElement>()
  let best = 0
  for (const editor of document.querySelectorAll<HTMLElement>(editorSelector)) {
    if (editor.closest(hiddenEditor)) continue
    const root = editor.closest<HTMLElement>(composerRoot)
    const legacy = editor.closest<HTMLElement>('[data-testid="chat-input"]')
    const known = editor.matches(knownInput) || !!legacy
    const fieldset = editor.closest<HTMLElement>('fieldset')
    const wrapper = fieldset ?? editor.closest<HTMLElement>('form, [role="form"]')
    const anchor = root ?? fieldset ?? (legacy !== editor ? legacy : null) ?? wrapper ?? editor
    let rank = 0
    if (root && known) rank = 4
    else if (root || known) rank = 3
    else if (wrapper?.querySelector(sendControl)) rank = 2
    else if (fieldset && editor.matches('.ProseMirror') && !editor.closest('dialog, [role="dialog"]')) rank = 1
    if (!rank || rank < best || !visibleRect(editor) || !visibleRect(anchor)) continue
    if (rank > best) candidates.clear()
    best = rank
    candidates.add(anchor)
  }
  return candidates.size === 1 ? [...candidates][0] : null
}

/** The nearest area around a bare input that has a stop button, without taking in another editor. */
function areaWithStop(input: HTMLElement, stop: string): HTMLElement {
  if (input.matches(composerRoot + ', fieldset, form, [role="form"]')) return input
  for (let area = input.parentElement; area && !area.matches('main, body'); area = area.parentElement) {
    for (const editor of area.querySelectorAll(editorSelector)) {
      if (!input.contains(editor) && !editor.closest(hiddenEditor)) return input
    }
    if (area.querySelector(stop)) return area
  }
  return input
}

/** The scene for a step's label, if he knows it. */
export const stepFor = (label: string): Step | undefined => steps.find(([pattern]) => pattern.test(label))?.[1]

/** The newest step, while it is running and its label is one he knows. */
function readStep(): Step | undefined {
  const row = [...document.querySelectorAll(stepRow)].at(-1)
  if (row?.getAttribute('data-state') !== 'busy') return undefined
  const key = row.querySelector(`[data-morph-key^="${busyLabel}"]`)?.getAttribute('data-morph-key')
  const label = key?.slice(busyLabel.length).trim() ?? ''
  return stepFor(label)
}

/** Whether a text change is in the working line. Its words can change without any element or attribute changing. */
export const inWorkingLine = (node: Node): boolean => !!node.parentElement?.closest(workingLine)

const readSlots = (): string[] =>
  Array.from(document.querySelectorAll(workingSlot), slot => slot.textContent?.trim() ?? '')

/**
 * For the diagnostic build: the state of every step, with its label unless it is done. A finished label sums up the
 * work, which says more about the project than about the step. The page's own status line counts only in its plain form.
 * Numbers in the working line are masked, or every token count would be a new entry.
 */
export function readStates(): string[][] {
  const states: string[][] = []
  for (const element of document.querySelectorAll('[data-cds="TurnStatus"] [data-morph-key]')) {
    const key = element.getAttribute('data-morph-key') ?? ''
    const split = key.indexOf('|')
    const state = key.slice(0, split)
    const label = key.slice(split + 1).trim()
    if (split > 0 && label) states.push(state === 'done' ? ['state', state] : ['step', state, label])
  }
  for (const text of readSlots()) {
    if (text) states.push(['working line', text.slice(0, 60).replace(/\d[\d.,]*[kmb]?\b/gi, '#')])
  }
  const status = document.querySelector('[data-testid="response-status-announcer"]')?.textContent?.trim() ?? ''
  if (/^Claude [a-z ]{1,40}$/.test(status)) states.push(['status', status])
  return states
}

export function readSignals(anchor: HTMLElement): Signals {
  const codeComposer = anchor.matches(codeInput) || anchor.querySelector(codeInput)
  const stop = `button:is(${codeComposer ? stopControl + ', ' + codeStopControl : stopControl})` +
    ':not(:disabled, [aria-disabled="true"])'
  const { top, bottom } = anchor.getBoundingClientRect()
  const controls = Array.from(areaWithStop(anchor, stop).querySelectorAll(stop)).filter(control => {
    if (control.closest(excludedContainer) || control.getClientRects().length === 0 ||
        control.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return false
    // Outside the anchor, only a button right beside it belongs to it.
    const rect = control.getBoundingClientRect()
    return anchor.contains(control) || (rect.bottom > top - nearby && rect.top < bottom + nearby)
  })

  // Only structural controls are sampled. Stream and completion are unverified.
  if (controls.length > 1) return { generating: false, reset: true }
  if (!controls.length) return { generating: false }
  const step = readStep() ?? (readSlots().some(text => /\bthinking\b/i.test(text)) ? 'thinking' : undefined)
  return step ? { generating: true, step } : { generating: true }
}
