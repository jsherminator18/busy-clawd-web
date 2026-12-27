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
const knownInput = '[data-testid="code-prompt-input"], [data-testid="chat-input"], [data-message-box]'
const editorSelector = 'textarea, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]'
const sendControl = 'button:is([aria-label="Send" i], [aria-label="Send message" i], [data-testid="code-prompt-send"], ' +
  standardStop + ')'

// Attributes that can change what the selectors match or what is visible.
export const observedAttributes = ['aria-label', 'aria-hidden', 'data-testid', 'contenteditable', 'class',
  'data-cds', 'data-perf-region', 'data-message-box', 'role', 'style', 'disabled', 'aria-disabled', 'hidden', 'inert']

export function findComposer(): HTMLElement | null {
  // A second editor (for example, a document pane) must not displace the chat input.
  const candidates = new Set<HTMLElement>()
  let best = 0
  for (const editor of document.querySelectorAll<HTMLElement>(editorSelector)) {
    if (editor.closest('[hidden], [inert], [aria-hidden="true"], [role="search"]')) continue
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

export function readSignals(anchor: HTMLElement): Signals {
  const codeComposer = anchor.querySelector('[data-testid="code-prompt-input"]')
  const stop = codeComposer ? stopControl + ', ' + codeStopControl : stopControl
  const controls = Array.from(anchor.querySelectorAll(`button:is(${stop}):not(:disabled, [aria-disabled="true"])`))
    .filter(control =>
      !control.closest(excludedContainer) &&
      control.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false &&
      control.getClientRects().length > 0
    )

  // Only structural controls are sampled. Stream and completion are unverified.
  return controls.length > 1 ? { generating: false, reset: true } : { generating: controls.length === 1 }
}
