import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const metadata = `// ==UserScript==
// @name         Busy Clawd Web
// @namespace    urn:busy-clawd-web
// @version      ${version}
// @description  Development bootstrap for Busy Clawd on Claude.ai
// @match        https://claude.ai/*
// @run-at       document-idle
// @noframes
// @sandbox      DOM
// @inject-into  content
// @grant        none
// ==/UserScript==`

await build({
  tsconfig: 'web/tsconfig.json',
  entryPoints: ['web/src/main.ts'],
  outfile: 'dist/busy-clawd-web.user.js',
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  banner: { js: metadata },
})
