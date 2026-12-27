// Keep startup independent of the desktop plugin and page-owned JavaScript.
if (location.origin === 'https://claude.ai' && window.top === window) {
  console.debug('[Busy Clawd Web] Userscript loaded')
}
