import type { Signals } from './activity'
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

// How far from a bare input its stop button can be, in pixels.
const nearby = 80

// Attributes that can change what the selectors match or what is visible.
export const observedAttributes = ['aria-label', 'aria-hidden', 'data-testid', 'contenteditable', 'class',
  'data-cds', 'data-perf-region', 'data-message-box', 'role', 'style', 'disabled', 'aria-disabled', 'hidden', 'inert']

/** He only belongs in Claude Code. Moving between it and chat doesn't reload the page, so this is checked each time. */
export const isClaudeCode = (): boolean => /^\/code(\/|$)/.test(location.pathname)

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
  return controls.length > 1 ? { generating: false, reset: true } : { generating: controls.length === 1 }
}
