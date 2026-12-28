import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const result = await build({
  stdin: { contents: `export * from './options'; export { shelves, portrait, photo } from './pictures'; export { WARDROBE } from '../../hooks/wardrobe'; export { paint } from '../../hooks/pixels'; export { createPlanner } from './planner'`, resolveDir: 'web/src', loader: 'ts' },
  tsconfig: 'web/tsconfig.json', platform: 'browser', format: 'esm', bundle: true, write: false,
})
const { keptFrom, createOptions, isMoving, movementFor, shelves, portrait, photo, WARDROBE, paint, createPlanner } =
  await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
const plain = keptFrom(null)
const bare = { him: {}, minis: [{}, {}, {}, {}, {}] }
/** A new browser with nothing kept in it, and what is kept from then on. */
function storage() {
  const kept = new Map()
  globalThis.window = new EventTarget()
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }
  return kept
}
/** The options of a page that is gone once the test is over. */
function open(t, changed = () => {}) {
  const page = new AbortController()
  t.after(() => page.abort())
  return createOptions(changed, page.signal)
}

test('takes only what there is to pick from whatever was kept', () => {
  assert.deepEqual(plain, { favourites: [], most: 5, movement: 'system', hasClock: false, chosen: {}, schedule: { entries: [], skipped: [] } })
  for (const kept of [undefined, 3, 'x', [], { everyone: 4, favourites: {}, most: 'all', movement: true, hasClock: 'on', chosen: [1], schedule: { entries: [{ id: 'x' }, 3], byHand: 1 } }]) {
    assert.deepEqual(keptFrom(kept), plain)
  }
  assert.deepEqual(keptFrom({ everyone: { him: { hat: '__proto__', clothes: 7 } } }), { ...plain, everyone: bare })
  const picked = { everyone: { him: { hat: 'santa' }, minis: [{}, { clothes: 'suit' }, {}, {}, {}] }, favourites: [], most: 0, movement: 'always', hasClock: true, chosen: { 'idle/*': false },
    schedule: { entries: [{ id: 'a', isOn: true, everyone: bare, from: 36, to: 44, days: [1, 2] }], skipped: [{ id: 'a', day: 20000 }] } }
  assert.deepEqual(keptFrom(JSON.parse(JSON.stringify(picked))), picked)
})

test('moves as the system says until something else is picked', () => {
  for (const isReduced of [false, true]) {
    assert.equal(isMoving(plain.movement, isReduced), !isReduced)
    for (const isOn of [false, true]) {
      const { movement } = keptFrom({ movement: movementFor(isOn, isReduced) })
      assert.equal(isMoving(movement, isReduced), isOn)
      assert.equal(movement === 'system', isOn !== isReduced)
    }
  }
})

test('keeps what is picked, hears of other tabs, and does without storage', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 5, 1) })
  const kept = storage()
  let changes = 0
  const store = open(t, () => changes++)
  store.change({ most: 1 })
  assert.equal(changes, 1)
  assert.deepEqual([...kept.keys()], ['busy-clawd-web'])
  assert.equal(open(t).now().most, 1)
  const tell = key => window.dispatchEvent(Object.assign(new Event('storage'), { key }))
  kept.set('busy-clawd-web', '{"most":0}')
  tell('something else')
  assert.equal(store.now().most, 1)
  tell('busy-clawd-web')
  assert.equal(store.now().most, 0)
  kept.set('busy-clawd-web', 'not json')
  tell(null)
  assert.deepEqual(store.now(), { ...plain, everyone: bare, inSeason: { 'idle/shiver': false } })
  globalThis.localStorage = { getItem() { throw new Error() }, setItem() { throw new Error() } }
  const without = open(t)
  without.change({ most: 1 })
  assert.equal(without.now().most, 1)
})

test('forgets everything that was picked', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 11, 10) })
  const kept = storage()
  const store = open(t)
  const [asItCame, before] = [JSON.stringify(store.now()), store.now().everyone.him.hat]
  assert.equal(before, 'santa')
  store.wear(() => ({ ...bare, him: { hat: 'pirate' } }))
  store.change({ favourites: [store.now().everyone], most: 0, movement: 'never', hasClock: true, chosen: { 'idle/*': false } })
  store.plan({ is: 'put', entry: { id: 'a', isOn: true, everyone: bare, from: 0, to: 48, days: [0, 1, 2, 3, 4, 5, 6] } })
  assert.ok(store.now().plan)
  store.reset()
  // That includes his hat for the season.
  assert.equal(JSON.stringify(store.now()), asItCame)
  assert.equal(JSON.stringify(open(t).now()), asItCame)
  assert.deepEqual(JSON.parse(kept.get('busy-clawd-web')), plain)
})

