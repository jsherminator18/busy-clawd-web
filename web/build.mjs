import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const license = await readFile('LICENSE', 'utf8')
// Clawd himself. It is part of the script, so that showing it doesn't contact another site.
const icon = await readFile('web/icon.png', 'base64')
const metadata = `// ==UserScript==
// @name         Busy Clawd Web
// @namespace    urn:busy-clawd-web
// @version      ${version}
// @description  Animate Busy Clawd on the message box in Claude Code on the web
// @icon         data:image/png;base64,${icon}
// @match        https://claude.ai/*
// @run-at       document-idle
// @noframes
// @sandbox      DOM
// @inject-into  content
// ==/UserScript==`

// Script managers look here for a new version. Only builds on GitHub know their repository, so its address isn't in the
// source. The diagnostic build isn't released, and must not be replaced by the normal one.
const { GITHUB_REPOSITORY: repository } = process.env
const latest = repository && `https://github.com/${repository}/releases/latest/download/busy-clawd-web.user.js`
const updates = latest ? `// @updateURL    ${latest}\n// @downloadURL  ${latest}\n// ==/UserScript==` : '// ==/UserScript=='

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
    banner: { js: diagnostics ? metadata.replace('Animate Busy Clawd', 'Animate Busy Clawd with diagnostics') : metadata.replace('// ==/UserScript==', updates) },
  })
}
