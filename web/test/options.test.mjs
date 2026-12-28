import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const result = await build({
  stdin: { contents: `export * from './options'; export { shelves, portrait, photo } from './pictures'; export { WARDROBE } from '../../hooks/wardrobe'; export { paint } from '../../hooks/pixels'`, resolveDir: 'web/src', loader: 'ts' },
  tsconfig: 'web/tsconfig.json', platform: 'browser', format: 'esm', bundle: true, write: false,
})
const { keptFrom, createOptions, shelves, portrait, photo, WARDROBE, paint } =
  await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
const plain = keptFrom(null)
const bare = { him: {}, minis: [{}, {}, {}, {}, {}] }
/** The options of a page that is gone once the test is over. */
function open(t, changed = () => {}) {
  const page = new AbortController()
  t.after(() => page.abort())
  return createOptions(changed, page.signal)
}

test('takes only what there is to pick from whatever was kept', () => {
  assert.deepEqual(plain, { favourites: [], most: 5, movement: 'system', hasClock: false, chosen: {} })
  for (const kept of [undefined, 3, 'x', [], { everyone: 4, favourites: {}, most: 'all', movement: true, hasClock: 'on', chosen: [1] }]) {
    assert.deepEqual(keptFrom(kept), plain)
  }
  assert.deepEqual(keptFrom({ everyone: { him: { hat: '__proto__', clothes: 7 } } }), { ...plain, everyone: bare })
  const picked = { everyone: { him: { hat: 'santa' }, minis: [{}, { clothes: 'suit' }, {}, {}, {}] }, favourites: [], most: 0, movement: 'always', hasClock: true, chosen: { 'idle/*': false } }
  assert.deepEqual(keptFrom(JSON.parse(JSON.stringify(picked))), picked)
})

test('keeps what is picked, hears of other tabs, and does without storage', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 5, 1) })
  const kept = new Map()
  globalThis.window = new EventTarget()
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }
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
  assert.deepEqual(store.now(), { ...plain, everyone: bare, isUnpicked: true, inSeason: { 'idle/shiver': false } })
  globalThis.localStorage = { getItem() { throw new Error() }, setItem() { throw new Error() } }
  const without = open(t)
  without.change({ most: 1 })
  assert.equal(without.now().most, 1)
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
  globalThis.window = new EventTarget()
  const kept = new Map()
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }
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
  assert.equal(open(t).now().isUnpicked, false)
})

test('shivers only in winter, unless there is nothing else he may do', t => {
  globalThis.window = new EventTarget()
  globalThis.localStorage = { getItem: () => null, setItem() {} }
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
