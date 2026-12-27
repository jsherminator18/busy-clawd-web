export type Activity = 'idle' | 'working' | 'replying' | 'done'

const stopSelector = 'button:is([aria-label="Stop response" i], [data-testid="stop-button"]):not(:disabled, [aria-disabled="true"])'

export function readActivity(anchor: HTMLElement): Activity {
  if (!anchor.isConnected) return 'idle'

  const window = anchor.ownerDocument.defaultView
  const controls = Array.from(anchor.querySelectorAll(stopSelector)).filter(control =>
    !control.closest('[hidden], [aria-hidden="true"], [inert]') &&
    control.getClientRects().length > 0 &&
    window?.getComputedStyle(control).visibility === 'visible'
  )

  // The stop control signals generation. Its removal alone cannot establish success.
  return controls.length === 1 ? 'working' : 'idle'
}
