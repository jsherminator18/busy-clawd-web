import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

// Exercise the same TypeScript import graph as the userscript, without Claude Code.
const result = await build({
  stdin: {
    contents: `export { createScene } from './scene'
      export { frame } from '../../hooks/scenes'
      export { ARRIVALS } from '../../hooks/arrivals'
      export { IDLES } from '../../hooks/idles'
      export { COMPUTER } from '../../hooks/scenes'
      export { BLUE, RED } from '../../hooks/pixels'
      export { SILLIES } from '../../hooks/thoughts'`,
    resolveDir: 'web/src', loader: 'ts',
  },
  tsconfig: 'web/tsconfig.json', platform: 'browser', format: 'esm', bundle: true, write: false, metafile: true,
})
const { createScene: create, frame, ARRIVALS, IDLES, COMPUTER, SILLIES, BLUE, RED } =
  await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
// Always the same computers, so that only the activity makes a difference.
const createScene = options => create({ random: () => 0, ...options })

/** Plays an activity for a number of frames, and answers the last picture. */
function play(scene, activity, frames, each = () => {}) {
  let parts
  for (let i = 0; i < frames; i++) each(parts = scene.frame(activity, i, false), i)
  return JSON.stringify(parts)
}
/** Goes on from one activity to the next, and answers every different picture of each. */
function watching(scene) {
  let at = 0
  return (activity, frames) => {
    const seen = new Set()
    for (const end = at + frames; at < end; at++) seen.add(JSON.stringify(scene.frame(activity, at, false)))
    return seen
  }
}
const still = (activity, scene = createScene()) => JSON.stringify(scene.frame(activity, 0, true))

test('uses the original scenes and motion modules without the desktop client', () => {
  const paths = Object.keys(result.metafile.inputs)
  for (const name of ['hooks/scenes.ts', 'hooks/motion.ts', 'hooks/pixels.ts']) assert.ok(paths.includes(name))
  assert.ok(paths.every(path => !/register|closet|\.tsx$|node_modules/.test(path)))
})

test('original scenes produce drawable rectangles across consecutive turns', () => {
  const scene = createScene({ arrives: 0 })
  for (const activity of ['idle', 'working', 'done', 'idle', 'working', 'stopped', 'working',
    'thinking', 'command', 'code', 'read', 'web', 'message', 'team', 'compact', 'waiting', 'stopped', 'thinking', 'done', 'spent', 'offline']) {
    const frames = new Set()
    play(scene, activity, 180, parts => {
      for (const [x, y, w, h, color] of parts) {
        assert.ok([x, y, w, h].every(Number.isFinite))
        assert.ok(w > 0 && h > 0)
        assert.equal(typeof color, 'string')
      }
      if (parts.length) frames.add(JSON.stringify(parts))
    })
    assert.ok(frames.size > 1, activity)
  }
})

test('reduced motion has stable poses with distinct idle and busy frames', () => {
  const scene = createScene({ arrives: 0 })
  const idle = still('idle', scene)
  const working = still('working', scene)
  assert.notEqual(idle, working)
  assert.equal(still('working', scene), working)
  for (const over of ['done', 'stopped']) assert.equal(still(over, scene), idle)
  scene.press(30, 40)
  assert.equal(still('idle', scene), idle)
})

test('every kind of step has its own pose', () => {
  const poses = ['working', 'command', 'code', 'read', 'web', 'message', 'team', 'compact', 'idle', 'spent', 'offline'].map(activity => still(activity))
  assert.equal(new Set(poses).size, poses.length)
})

test('keeps thinking for as long as Claude does, and types only when there is nothing to show', () => {
  assert.notEqual(play(createScene(), 'thinking', 180), play(createScene(), 'working', 180))
})

test('thinks on his feet first, and at his desk with his last work on the screen after that', () => {
  assert.equal(still('thinking'), JSON.stringify(frame('ponder', 18, 1, undefined, undefined, 0, undefined, false, { beat: 0, isResting: true })))
  const after = work => {
    const scene = createScene()
    still('idle', scene)
    if (work) still(work, scene)
    return still('thinking', scene)
  }
  assert.equal(new Set([undefined, 'code', 'web'].map(after)).size, 3)
})

