// Only the diagnostic build includes this file.
// It keeps the outline of the few parts of the page he can't act out yet, with everything but common interface words masked.

const topics: Readonly<Record<string, RegExp>> = {
  failure: /\b(errors?|overloaded|limit reached|went wrong|response failed|((sub-?)?agents?|tasks?) (failed|stopped|cancell?ed|killed|interrupted))\b/i,
  // The page words these. They can be on a button, or say what Claude is waiting for.
  permission: /^((always )?allow( (once|always|for (this|the) [a-z]+|all [a-z]+))?|deny|don['’]t allow|reject|decline)$|\b(needs?|waiting for|requests?|asking for) (your )?(permission|approval)\b/i,
  question: /^(skip( questions?)?|submit( answers?)?|other|something else|type something( else)?\.?|chat about this)$|\b(needs?|waiting for) your (input|answers?|response|reply)\b|^claude (has|asked|is asking) (you )?(an? |\d+ )?questions?\b/i,
}
export const topicNames: readonly string[] = Object.keys(topics)

const words = new Set((`a an the and or of in on at to for by with from no not is are was be it its you your i
  agent agents subagent subagents sub task tasks command commands background shell shells workflow workflows step steps
  running run ran runs start started starting launch launched launching wait waiting working work thinking think
  compact compacting compacted compaction conversation context session message messages response responding reply
  connection connect connected connecting disconnected reconnect reconnecting reconnected offline online network lost
  error errors fail failed failing stop stopped stopping interrupted cancel canceled cancelled overloaded
  done finish finished complete completed success succeeded ended ending exit exited code
  usage limit limits reached hour hours hr minute minutes min second seconds sec day days week weekly daily resets reset
  pm am token tokens used left remaining try trying again retry retrying retries attempt later now soon
  claude something went wrong view show hide open close expand collapse details more less all output
  allow allowed always once deny denied permission permissions approval approve reject decline ask asked asking question questions
  answer answers skip submit other option options choose select selected input needs need wants this
  up out back continue resume paused pause queued pending busy active idle new`).split(/\s+/))

/** Keeps common interface words, and the shape of the rest. */
export const mask = (text: string): string => text
  .replace(/\d[\d.,:]*/g, '#')
  .replace(/[\p{L}\p{M}\p{N}_][\p{L}\p{M}\p{N}_'’-]*/gu, word => words.has(word.toLowerCase()) ? word : '…')
  .replace(/…(\s*…)+/g, '…')
  .replace(/\s+/g, ' ')
  .trim()

// What people and Claude write, and the lists of their work.
const contentSelector = 'aside, h1, h2, h3, pre, code, textarea, input, script, style, svg, canvas, .cm-editor, ' +
  '[data-cds="Prose"], [data-cds="UserMessage"], [data-testid="user-message"], [data-cds="MessageActions"], ' +
  '[data-cds="ChatComposerEditor"], [data-testid="side_pane"], [data-perf-region="side_pane"], [data-cds="side_pane"], button[aria-label^="Run in background" i], [data-composer-placeholder], [data-perf-region="header"], [data-busy-clawd-status]'
const container = '[data-cds="TurnStatus"], [data-cds="ChatComposerNotices"], [role="alert"], [role="dialog"]'
// The values of these come from the page's code.
const codeValues = /^(role|data-cds|data-state|data-testid|data-perf-region|data-turn-working|data-busy|aria-(hidden|live|busy|expanded))$/
const maxTries = 4
const maxLength = 4000

function describe(element: Element): string {
  const attributes: string[] = []
  for (const { name, value } of element.attributes) {
    if (name === 'class') {
      const kept = value.split(/\s+/).filter(token => /^(epitaxy|cds)-[a-z-]{1,40}$/.test(token))
      if (kept.length) attributes.push(`class="${kept.join(' ')}"`)
    } else if (/^(data-|aria-|role$|hidden$|inert$)/.test(name) && !/^data-(base-ui|dd)-|^data-(item-key|tool-anchor)$/.test(name)) {
      const isCode = codeValues.test(name) && /^[a-z][a-z_-]{0,40}$/i.test(value)
      const shown = isCode ? value : mask(value)
      // An id or a style with no words left in it says nothing.
      attributes.push(/[a-z]/i.test(shown) ? `${name}="${shown}"` : name)
    }
  }
  return [element.localName, ...attributes].join(' ')
}

export function outline(element: Element): string {
  if (element.matches(contentSelector)) return ''
  const inside = Array.from(element.childNodes, node =>
    node instanceof Element ? outline(node) : node.nodeType === Node.TEXT_NODE ? mask(node.nodeValue ?? '') : '').join('')
  return `<${describe(element)}>${inside}</${element.localName}>`
}

function around(element: Element): Element {
  const known = element.closest(container)
  if (known) return known
  let best = element
  for (let level = 0; level < 5; level++) {
    const parent = best.parentElement
    if (!parent || parent.matches('main, body') || outline(parent).length > 1200) break
    best = parent
  }
  return best
}

function place(element: Element): string {
  const names: string[] = []
  for (let up = element.parentElement; up; up = up.parentElement) {
    const name = up.getAttribute('data-testid') ?? up.getAttribute('data-perf-region') ?? up.getAttribute('data-cds')
    if (name && /^[a-z][a-z_-]{0,40}$/i.test(name)) names.unshift(name)
  }
  return names.join(' > ')
}

/**
 * Claude words the labels of its steps, so an "error" in one says nothing about the page. Only an agent's step that failed
 * does. A step can hold the buttons of a prompt, though. The working line is made like a step, but its words are the
 * page's own.
 */
function isOnlyWording(topic: string, element: Element, text: string): boolean {
  const step = element.closest('[data-cds="TurnStatus"], [data-cds="TurnStatusStep"]')
  if (!step || step.closest('[data-testid="code-working-line"]')) return false
  return topic === 'failure' || text.length > 30 || !element.closest('button')
}

/** Adds what it finds to `found`, which has a list for each topic. */
export function capture(found: Map<string, string[]>): void {
  const keep = (topic: string, element: Element) => {
    const kept = found.get(topic) ?? []
    if (kept.length >= maxTries) return
    const part = `in ${place(element) || 'page'}: ${outline(element)}`.slice(0, maxLength)
    if (!kept.includes(part)) found.set(topic, [...kept, part])
  }
  for (const label of document.querySelectorAll('[data-state="failed"] [data-morph-key^="failed|"]')) {
    if (/\b(sub-?)?agents?\b/i.test(label.getAttribute('data-morph-key') ?? '')) keep('failure', around(label))
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, node =>
    node instanceof Element && node.matches(contentSelector) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node instanceof Element ? node : node.parentElement
    const text = node instanceof Element ? node.getAttribute('aria-label') : node.nodeValue
    if (!element || !text || text.length > 200) continue
    for (const [topic, pattern] of Object.entries(topics)) {
      if ((found.get(topic)?.length ?? 0) < maxTries && pattern.test(text) && !isOnlyWording(topic, element, text)) keep(topic, around(element))
    }
  }
}
