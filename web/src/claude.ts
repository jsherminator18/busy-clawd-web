import type { Ending, Notice, Sighting, Signals, Step } from './activity'
import { topOf, visibleRect } from './placement.ts'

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

// A step in the transcript. Its label is a general one such as "Running a command", or what Claude says a command is for.
const stepRow = '[data-cds="TurnStatus"][data-tool-anchor]'
const busyLabel = 'busy|'
const steps: readonly (readonly [RegExp, Step])[] = [
  [/^thinking\b/i, 'thinking'],
  [/^compacting\b/i, 'compact'],
  [/^needs your input$/i, 'waiting'],
  // Only the page's own words: Claude can call a command anything, such as "Running the agent tests".
  [/^(running|starting|launching|waiting for) (an? |\d+ )?((sub-?)?agents?|workflows?)(?=$|[,:])/i, 'team'],
  [/^(brows(e|ing)|fetch|fetching)\b|^(search|open|read)(ing)?\b.*\b(web|websites?|web ?pages?|browser)\b/i, 'web'],
  // The page can already say "Edited" while the step is still running.
  [/^(edit(ing|ed)?|writ(e|ing)|wrote|creat(e|ing|ed))\b/i, 'code'],
  [/^((read|search|find|list|view|load|check)(ing)?)\b/i, 'read'],
  [/^(report|message) from\b/i, 'read'],
  [/^(sending|messaging|replying|commenting)\b/i, 'message'],
  [/^running\b/i, 'command'],
]

// Housekeeping that shows nothing worth acting out. Any other step he doesn't know gets the terminal, as on the desktop.
const quiet = /^updating\b.*\b(to-?dos?|tasks?|plan)$|^(asking|waiting|stopping)$|^stopping task\b|\bstill running$/i
// Only a running command has this button, whatever Claude calls the command. It comes a moment after the step starts.
const commandButton = 'button[aria-label^="Run in background" i]'

// The line under a running turn: a timer, then slots such as "1.5K tokens" and "Thinking".
const workingLine = '[data-testid="code-working-line"]'
const workingSlot = workingLine + ' .epitaxy-status-slot'

// The page only keeps the rows near what is in view, and the working line is in the last one.
const transcript = '[data-testid="epitaxy-virtual-transcript"]'
const nearEnd = 200

// Says that Claude is responding, and then how that ended. It stays when the transcript is scrolled.
const announcer = '[data-testid="response-status-announcer"]'
/** The heading of the card above the message box that says what went wrong. It goes with the next message, or once it is dismissed. */
const errorHeadline = '[data-error-card-headline]'
const usageButton = 'button[aria-label^="Usage" i]'

// How far from a bare input its stop button can be, in pixels.
const nearby = 80

// Attributes that can change what the selectors match or what is visible.
export const observedAttributes = ['aria-label', 'aria-hidden', 'data-testid', 'contenteditable', 'class',
  'data-cds', 'data-perf-region', 'data-message-box', 'role', 'style', 'disabled', 'aria-disabled', 'hidden', 'inert',
  'data-state', 'data-morph-key', 'data-tool-anchor', 'data-turn-working']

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

/** What holds the message box and everything the page puts right above it, such as a notice about usage. */
export const composerColumn = (composer: Element): HTMLElement | null => composer.closest('[data-code-composer-column]')