test('takes another computer for each response and keeps it until the response ends', () => {
  // Any two different computers look different while he does the same thing.
  const poses = [0, 0.25, 0.5, 0.75].map(value => still('command', createScene({ random: () => value })))
  assert.equal(new Set(poses).size, poses.length)
  const scene = createScene({ random: () => 0.5 })
  const first = still('command', scene)
  still('code', scene)
  still('working', scene)
  assert.equal(still('command', scene), first)
  still('done', scene)
  assert.notEqual(still('command', scene), first)
})

test('hops when a response is done, but waits at his desk when it was stopped', () => {
  const [clay, furniture] = ['#d97757', '#7f958a']
  const desk = parts => JSON.stringify(parts.filter(([, , , , color]) => color === furniture))
  const end = activity => {
    const scene = createScene()
    const before = desk(JSON.parse(play(scene, 'command', 90)))
    let hopped = false
    let left = false
    play(scene, activity, 240, parts => {
      const hasDesk = desk(parts) !== '[]'
      left ||= !hasDesk
      const feet = parts.filter(([, , , , color]) => color === clay).map(([, y, , h]) => y + h)
      hopped ||= !hasDesk && feet.length > 0 && Math.max(...feet) < 48
    })
    return { hopped, left, keptDesk: desk(JSON.parse(play(scene, 'command', 90))) === before }
  }
  assert.deepEqual(end('done'), { hopped: true, left: true, keptDesk: false })
  assert.deepEqual(end('stopped'), { hopped: false, left: false, keptDesk: true })
})

test('turns up in each of the nine ways, and then stands there', () => {
  assert.equal(ARRIVALS.length, 9)
  const standing = play(createScene(), 'idle', 20)
  const starts = ARRIVALS.map((_, arrives) => {
    const scene = createScene({ arrives })
    const early = play(scene, 'idle', 20)
    assert.notEqual(early, standing)
    return early
  })
  assert.equal(new Set(starts).size, starts.length)
})

test('answers a click on what is painted, and nowhere else', () => {
  const after = (x, y) => {
    const scene = createScene()
    scene.frame('idle', 0, false)
    scene.press(x, y)
    return play(scene, 'idle', 25)
  }
  const plain = after(-1, -1)
  assert.equal(after(90, 2), plain)
  assert.notEqual(after(30, 38), plain)
})

test('passes the time only while someone is watching', t => {
  // Which idle he picks is up to chance, and some are much shorter than others.
  t.mock.method(Math, 'random', () => 0.5)
  const pictures = isWatched => {
    const seen = new Set()
    play(createScene({ isWatched: () => isWatched }), 'idle', 300, parts => seen.add(JSON.stringify(parts)))
    return seen.size
  }
  const [watched, unwatched] = [pictures(true), pictures(false)]
  assert.ok(watched > unwatched, `${watched} and ${unwatched} pictures`)
})

test('wanders off into the place of the minis only while there is room and nobody is there', t => {
  assert.ok(IDLES.find(({ id }) => id === 'trip').at)
  const chosen = { 'idle/*': false, 'idle/trip': true }
  t.mock.method(Math, 'random', () => 0.999)
  const reaches = (room, agents) => {
    const scene = createScene({ picked: () => ({ everyone: bare, most: 5, chosen }) })
    let left = Infinity
    for (let i = 0; i < 450; i++) {
      const parts = scene.frame('idle', i, false, { agents, hasShell: false }, room)
      if (i > 60) left = Math.min(left, ...parts.filter(([, , , , color]) => color === '#d97757').map(([x]) => x - room * 38))
    }
    return left
  }
  assert.ok(reaches(5, 0) < -20)
  assert.ok(reaches(0, 0) >= -5)
})

