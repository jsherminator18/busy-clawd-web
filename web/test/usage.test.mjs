import assert from 'node:assert/strict'
import test from 'node:test'
import { createUsage, resetFrom } from '../src/usage.ts'

const weekly = (percent, resets) => `Usage: Weekly · all models: ${percent}%, Resets ${resets}`
/** Monday the 28th of December 2026, in the afternoon. */
const now = new Date(2026, 11, 28, 15, 30).getTime()
const at = (...date) => new Date(...date).getTime()

test('finds when there is usage again in the label of the page', () => {
  for (const [resets, expected] of [
    ['Tue 5:00 AM', at(2026, 11, 29, 5)],
    ['Mon 5:00 PM', at(2026, 11, 28, 17)],
    ['Mon 5:00 AM', at(2027, 0, 4, 5)],
    ['Sunday 12:00 AM', at(2027, 0, 3)],
    ['Thu 12:15\u202fPM', at(2026, 11, 31, 12, 15)],
    ['Tue 17:05', at(2026, 11, 29, 17, 5)],
    ['at 6 PM', at(2026, 11, 28, 18)],
    ['2:10 AM', at(2026, 11, 29, 2, 10)],
    ['Jan 2 at 5:00 AM', at(2027, 0, 2, 5)],
    ['Fri, Jan 1, 5:00 AM', at(2027, 0, 1, 5)],
    ['in 2 hr 10 min', now + 130 * 60_000],
    ['in 45 minutes', now + 45 * 60_000],
    // It is only just over, and the page hasn't caught up.
    ['3:00 PM', at(2026, 11, 28, 15)],
    ['Mon 3:00 PM', at(2026, 11, 28, 15)],
  ]) assert.equal(resetFrom(weekly(100, resets), now), expected, resets)
  for (const label of [weekly(63, 'Tue 5:00 AM'), 'Usage: 100%', weekly(100, 'soon'), weekly(100, '5'), weekly(100, '25:00'), weekly(100, 'Tue 13:00 AM'), weekly(100, 'in a while'),
    'Usage: 100% of one, 20% of another, Resets Tue 5:00 AM']) assert.equal(resetFrom(label, now), undefined, label)
})

test('is over on time, whether or not the page has caught up', () => {
  const usage = createUsage()
  const label = weekly(100, 'Tue 5:00 AM')
  const until = at(2026, 11, 29, 5)
  assert.deepEqual(usage.update(weekly(63, 'Tue 5:00 AM'), now), { isOver: false })
  assert.deepEqual(usage.update(label, now), { until, isOver: false })
  assert.deepEqual(usage.update(label, until - 1), { until, isOver: false })
  assert.deepEqual(usage.update(label, until), { until, isOver: true })
  // It is still not next Tuesday, also if the button was gone for a moment.
  assert.deepEqual(usage.update(undefined, until + 5 * 3_600_000), { isOver: false })
  assert.deepEqual(usage.update(label, until + 5 * 3_600_000), { until, isOver: true })
  assert.deepEqual(usage.update(weekly(1, 'Tue 5:00 AM'), until + 6 * 3_600_000), { isOver: false })
  assert.equal(usage.update(label, until + 6 * 3_600_000).until, at(2027, 0, 5, 5))
  assert.deepEqual(usage.update('Usage: 100%', now), { isOver: false })
})

test('holds on to a moment that is only told in whole minutes', () => {
  const usage = createUsage()
  const { until } = usage.update(weekly(100, 'in 10 min'), now)
  assert.equal(usage.update(weekly(100, 'in 9 min'), now + 80_000).until, until)
  assert.notEqual(usage.update(weekly(100, 'in 30 min'), now + 90_000).until, until)
})
