import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'

test('the commit hook checks staged content whatever the color settings', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'busy-clawd-hook-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
  // Inside a hook, Git points these at the outer repository.
  for (const key of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|AUTHOR_|COMMITTER_)/.test(key)) delete env[key]
  const git = (...args) => spawnSync('git', args, { cwd, env, encoding: 'utf8' })
  git('init', '-q')
  git('config', 'user.name', 'Busy Clawd Web')
  git('config', 'user.email', ['1+example', 'users.noreply.github.com'].join('@'))
  git('config', 'core.hooksPath', resolve('.githooks'))

  for (const color of ['auto', 'always']) {
    git('config', 'color.ui', color)
    await writeFile(join(cwd, 'note.txt'), `clean ${color}\n`)
    git('add', '.')
    const clean = git('commit', '-qm', 'Clean')
    assert.equal(clean.status, 0, clean.stderr)

    await writeFile(join(cwd, 'note.txt'), ['someone', 'example.org'].join('@') + '\n')
    git('add', '.')
    const blocked = git('commit', '-qm', 'Leak')
    assert.equal(blocked.status, 1, color)
    assert.match(blocked.stderr, /identifying information/)
    git('reset', '-q', '--hard')
  }
})