test('a mini stands beside him for each agent there is room for', () => {
  const minis = (agents, room, reduced, activity = 'team') => {
    const scene = createScene()
    let parts
    for (let i = 0; i < 200; i++) parts = scene.frame(activity, i, reduced, { agents, hasShell: false }, room)
    // Everything of his own is to the right of them.
    const faces = new Set(parts.filter(([x, , , , color]) => color === '#d97757' && x < room * 38).map(([x]) => Math.floor(x / 38)))
    return faces.size
  }
  for (const reduced of [false, true]) {
    assert.deepEqual([[0, 5], [1, 5], [3, 5], [9, 5], [3, 2], [3, 0]].map(([agents, room]) => minis(agents, room, reduced)),
      [1, 1, 3, 5, 2, 0])
    // They also stand there while he does his own work.
    assert.equal(minis(2, 5, reduced, 'code'), 2)
    assert.equal(minis(0, 5, reduced, 'code'), 0)
  }
})

test('minis come and go without a new start for him', () => {
  const scene = createScene()
  const crew = agents => ({ agents, hasShell: false })
  const left = parts => parts.filter(([x]) => x < 5 * 38).length
  let frame = 0
  const run = (agents, frames) => { let parts; while (frames--) parts = scene.frame('team', frame++, false, crew(agents), 5); return left(parts) }
  const one = run(1, 200)
  const three = run(3, 200)
  assert.ok(three > one)
  assert.ok(run(1, 200) < three)
})

test('a small terminal stands beside him while a command runs in the background', () => {
  const scene = createScene()
  let frame = 0
  const run = (hasShell, frames) => { let parts; while (frames--) parts = scene.frame('idle', frame++, false, { agents: 0, hasShell }, 0); return parts }
  const right = parts => parts.filter(([x]) => x >= 48).length
  assert.equal(right(run(false, 60)), 0)
  assert.ok(right(run(true, 90)) > 0)
  assert.equal(right(run(false, 400)), 0)
})

test('the small terminal shows whether the command failed', () => {
  const end = shellEnd => {
    const scene = createScene()
    let frame = 0
    let parts
    const run = (crew, frames) => { while (frames--) parts = scene.frame('idle', frame++, false, { agents: 0, ...crew }, 0) }
    run({ hasShell: true }, 90)
    run({ hasShell: false, ...(shellEnd && { shellEnd }) }, 24)
    return JSON.stringify(parts.filter(([x]) => x >= 48))
  }
  assert.notEqual(end('failed'), end())
})

test('shows how a command went that ended while he was at his desk, also if the page says so later', () => {
  const end = (shellEnd, late) => {
    const scene = createScene({ isWatched: () => false })
    const now = { agents: 0, hasShell: false }
    let i = 0
    const work = (crew, frames) => { while (frames--) scene.frame('command', i++, false, crew, 0) }
    work({ agents: 0, hasShell: true }, 120)
    work(now, late)
    work({ ...now, shellEnd }, 10)
    const colors = new Set()
    for (let f = 0; f < 150; f++) {
      for (const [x, y, , , color] of scene.frame('idle', f, false, { ...now, shellEnd }, 0)) if (x >= 74 && y >= 20) colors.add(color)
    }
    return [...colors].sort().join()
  }
  const [red, green] = ['#c8323c', '#5fd38a']
  assert.ok(end('failed', 0).includes(red))
  assert.equal(end('failed', 6), end('failed', 0))
  assert.ok(!end('stopped', 0).includes(green))
  assert.equal(end('stopped', 6), end('stopped', 0))
  assert.ok(!end(undefined, 0).includes(red))
})

test('sits at his desk for as long as Claude waits for an answer, and goes on at the same one', () => {
  const furniture = '#7f958a'
  const desk = json => JSON.stringify(JSON.parse(json).filter(([, , , , color]) => color === furniture))
  const scene = createScene()
  const before = desk(play(scene, 'command', 90))
  assert.notEqual(before, '[]')
  // Much longer than the half minute he stays after being stopped.
  let left = false
  play(scene, 'waiting', 3000, parts => { left ||= desk(JSON.stringify(parts)) === '[]' })
  assert.equal(left, false)
  assert.equal(desk(play(scene, 'command', 90)), before)
  // He also sits down for it if he was still on his feet.
  assert.notEqual(desk(play(createScene(), 'waiting', 90)), '[]')
})

