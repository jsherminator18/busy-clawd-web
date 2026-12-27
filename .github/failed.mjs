// Puts each failed test of a log on the page of the run: node failed.mjs <log>. GitHub shows ten of them at most.
import { readFileSync } from 'node:fs'

const lines = readFileSync(process.argv[2], 'utf8').replace(/\u001b\[[\d;]*m/g, '').split(/\r?\n/)
const escaped = text => text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')
const say = (kind, title, text) => console.log(`::${kind} title=${title.replace(/[,:]/g, ' ')}::${escaped(text.slice(0, 3000))}`)

let file = ''
const failed = []
for (const [i, line] of lines.entries()) {
  if (/^\S.*\.test\.tsx?:$/.test(line)) file = line.replace(/^.*[\\/]|:$/g, '')
  if (!line.startsWith('(fail)')) continue
  // What was wrong comes after it, indented.
  const end = lines.findIndex((other, at) => at > i && !other.startsWith('  '))
  failed.push({ name: `${file} ${line.slice(7)}`, why: lines.slice(i + 1, end === -1 ? undefined : end).map(other => other.slice(2)).join('\n').trim() })
}
const shown = failed.length > 9 ? 8 : 9
failed.slice(0, shown).forEach(({ name, why }) => say('error', name, why || 'See the log.'))
if (failed.length > shown) say('error', `And ${failed.length - shown} more`, failed.slice(shown).map(({ name }) => name).join('\n'))
say('notice', 'Tests', lines.filter(line => /^( \d+ (pass|fail)|Ran )/.test(line)).map(line => line.trim()).join('\n'))
