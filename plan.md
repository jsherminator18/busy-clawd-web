# Busy Clawd Web plan

The userscript is built but has not been released. It draws the original Clawd animations above the Claude.ai composer and shows idle and working states. See `README.md` for how it works, how to build it and the live verification checklist.

## Done

- [x] Self-contained userscript bundle with no grants, network requests or storage, plus a debug build with a status badge
- [x] Composer detection and a pointer-transparent canvas that follows layout changes and hides when the composer is missing, ambiguous or short of space
- [x] Activity tracking from stop controls only, without reading prompts or responses
- [x] Original motion and drawing modules on Canvas 2D, with device pixel ratio, hidden-tab and reduced-motion handling
- [x] Unit tests, a synthetic browser test under restrictive CSP and GitHub Actions checks

## Before the first release

- [ ] Confirm that the composer and stop-control selectors work on live Claude.ai. They have only been tested against synthetic pages.
- [ ] Complete the README checklist on Chromium with Tampermonkey and Firefox with Violentmonkey. Record only versions, outcomes and limitations.
- [ ] Confirm permission for the character artwork or replace it. The MIT license covers the code, while the character and logo belong to Anthropic.
- [ ] Complete the release checks in `AGENTS.md`, then distribute only the reviewed userscript with its license notices. Keep the previous working bundle for rollback.

## Known limitations

- Success cannot be told apart from cancellation, so the celebration stays disabled. Enable it only with a reliable success signal, never from a disappearing stop button alone.
- Typing starts about a second into a turn. It does not show when a response begins streaming.
- Some layouts or languages may not match the current selectors.

## Out of scope for now

Other sites, outfits, click interactions, subagents and cross-session messages.
