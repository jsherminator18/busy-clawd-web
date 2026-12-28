const minute = 60_000
const hour = 60 * minute
const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** Two readings of the same moment may differ by this much, as one says how long it takes in whole minutes. */
const same = 1.5 * minute
/** A label can stay for a while after its time has come. For this long that isn't taken for the next such time. */
const stays = hour
/** After this long the same label is about another time, such as 3 PM a day later. */
const repeats = 12 * hour

const isFull = (label: string) => /\b100%/.test(label)

/**
 * When a full window starts over, if its label says so in a way he knows, such as "Usage: Weekly · all models: 100%, Resets Tue
 * 5:00 AM". It gives no year, and mostly no date, so it is the first such moment from now on.
 */
export function resetFrom(label: string, now: number): number | undefined {
  const says = /\b100%[^%]*?\bresets?\s+(.+)$/i.exec(label)?.[1]
  if (!says) return undefined
  const [wait, inDays = 0, inHours = 0, inMinutes = 0] =
    /^in\s+(?:(\d+)\s*d[a-z]*)?[\s,]*(?:(\d+)\s*h[a-z]*)?[\s,]*(?:(\d+)\s*m[a-z]*)?/i.exec(says) ?? []
  if (wait) {
    const ms = Number(inDays) * 24 * hour + Number(inHours) * hour + Number(inMinutes) * minute
    return ms > 0 ? now + ms : undefined
  }
  const time = /^(?:on\s+)?(?:(sun|mon|tue|wed|thu|fri|sat)[a-z]*,?\s+)?(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s+)?(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(says)
  if (!time) return undefined
  const [, day, month, date, hours, minutes, half] = time
  // A bare number could be anything.
  if (minutes === undefined && half === undefined) return undefined
  if (Number(hours) > (half ? 12 : 23) || Number(minutes ?? 0) > 59) return undefined
  const at = new Date(now)
  at.setHours(half ? Number(hours) % 12 + (/pm/i.test(half) ? 12 : 0) : Number(hours), Number(minutes ?? 0), 0, 0)
  const isPast = () => at.getTime() <= now - stays
  if (month) {
    at.setMonth(months.indexOf(month.toLowerCase()), Number(date))
    if (isPast()) at.setFullYear(at.getFullYear() + 1)
  } else if (day) {
    at.setDate(at.getDate() + (days.indexOf(day.toLowerCase()) - at.getDay() + 7) % 7)
    if (isPast()) at.setDate(at.getDate() + 7)
  } else if (isPast()) {
    at.setDate(at.getDate() + 1)
  }
  return at.getTime()
}

/** Keeps track of when there is usage again. */
export function createUsage() {
  let known: string | undefined
  let until: number | undefined

  return {
    /** It is `spent` while the window is full, but not once its time has come, whether or not the page has caught up with that. */
    update(label: string | undefined, now: number): { spent: boolean; until?: number } {
      // The button can be gone for a moment.
      if (label === undefined) return { spent: false }
      if (!isFull(label)) {
        known = until = undefined
        return { spent: false }
      }
      if (label !== known || (until !== undefined && now >= until + repeats)) {
        known = label
        const next = resetFrom(label, now)
        if (next === undefined || until === undefined || Math.abs(next - until) > same) until = next
      }
      return until === undefined ? { spent: true } : { spent: now < until, until }
    },
  }
}
