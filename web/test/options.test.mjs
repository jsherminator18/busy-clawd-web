import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const result = await build({
  stdin: { contents: `export * from './options'; export { shelves, portrait, photo } from './pictures'; export { WARDROBE } from '../../hooks/wardrobe'; export { paint } from '../../hooks/pixels'`, resolveDir: 'web/src', loader: 'ts' },
  tsconfig: 'web/tsconfig.json', platform: 'browser', format: 'esm', bundle: true, write: false,
})
const { optionsFrom, createOptions, shelves, portrait, photo, WARDROBE, paint } =
  await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
const plain = optionsFrom(null)

test('takes only what there is to pick from whatever was kept', () => {
  assert.deepEqual(plain, { everyone: { him: {}, minis: [{}, {}, {}, {}, {}] }, favourites: [], most: 5, movement: 'system', chosen: {} })
  for (const kept of [undefined, 3, 'x', [], { everyone: 4, favourites: {}, most: 'all', movement: true, chosen: [1] }, { everyone: { him: { hat: '__proto__', clothes: 7 } } }]) {
    assert.deepEqual(optionsFrom(kept), plain)
  }
  const picked = { everyone: { him: { hat: 'santa' }, minis: [{}, { clothes: 'suit' }, {}, {}, {}] }, favourites: [], most: 0, movement: 'always', chosen: { 'idle/*': false } }
  assert.deepEqual(optionsFrom(JSON.parse(JSON.stringify(picked))), picked)
})

test('keeps what is picked, hears of other tabs, and does without storage', () => {
  const kept = new Map()
  globalThis.window = new EventTarget()
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }
  let changes = 0
  const store = createOptions(() => changes++, new AbortController().signal)
  store.change({ most: 1 })
  assert.equal(changes, 1)
  assert.deepEqual([...kept.keys()], ['busy-clawd-web'])
  assert.equal(createOptions(() => {}, new AbortController().signal).now().most, 1)
  const tell = key => window.dispatchEvent(Object.assign(new Event('storage'), { key }))
  kept.set('busy-clawd-web', '{"most":0}')
  tell('something else')
  assert.equal(store.now().most, 1)
  tell('busy-clawd-web')
  assert.equal(store.now().most, 0)
  kept.set('busy-clawd-web', 'not json')
  tell(null)
  assert.deepEqual(store.now(), plain)
  globalThis.localStorage = { getItem() { throw new Error() }, setItem() { throw new Error() } }
  const without = createOptions(() => {}, new AbortController().signal)
  without.change({ most: 1 })
  assert.equal(without.now().most, 1)
})

test('has a picture of everything, and leaves his own drawing as it was', () => {
  const before = JSON.stringify(paint)
  const pictures = shelves.flatMap(({ kind, picture }) => kind.turns.map((_, which) => picture(which)))
  for (const [slot, things] of Object.entries(WARDROBE)) {
    for (const id of Object.keys(things)) for (const who of [0, 1]) pictures.push(portrait({ [slot]: id }, who, 'all', 2))
  }
  pictures.push(photo(plain.everyone, 1))
  for (const { parts } of pictures) {
    assert.ok(parts.length > 0)
    assert.ok(parts.every(([x, y, w, h]) => [x, y, w, h].every(Number.isFinite)))
  }
  assert.equal(JSON.stringify(paint), before)
})
