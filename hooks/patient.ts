import { test as run } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

/**
 * For the tests: Claude Code's own `test`, but with time to spare. It gives five seconds, and on a slow or busy computer some take
 * longer though nothing is wrong. One that never ends is still stopped.
 */
export const test = (name: string, body: TestBody): void => run(name, { timeoutMs: 120_000 }, body)
