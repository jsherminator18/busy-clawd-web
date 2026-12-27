import type { Signals } from './activity'

const stopControl = '[aria-label="Stop response" i], [data-testid="stop-button"], ' +
  '[data-testid="code-prompt-stop"], [data-testid="code-prompt-cancel"]'
const codeStopControl = '[aria-label="Stop" i], [aria-label="Stop generation" i], ' +
  '[aria-label="Stop generating" i], [aria-label="Stop task" i]'
const excludedContainer = '[hidden], [aria-hidden="true"], [inert], ' +
  '[contenteditable="true" i], [contenteditable=""], [contenteditable="plaintext-only" i]'

export function readSignals(anchor: HTMLElement): Signals {
  if (!anchor.isConnected) return { generating: false, reset: true }

  const codeComposer = anchor.querySelector('[data-testid="code-prompt-input"]')
  const stop = codeComposer ? stopControl + ', ' + codeStopControl : stopControl
  const window = anchor.ownerDocument.defaultView
  const controls = Array.from(anchor.querySelectorAll(`button:is(${stop}):not(:disabled, [aria-disabled="true"])`))
    .filter(control =>
      !control.closest(excludedContainer) &&
      control.checkVisibility?.({ opacityProperty: true }) !== false &&
      control.getClientRects().length > 0 &&
      window?.getComputedStyle(control).visibility === 'visible'
    )

  // Only structural controls are sampled. Stream and completion are unverified.
  return controls.length > 1 ? { generating: false, reset: true } : { generating: controls.length === 1 }
}