/** Where he can stand without covering anything: on the message box, or on the highest of what is right above it. */
export function findGround(composer: HTMLElement): number {
  const column = composerColumn(composer)
  let top = composer.getBoundingClientRect().top
  for (let element: Element | null = composer; column && element && element !== column; element = element.parentElement) {
    for (let above = element.previousElementSibling; above; above = above.previousElementSibling) {
      top = Math.min(top, topOf(above))
    }
  }
  return top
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

/** The newest step, while it is running. */
function readStep(): Step | undefined {
  const row = [...document.querySelectorAll(stepRow)].at(-1)
  if (row?.getAttribute('data-state') !== 'busy') return undefined
  const key = row.querySelector(`[data-morph-key^="${busyLabel}"]`)?.getAttribute('data-morph-key')
  const label = key?.slice(busyLabel.length).trim() ?? ''
  const step = stepFor(label)
  if (step !== 'team' && row.querySelector(commandButton)) return 'command'
  return step ?? (label && !quiet.test(label) ? 'command' : undefined)
}

const readAnnouncement = (): string => document.querySelector(announcer)?.textContent?.trim() ?? ''

const isResponding = (): boolean => /\bis responding\b/i.test(readAnnouncement())

/** What the page says about how the last response ended, unless it says so in words he doesn't know. */
function readEnding(): Ending | undefined {
  const text = readAnnouncement()
  if (/\bfinished\b/i.test(text)) return 'done'
  return /\b(interrupted|stopped|cancell?ed|failed|errors?)\b/i.test(text) ? 'stopped' : undefined
}

/** Whether the last rows may be missing because an earlier part of the transcript is in view. */
export function isScrolledAway(): boolean {
  const scroller = document.querySelector(transcript)
  return !!scroller && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > nearEnd
}

/** What the usage button says: how full a window is, and when it starts over. `usage.ts` knows what to make of it. */
export const readUsage = (): string | undefined =>
  document.querySelector(usageButton)?.getAttribute('aria-label') ?? undefined

/** What the page says went wrong, and whether that is the connection. */
function readError(): Pick<Signals, 'hasError' | 'offline'> {
  const headline = document.querySelector(errorHeadline)
  if (!headline || headline.closest(excludedContainer)) return {}
  return { hasError: true, ...(/^connection lost\b/i.test(headline.textContent?.trim() ?? '') && { offline: true }) }
}

/** Whether a text change is in a line he reads. Its words can change without any element or attribute changing. */
export const inStatusText = (node: Node): boolean => !!node.parentElement?.closest(`${workingLine}, ${announcer}, ${errorHeadline}`)

const readSlots = (): string[] =>
  Array.from(document.querySelectorAll(workingSlot), slot => slot.textContent?.trim() ?? '')

/** While the conversation is compacted, the working line says so in place of a step, and there may be no stop button. */
const isCompacting = (): boolean =>
  stepFor(document.querySelector(`${workingLine} [data-state="busy"] [data-morph-key^="${busyLabel}"]`)
    ?.getAttribute('data-morph-key')?.slice(busyLabel.length) ?? '') === 'compact'

/**
 * While Claude waits for an answer, the working line is blocked. With an earlier part of the transcript in view, a button
 * says so instead.
 */
const isWaiting = (): boolean =>
  !!document.querySelector(`${workingLine} [data-state="blocked"], button[aria-label^="Needs your input" i]`)

const countOf = (text: string, pattern: RegExp): number => {
  const found = pattern.exec(text)
  return found ? Number.parseInt(found[1] ?? '', 10) || 1 : 0
}

/** Who else is at work, if the working line says so. While Claude works, it can be as short as "3 tasks running". */
export function readCrew(): Sighting | undefined {
  const text = readSlots().filter(slot => /\b((sub-?)?agents?|commands?|tasks?) (working|running)\b/i.test(slot)).at(-1)
  if (text === undefined) return undefined
  const started = Array.from(document.querySelectorAll(`${stepRow}[data-state="busy"] [data-morph-key^="${busyLabel}"]`),
    label => countOf(label.getAttribute('data-morph-key') ?? '', /\b(?:ran|running) (an? |\d+ )?(?:sub-?)?agents?(?=$|[,:])/i))
    .reduce((sum, count) => sum + count, 0)
  const tasks = countOf(text, /\b(\d+) tasks? running\b/i)
  return tasks ? { tasks, started } : {
    started,
    agents: countOf(text, /\b(\d+) (?:sub-?)?agents? (?:working|running)\b/i),
    commands: countOf(text, /\b(\d+) (?:background )?commands? running\b/i),
  }
}

/** The latest row about a command that ran in the background, such as "Background command failed". */
export function readNotice(): Notice | undefined {
  const row = Array.from(document.querySelectorAll('[data-testid="task-row-open"] [data-morph-key]'))
    .filter(label => /^background command\b/i.test(label.textContent?.trim() ?? '')).at(-1)
  if (!row) return undefined
  const how = /\b(failed|stopped)\b/i.exec(row.textContent ?? '')?.[1].toLowerCase()
  return how === 'failed' || how === 'stopped' ? { row, how } : { row }
}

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
  const status = readAnnouncement()
  if (/^Claude(['’]s)? [a-z ]{1,60}\.?$/.test(status)) states.push(['status', status])
  return states
}

/** For the diagnostic build: what Claude calls the commands that are running. */
export const readCommandNames = (): string[] =>
  Array.from(document.querySelectorAll(`${stepRow}:has(${commandButton}) [data-morph-key^="${busyLabel}"]`),
    element => (element.getAttribute('data-morph-key') ?? '').slice(busyLabel.length).trim())
    .filter(label => label && !/^running (a|\d+) commands?$/i.test(label))

/** Whether a click is on a button that stops Claude. */
export const isStopControl = (target: EventTarget | null): boolean =>
  target instanceof Element && !!target.closest(`button:is(${stopControl}, ${codeStopControl})`)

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

  if (controls.length > 1) return { generating: false, reset: true }
  if (codeComposer && isWaiting()) return { generating: true, step: 'waiting' }
  if (codeComposer && isCompacting()) return { generating: true, step: 'compact' }
  // The stop button can make way for the send button while a message is being typed, but the working line stays.
  if (!controls.length && !(codeComposer &&
      (document.querySelector(workingLine + '[data-turn-working="true"]') || (isResponding() && isScrolledAway())))) {
    return { generating: false, ending: readEnding(), ...readError() }
  }
  const step = readStep() ?? (readSlots().some(text => /\bthinking\b/i.test(text)) ? 'thinking' : undefined)
  return step ? { generating: true, step } : { generating: true }
}
