import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const license = await readFile('LICENSE', 'utf8')
const metadata = `// ==UserScript==
// @name         Busy Clawd Web
// @namespace    urn:busy-clawd-web
// @version      ${version}
// @description  Animate Busy Clawd on the message box in Claude Code on the web
// @match        https://claude.ai/*
// @run-at       document-idle
// @noframes
// @sandbox      DOM
// @inject-into  content
// ==/UserScript==`

// Shown in the diagnostic build, where it tells one version from the next.
const built = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC'

for (const diagnostics of [false, true]) {
  await build({
    tsconfig: 'web/tsconfig.json',
    entryPoints: ['web/src/main.ts'],
    outfile: diagnostics ? 'dist/busy-clawd-web-debug.user.js' : 'dist/busy-clawd-web.user.js',
    define: { DIAGNOSTICS: String(diagnostics), BUILT: JSON.stringify(built) },
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2023',
    footer: { js: `/*\n${license}*/` },
    banner: { js: diagnostics ? metadata.replace('Animate Busy Clawd', 'Animate Busy Clawd with diagnostics') : metadata },
  })
}