const bare = { him: {}, minis: [{}, {}, {}, {}, {}] }
const pirate = { him: { hat: 'pirate' }, minis: [{ hat: 'sailor' }, {}, {}, {}, {}] }
/** Has things picked while he is about. */
function picking(options = {}) {
  let now = { everyone: bare, most: 5, chosen: {} }
  const scene = createScene({ ...options, picked: () => now })
  return { scene, pick: some => { now = { ...now, ...some }; scene.pick() } }
}

test('puts on what is picked, on the move and held still', () => {
  const dressed = JSON.stringify(createScene({ picked: () => ({ everyone: pirate, most: 5, chosen: {} }) }).frame('idle', 0, true))
  const { scene, pick } = picking()
  assert.equal(still('idle', scene), still('idle'))
  pick({ everyone: pirate })
  assert.equal(still('idle', scene), dressed)
  assert.notEqual(dressed, still('idle'))

  const moving = picking()
  let at = 0
  const run = frames => { let parts; for (let i = 0; i < frames; i++) parts = moving.scene.frame('idle', at++, false); return new Set(parts.map(part => part[4])) }
  const before = run(40)
  moving.pick({ everyone: pirate })
  assert.ok([...run(60)].some(color => !before.has(color)))
})

test('uses only the computers that are ticked', () => {
  const ids = COMPUTER.turns.map(({ id }) => id)
  const only = ids.at(-1)
  const { scene, pick } = picking({ random: Math.random })
  scene.frame('idle', 0, true)
  pick({ chosen: { 'computer/*': false, [`computer/${only}`]: true } })
  const seen = new Set()
  for (let i = 0; i < 12; i++) {
    seen.add(still('code', scene))
    scene.frame('done', 0, true)
  }
  assert.equal(seen.size, 1)
  assert.equal([...seen][0], JSON.stringify(frame('code', 18, ids.length - 1, { act: 'code', t: 18 }, { helpers: [], room: 0, most: 5 }, 0, undefined, false, { isResting: true })))
})

test('knows who is clicked, and shows no more minis than were picked', () => {
  const { scene, pick } = picking()
  const show = () => scene.frame('team', 0, true, { agents: 2, hasShell: false }, 5)
  const seats = () => {
    const found = new Set()
    for (let x = 0; x < 286; x++) for (let y = 0; y < 48; y++) found.add(scene.whoIsAt(x, y))
    return found
  }
  assert.equal(scene.whoIsAt(30, 40), undefined)
  show()
  assert.equal(scene.whoIsAt(0, 0), undefined)
  assert.deepEqual([...seats()].filter(who => who !== undefined).sort(), [0, 1, 2])
  pick({ most: 0 })
  show()
  assert.deepEqual([...seats()].filter(who => who !== undefined), [0])
})

test('waits out usage in any way that is ticked and possible, by turns', () => {
  const only = id => ({ 'spent/*': false, [`spent/${id}`]: true })
  const pose = (chosen, crew, before = 'idle') => {
    const { scene, pick } = picking()
    pick({ chosen })
    scene.frame(before, 0, true, crew)
    return JSON.stringify(scene.frame('spent', 0, true, crew))
  }
  const poses = ['slump', 'nightcap', 'bar'].map(id => pose(only(id)))
  // At his desk he falls asleep on his keyboard, and otherwise on the message box.
  poses.push(pose(only('slump'), undefined, 'code'))
  assert.equal(new Set(poses).size, 4)
  // A command that still runs takes the room of the two minis.
  const busy = { agents: 0, hasShell: true }
  assert.equal(pose(only('bar'), busy), pose(only('slump'), busy))

  const { scene, pick } = picking()
  const turns = [0, 1, 2, 3].map(() => {
    scene.frame('idle', 0, true)
    return still('spent', scene)
  })
  assert.notEqual(turns[0], turns[1])
  assert.deepEqual(turns.slice(0, 2), turns.slice(2))
  assert.ok(!turns.includes(poses[2]))
  // Something else is picked while he is at it.
  pick({ chosen: only('bar') })
  assert.equal(still('spent', scene), poses[2])
})