test('takes over what other tabs picked while the page was left', t => {
  const kept = storage()
  const store = open(t)
  store.change({ most: 1 })
  // It hears of nothing while it is away.
  kept.set('busy-clawd-web', JSON.stringify({ ...plain, most: 1, favourites: [{ ...bare, him: { hat: 'pirate' } }] }))
  const comeBack = persisted => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }))
  comeBack(true)
  store.change({ hasClock: true })
  const { favourites, hasClock } = JSON.parse(kept.get('busy-clawd-web'))
  assert.equal(favourites[0].him.hat, 'pirate')
  assert.equal(hasClock, true)
  // Without storage, what was picked here still counts.
  globalThis.localStorage = { getItem() { throw new Error() }, setItem() { throw new Error() } }
  store.change({ most: 0 })
  comeBack(true)
  assert.equal(store.now().most, 0)
})

test('has a picture of everything, and leaves his own drawing as it was', () => {
  const before = JSON.stringify(paint)
  const pictures = shelves.flatMap(({ kind, picture }) => kind.turns.map((_, which) => picture(which)))
  for (const [slot, things] of Object.entries(WARDROBE)) {
    for (const id of Object.keys(things)) for (const who of [0, 1]) pictures.push(portrait({ [slot]: id }, who, 'all', 2))
  }
  pictures.push(photo(bare, 1))
  for (const { parts } of pictures) {
    assert.ok(parts.length > 0)
    assert.ok(parts.every(([x, y, w, h]) => [x, y, w, h].every(Number.isFinite)))
  }
  assert.equal(JSON.stringify(paint), before)
})

test('has a Santa hat from the first to the 30th of December, until something is picked', t => {
  const kept = storage()
  const minute = 60_000
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 10, 30, 23, 59) })
  let changes = 0
  const store = open(t, () => changes++)
  const hat = () => store.now().everyone.him.hat
  assert.equal(hat(), undefined)
  t.mock.timers.tick(minute)
  assert.equal(hat(), 'santa')
  assert.equal(changes, 1)
  // It is nobody's choice, so it isn't kept with the others.
  store.change({ most: 1 })
  assert.equal(hat(), 'santa')
  assert.equal(JSON.parse(kept.get('busy-clawd-web')).everyone, undefined)
  t.mock.timers.setTime(new Date(2026, 11, 30, 23, 59).getTime())
  t.mock.timers.tick(0)
  assert.equal(hat(), 'santa')
  t.mock.timers.tick(minute)
  assert.equal(hat(), undefined)
  t.mock.timers.setTime(new Date(2027, 11, 5).getTime())
  t.mock.timers.tick(0)
  assert.equal(hat(), 'santa')
  store.change({ everyone: bare })
  assert.equal(hat(), undefined)
  assert.deepEqual(JSON.parse(kept.get('busy-clawd-web')).everyone, bare)
  assert.equal(open(t).now().everyone.him.hat, undefined)
})

test('shivers only in winter, unless there is nothing else he may do', t => {
  storage()
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 10, 30, 23, 59) })
  let changes = 0
  const store = open(t, () => changes++)
  const shivers = () => store.now().inSeason['idle/shiver'] !== false
  assert.equal(shivers(), false)
  t.mock.timers.tick(60_000)
  assert.equal(shivers(), true)
  for (const [date, isWinter] of [[new Date(2027, 1, 28, 12), true], [new Date(2027, 2, 1, 1), false], [new Date(2027, 6, 1), false], [new Date(2028, 0, 1), true]]) {
    t.mock.timers.setTime(date.getTime())
    t.mock.timers.tick(0)
    assert.equal(shivers(), isWinter, String(date))
  }
  t.mock.timers.setTime(new Date(2028, 6, 1).getTime())
  t.mock.timers.tick(0)
  // What is ticked stays as it is, and the menu shows that.
  assert.deepEqual(store.now().chosen, {})
  const only = { 'idle/*': false, 'idle/shiver': true }
  store.change({ chosen: only })
  assert.deepEqual(store.now().inSeason, only)
  store.change({ chosen: { ...only, 'idle/yawn': true } })
  assert.equal(shivers(), false)
})

/** A store that starts at this moment, and what the Schedule tab has for it. */
function scheduling(t, now) {
  const kept = storage()
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now })
  const heard = { changes: 0 }
  const store = open(t, () => heard.changes++)
  const planner = createPlanner(store, () => 'Something')
  const tab = () => planner.now(store.now())
  const press = (all, name) => all.find(one => one.label === name || one.name === name).press()
  const goTo = date => { t.mock.timers.setTime(date.getTime()); t.mock.timers.tick(0) }
  return { kept, heard, store, tab, press, goTo, hat: () => store.now().everyone.him.hat }
}

