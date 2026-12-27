# Busy Clawd Web userscript port

Planning baseline · main at `f9a127b` · No implementation or release yet

## First milestone

Install one self-contained userscript on Claude.ai. Show a small companion beside the composer that reacts to a turn, returns to idle and survives chat navigation. Start with injection and placement using a neutral test rectangle. A working overlay proves the two biggest assumptions before we spend time on animation.

The first version needs no external services, API keys, network interception or persistent storage. Keep the desktop plugin working. Defer other sites, outfits, click interactions, subagents and cross-session messages.

## What the research established

| Evidence | Design decision |
| --- | --- |
| `web/build.mjs` already bundles a browser IIFE. `web/test/build.test.mjs` checks metadata and simulates startup in Node. | Extend this build. A passing Node test cannot prove manager injection or CSP compatibility. |
| The header combines `@grant none` and `@sandbox DOM`. Tampermonkey documents that `none` disables its sandbox. Violentmonkey documents a separate content context. | Compare the current header with one omitting the grant line. Request DOM access and content injection, then verify each manager independently. |
| `hooks/register.tsx` and `hooks/closet.ts` use desktop runtime APIs. `hooks/clawd.tsx` drives a desktop surface. | Replace those boundaries with a DOM observer, a browser clock and Canvas 2D. Keep browser code under `web/src/`. |
| `hooks/pixels.ts` defines ordered rectangles on a 96 × 48 grid. `hooks/motion.ts` uses 33 ms frames and three frames per tick. | Preserve logical coordinates and timing. The display refresh rate must not control animation speed. |
| `hooks/clicks.ts` imports a desktop pointer type even though the import disappears at runtime. | Check TypeScript and the bundle separately. Isolate the pointer contract if needed, keeping desktop runtime modules out of the web build. |

**Open questions.** The signed-in composer, accessible controls, streaming indicators and live CSP have not been verified. Treat all suggested signals as hypotheses. The repository license covers code. The README separately excludes the character and logo. Confirm permission for any artwork before distribution or use an original design.

## Implementation sequence

### 1. Prove injection and placement

- [ ] Compare the two metadata variants on Chromium with Tampermonkey and Firefox with Violentmonkey. Keep `@match https://claude.ai/*`, `@noframes` and the top-window check. Use no page scripts, remote assets, dynamic evaluation or CSP changes.
- [ ] Inspect a new chat and an existing chat using synthetic content. Identify a visible editable element and its composer container using stable structural attributes. Record only selector patterns and pass/fail results. Avoid generated classes and conversation-specific IDs.
- [ ] Mount one pointer-transparent, decorative canvas outside the editable subtree. Use a fixed overlay and measure the anchor with `getBoundingClientRect()`. Reposition after resize, scroll and layout changes. Hide when the composer is ambiguous, absent or lacks space.

**Pass when** the marker appears exactly once after a hard reload and after switching chats. It must follow a growing composer without obscuring controls, changing focus or intercepting clicks. If a manager fails, isolate injection from placement with a static startup signal before changing permissions.

### 2. Detect activity without reading conversations

Implement a small reducer in `web/src/activity.ts` driven by boolean signals from `web/src/claude.ts`. Observe only child-list changes and selected control attributes. Never inspect prompt values, response text, network bodies or account details. Avoid saving HTML, URLs or screenshots. Use synthetic fixtures.

| Observed condition to validate | Result |
| --- | --- |
| Composer ready, no active generation | Idle |
| Generation control appears or a verified busy flag turns on | Working, using the ponder state |
| A distinct streaming indicator appears during that turn | Replying. Stay working if the indicator is unreliable |
| Verified success after an active turn | Celebrate once, then idle |
| Stop, error, navigation, missing anchor or ambiguous completion | Reset quietly. Never infer success from a disappearing button alone |

Coalesce mutation bursts, ignore overlay updates and disconnect stale observers. Cancel timers when the turn changes. Use a short settling delay for control replacement. Never treat typing, Enter alone or loading old messages as a generation.

**Pass when** replay tests cover complete, cancelled, failed, regenerated and consecutive turns, including navigation mid-stream. If success cannot be distinguished, ship the simpler idle and working behavior and document that limitation.

### 3. Connect the renderer

- [ ] Drive a synthetic turn without the live page first. Map the reducer to the existing `Doing` contract with no helpers. Evaluate `begin`, `hear`, `timekeeper` and `frame` behind one web adapter. Retain the desktop draw order and review the dependency graph for runtime imports.
- [ ] Draw approved rectangles in order with `fillRect`. Allow integer scaling and account for device pixel ratio. Keep the canvas backing store aligned with its displayed dimensions.
- [ ] Use elapsed time from `requestAnimationFrame`, skip unchanged frames and suspend when hidden. Rebase time on resume. Respect reduced motion with a static pose. Tear down the animation loop, listeners and observers when the overlay unmounts.

**Pass when** simulated 60 Hz and 120 Hz clocks produce equivalent state progression, hidden tabs resume without a burst, and repeated navigation leaves one overlay and one active loop.

### 4. Validate and release

1. Simplify the changed code, remove duplicate observers and selectors, then review the simplified diff and generated bundle. Check permissions, privacy, CSP, cleanup, licensing and regressions. Resolve and re-review findings.
2. Run `npm ci` and `npm test`. Extend tests to reject unexpected grants, remote dependencies and desktop runtime imports. Use a synthetic restrictive-CSP browser fixture for layout and navigation tests.
3. Smoke-test the final bundle in both manager/browser pairs on Claude.ai. Cover new and existing chats, stop, retry, long input, zoom, light and dark themes, reduced motion and tab switching. Record versions, outcomes and limitations only.
4. Block release on missing checks or unresolved findings. Verify the reviewed bundle matches the final build, inspect release notes and distribute only the intended userscript with required license notices. Keep the previous working bundle available for rollback.

## Research references

- [Tampermonkey sandbox](https://www.tampermonkey.net/documentation.php?locale=en&q=sandbox) and [grant semantics](https://www.tampermonkey.net/documentation.php?locale=en&q=grant)
- [Violentmonkey metadata and injection contexts](https://violentmonkey.github.io/api/metadata-block/#inject-into)
- [MDN on filtering DOM mutations](https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver/observe)
- [MDN on element resizing](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver) and [animation scheduling](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