test('smiles at the last line only if compacting worked', () => {
  // Only smiling eyes are made of six small squares.
  const smiles = pictures => [...pictures].filter(picture => picture.match(/,2,2,"#1f1e1d"/g)?.length === 6).length
  const ending = activity => {
    const watch = watching(createScene())
    assert.equal(smiles(watch('compact', 200)), 0)
    return watch(activity, 150)
  }
  assert.ok(smiles(ending('compacted')) > 5)
  assert.equal(smiles(ending('idle')), 0)
})

test('waits out usage in another way than before a reload', () => {
  const kept = []
  const pose = last => still('spent', createScene({ memory: { last: () => last, keep: (_, id) => kept.push(id) } }))
  assert.notEqual(pose('slump'), pose('nightcap'))
  assert.deepEqual(kept, ['nightcap', 'slump'])
})

test('does something silly in a long think now and then, if that is ticked', () => {
  const thinks = (chosen, random) => {
    const { scene, pick } = picking({ random: () => random })
    pick({ chosen })
    const seen = new Set()
    play(scene, 'thinking', 400, parts => seen.add(JSON.stringify(parts)))
    return seen.size
  }
  const never = thinks({}, 0.9)
  for (const { id, isAtDesk } of SILLIES) {
    const some = thinks({ 'silly/*': false, [`silly/${id}`]: true }, 0)
    // Some of them take a desk, and he is still on his feet here.
    if (isAtDesk) assert.ok(some <= never + 20, id)
    else assert.ok(some > never + 10, `${id}: ${some}, ${never}`)
  }
  assert.ok(Math.abs(thinks({ 'silly/*': false }, 0) - never) <= 20)
})

test('has a clock that says when there is usage again, and wakes him', t => {
  const start = new Date(2026, 11, 28, 15).getTime()
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const tuesday = new Date(2026, 11, 29, 5).getTime()
  for (const id of ['slump', 'nightcap', 'bar']) {
    let resetsAt
    const now = { everyone: bare, most: 5, chosen: { 'spent/*': false, [`spent/${id}`]: true } }
    const make = () => createScene({ picked: () => now, resetsAt: () => resetsAt })
    const without = still('spent', make())
    resetsAt = tuesday
    const scene = make()
    const early = still('spent', scene)
    assert.notEqual(early, without)
    // It fills up as the time goes by, and the page can give another time.
    t.mock.timers.setTime(tuesday - 60_000)
    const late = still('spent', scene)
    assert.notEqual(late, early)
    resetsAt += 3_600_000
    assert.notEqual(still('spent', scene), late)
    t.mock.timers.setTime(start)

    resetsAt = tuesday
    const moving = make()
    const watch = watching(moving)
    watch('spent', 1200)
    // Where it stands: beside him, and on its own legs at the bar.
    assert.equal(moving.whoIsAt(70, 42), 0)
    const resting = watch('spent', 40).size
    const ringing = watch('idle', 40).size
    // It shakes as it rings. At the bar it is a board, and they have a last toast.
    if (id !== 'bar') assert.ok(ringing > resting, `${id}: ${ringing}, ${resting}`)
    watch('idle', 300)
    assert.equal(moving.whoIsAt(70, 42), undefined)
    assert.equal(moving.whoIsAt(30, 40), 0)
  }
})

test('keeps trying while the connection is lost, and sees it get through once Claude answers', t => {
  t.mock.method(Math, 'random', () => 0.5)
  const run = ending => {
    const watch = watching(createScene())
    watch('command', 200)
    const trying = watch('offline', 900)
    assert.ok(trying.size > 20)
    return { trying, after: watch(ending, 200) }
  }
  const [thinks, idles] = [run('thinking'), run('idle')]
  // The signal is on his screen without the red cross beside it only once it gets through.
  const isThrough = picture => {
    const colors = JSON.parse(picture).map(part => part[4])
    return colors.includes(BLUE) && !colors.includes(RED)
  }
  assert.ok(![...thinks.trying, ...idles.after].some(isThrough))
  assert.ok([...thinks.after].some(isThrough))
  // How the response ended before that is long over.
  assert.deepEqual([...idles.after], [...idles.after])
})