test('dresses them by the clock, and has them change back on time', t => {
  const { kept, heard, store, tab, press, hat } = scheduling(t, new Date(2026, 5, 10, 19, 59))
  store.wear(() => ({ ...bare, him: { hat: 'pirate' } }))
  press(tab().offers, 'Sleepover')
  assert.equal(hat(), 'pirate')
  assert.equal(tab().next, 'Next: Sleepover at 20:00')
  assert.equal(tab().rows[0].when, 'Every day, 20:00 to 06:00')
  heard.changes = 0
  t.mock.timers.tick(60_000)
  assert.equal(heard.changes, 1)
  assert.equal(hat(), 'nightcap')
  assert.equal(tab().lines[0].text, 'Sleepover until 06:00')
  // Another tab, or the page once it is reloaded, has the same.
  assert.equal(open(t).now().everyone.him.hat, 'nightcap')
  assert.equal(JSON.parse(kept.get('busy-clawd-web')).everyone.him.hat, 'pirate')
  // Nothing is drawn again while nothing changes.
  heard.changes = 0
  for (let i = 0; i < 180; i++) t.mock.timers.tick(60_000)
  assert.equal(heard.changes, 0)
  for (let i = 0; i < 7 * 60; i++) t.mock.timers.tick(60_000)
  assert.equal(hat(), 'pirate')
})

test('does not miss a change that comes while he looks at the clock', t => {
  const eight = new Date(2026, 5, 10, 20).getTime()
  const { store, hat } = scheduling(t, eight - 1)
  // It is just before eight the first time he looks, and eight right after that.
  const looks = [eight - 1]
  const clock = t.mock.method(Date, 'now', () => looks.shift() ?? eight)
  store.change({ schedule: { entries: [{ id: 'a', isOn: true, everyone: { ...bare, him: { hat: 'nightcap' } }, from: 40, to: 12, days: [0, 1, 2, 3, 4, 5, 6] }], skipped: [] } })
  clock.mock.restore()
  t.mock.timers.tick(5)
  assert.equal(hat(), 'nightcap')
})

test('can leave out what is scheduled for today, or be dressed by hand over it', t => {
  const { kept, store, tab, press, goTo, hat } = scheduling(t, new Date(2026, 5, 10, 21))
  press(tab().offers, 'Sleepover')
  assert.equal(tab().lines[0].act.press().startsWith('plan-unskip-'), true)
  assert.equal(hat(), undefined)
  assert.equal(tab().lines[0].text, 'Sleepover skipped for today')
  tab().lines[0].act.press()
  assert.equal(hat(), 'nightcap')
  // A single thing over it goes again with it.
  store.wear(now => ({ ...now, him: { ...now.him, hat: 'wizard' } }), true)
  assert.equal(hat(), 'wizard')
  assert.equal(tab().lines[0].text, 'Dressed by hand until 06:00')
  goTo(new Date(2026, 5, 11, 12))
  assert.equal(hat(), undefined)
  assert.equal(JSON.parse(kept.get('busy-clawd-web')).everyone, undefined)
  goTo(new Date(2026, 5, 11, 21))
  assert.equal(hat(), 'nightcap')
  // Everything at once is what was picked from then on.
  store.wear(() => ({ ...bare, him: { hat: 'crown' } }))
  assert.equal(hat(), 'crown')
  tab().lines[0].act.press()
  assert.equal(hat(), 'nightcap')
  goTo(new Date(2026, 5, 12, 12))
  assert.equal(hat(), 'crown')
})

test('adds, changes, switches, and removes what is scheduled', t => {
  const { store, tab, press, goTo, hat } = scheduling(t, new Date(2026, 5, 10, 21))
  tab().add.press()
  press(tab().looks.cards, 'Pirates')
  press(tab().form.which, 'Weekdays')
  press(tab().form.parts, 'Morning')
  tab().form.hours[0].dials[0].more.press()
  assert.equal(tab().form.when, 'Weekdays, 06:30 to 12:00')
  tab().form.save.press()
  assert.equal(tab().form, undefined)
  assert.equal(tab().next, 'Next: Pirates at 06:30')
  // Dates go before times of day.
  tab().add.press()
  press(tab().looks.cards, 'New Year')
  assert.equal(tab().form.when, '31 December to 1 January')
  press(tab().form.which, 'Every day')
  press(tab().form.which, 'Dates')
  tab().form.save.press()
  goTo(new Date(2026, 11, 31, 8))
  assert.equal(tab().lines[0].text, 'New Year until the end of tomorrow')
  assert.match(tab().overlap.text, /^Pirates is on now too, but dates go before times of day/)
  tab().rows[0].flip.press()
  assert.equal(tab().rows[0].isOn, false)
  assert.equal(hat(), 'pirate')
  tab().rows[1].change.press()
  press(tab().form.which, 'Some days')
  press(tab().form.weekdays, 'Thursday')
  tab().form.save.press()
  // The last of December is a Thursday.
  assert.equal(tab().rows[1].when, 'Mon, Tue, Wed, Fri, 06:30 to 12:00')
  assert.notEqual(hat(), 'pirate')
  for (const _ of [1, 2]) tab().rows[0].remove.press()
  assert.deepEqual(store.now().schedule.entries, [])
  assert.equal(tab().offers.length, 2)
  for (let i = 0; i < 12; i++) {
    tab().add.press()
    press(tab().looks.cards, 'Pirates')
    tab().form.save.press()
  }
  assert.equal(tab().add, undefined)
})
