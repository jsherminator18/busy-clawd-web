import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

// Exercise the same TypeScript import graph as the userscript, without Claude Code.
const result = await build({
  entryPoints: ['web/src/scene.ts'], tsconfig: 'web/tsconfig.json',
  platform: 'browser', format: 'esm', bundle: true, write: false, metafile: true,
})
const { createScene: create } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'))
// Always the same computers, so that only the activity makes a difference.
const createScene = (random = () => 0) => create(random)

test('uses the original scenes and motion modules without the desktop client', () => {
  const paths = Object.keys(result.metafile.inputs)
  for (const name of ['hooks/scenes.ts', 'hooks/motion.ts', 'hooks/pixels.ts']) assert.ok(paths.includes(name))
  assert.ok(paths.every(path => !/register|closet|\.tsx$|node_modules/.test(path)))
})

test('original scenes produce drawable rectangles across consecutive turns', () => {
  const scene = createScene()
  for (const activity of ['idle', 'working', 'replying', 'done', 'idle', 'working',
    'thinking', 'command', 'code', 'read', 'web', 'team']) {
    const frames = new Set()
    for (let i = 0; i < 180; i++) {
      const parts = scene(activity, i, false)
      for (const [x, y, w, h, color] of parts) {
        assert.ok([x, y, w, h].every(Number.isFinite))
        assert.ok(w > 0 && h > 0)
        assert.equal(typeof color, 'string')
      }
      if (parts.length) frames.add(JSON.stringify(parts))
    }
    if (activity !== 'idle') assert.ok(frames.size > 1, activity)
    else assert.ok(frames.size > 0)
  }
})

test('reduced motion has stable poses with distinct idle and busy frames', () => {
  const scene = createScene()
  const still = activity => JSON.stringify(scene(activity, 0, true))
  const idle = still('idle')
  const working = still('working')
  assert.notEqual(idle, working)
  assert.equal(still('working'), working)
})

test('every kind of step has its own pose', () => {
  const poses = ['working', 'command', 'code', 'read', 'web', 'team'].map(a => JSON.stringify(createScene()(a, 0, true)))
  assert.equal(new Set(poses).size, poses.length)
})

test('keeps thinking for as long as Claude does, and types only when there is nothing to show', () => {
  const after = activity => {
    const scene = createScene()
    let parts
    for (let i = 0; i < 180; i++) parts = scene(activity, i, false)
    return JSON.stringify(parts)
  }
  assert.notEqual(after('thinking'), after('working'))
})

test('takes another computer for each response and keeps it until the response ends', () => {
  // Any two different computers look different while he does the same thing.
  const poses = [0, 0.25, 0.5, 0.75].map(value => {
    const scene = createScene(() => value)
    scene('idle', 0, true)
    return JSON.stringify(scene('command', 0, true))
  })
  assert.equal(new Set(poses).size, poses.length)
  const scene = createScene(() => 0.5)
  const pose = activity => JSON.stringify(scene(activity, 0, true))
  const first = pose('command')
  pose('code')
  pose('working')
  assert.equal(pose('command'), first)
  pose('idle')
  assert.notEqual(pose('command'), first)
})
