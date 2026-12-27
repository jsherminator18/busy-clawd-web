import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'

test('the commit hook checks staged content whatever the color settings, and leaves the work of others alone', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'busy-clawd-hook-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_EDITOR: 'true' }
  // Inside a hook, Git points these at the outer repository.
  for (const key of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|AUTHOR_|COMMITTER_)/.test(key)) delete env[key]
  const git = (...args) => spawnSync('git', args, { cwd, env, encoding: 'utf8' })
  git('init', '-q')
  git('checkout', '-qb', 'main')
  git('config', 'user.name', 'example')
  const noreply = ['1+example', 'users.noreply.github.com'].join('@')
  git('config', 'user.email', noreply)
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

  const address = ['someone', 'example.org'].join('@')
  const trailer = (key, value) => [key, value].join(': ')
  const session = ['https://claude.ai', 'code', 'session_123'].join('/')
  const write = (file, text) => writeFile(join(cwd, file), text + '\n')
  const ok = result => assert.equal(result.status, 0, result.stderr || result.stdout)
  const author = () => git('log', '-1', '--format=%an <%ae>').stdout.trim()
  const parents = () => git('log', '-1', '--format=%P').stdout.trim().split(' ').length

  const allowed = [
    ['handle.txt', 'example https://github.com/example/busy-clawd-web', 'Link to example'],
    ['claude.txt', 'claude', 'Credit Claude\n\n' + trailer('Co-Authored-By', `Claude <${['noreply', 'anthropic.com'].join('@')}>`)],
    ['person.txt', 'person', 'Credit someone\n\n' + trailer('Co-authored-by', `Someone <${address}>`)],
    ['.mailmap', `example <${noreply}>`, 'Add a mailmap'],
    ['own.txt', `${noreply}\nWrite to example <${noreply}>.`, `Mention ${noreply}`],
  ]
  for (const [file, text, message] of allowed) {
    await write(file, text)
    git('add', '.')
    ok(git('commit', '-qm', message))
  }

  const blocked = [
    [session, 'Link in a file', /AI chats or sessions/],
    ['text', `Link in a message\n\n${session}`, /AI chats or sessions/],
    ['text', 'Session trailer\n\n' + trailer('Claude-Session', 'abc'), /AI chats or sessions/],
    ['text', 'Link in a credit\n\n' + trailer('Co-Authored-By', `Claude ${session}`), /AI chats or sessions/],
    ['text', 'Link in a sign-off\n\n' + trailer('Signed-off-by', `Someone ${session}`), /AI chats or sessions/],
    [`${noreply} ${address}`, 'Address next to our own', /identifying information/],
    [['2+other', 'users.noreply.github.com'].join('@'), 'Another no-reply address', /identifying information/],
    ['text', `Write to ${address}`, /identifying information/],
  ]
  for (const [text, message, reason] of blocked) {
    await write('blocked.txt', text)
    git('add', '.')
    const result = git('commit', '-qm', message)
    assert.equal(result.status, 1, message)
    assert.match(result.stderr, reason)
    git('reset', '-q', '--hard')
  }

  // Someone else's commit, made without this hook, contains their address and changes a line that we change too.
  const other = `Someone <${address}>`
  await write('shared.txt', 'base')
  git('add', '.')
  ok(git('commit', '-qm', 'Base'))
  git('checkout', '-qb', 'theirs')
  await write('theirs.txt', address)
  git('add', '.')
  const commitAsOther = message =>
    ok(git('-c', 'user.name=Someone', '-c', `user.email=${address}`, '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', message))
  commitAsOther('Their file')
  git('checkout', '-qb', 'conflict', 'main')
  await write('shared.txt', `theirs ${address}`)
  git('add', '.')
  commitAsOther('Their change\n\n' + trailer('Signed-off-by', `${other} ${session}`))
  git('checkout', '-q', 'main')
  await write('shared.txt', 'ours')
  git('add', '.')
  ok(git('commit', '-qm', 'Our change'))

  // An address of our own is blocked during the merge, and the merge works without it.
  ok(git('merge', '-q', '--no-ff', '--no-commit', 'theirs'))
  await write('ours.txt', ['another', 'example.org'].join('@'))
  git('add', '.')
  const leak = git('commit', '-qm', 'Merge with a leak')
  assert.equal(leak.status, 1)
  assert.match(leak.stderr, /identifying information/)
  git('rm', '-qf', 'ours.txt')
  ok(git('commit', '-qm', 'Merge their file'))
  assert.equal(parents(), 2)
  assert.equal(git('log', '-1', '--format=%an <%ae>', 'HEAD^2').stdout.trim(), other)

  // The same merge in one step.
  git('reset', '-q', '--hard', 'HEAD^')
  ok(git('merge', '-q', '--no-ff', '-m', 'Merge their file', 'theirs'))
  assert.equal(parents(), 2)

  assert.equal(git('cherry-pick', 'conflict').status, 1)
  await write('shared.txt', `ours and theirs\ntheirs ${address}`)
  git('add', '.')
  ok(git('cherry-pick', '--continue'))
  assert.equal(author(), other)
  assert.match(git('log', '-1', '--format=%B').stdout, /^Their change/)
  assert.equal(git('log', '-1', '--format=%cn').stdout.trim(), 'example')
})
