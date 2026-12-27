# Busy Clawd Web

A small Clawd who stands above the message box on [Claude.ai](https://claude.ai) and gets to work when Claude does. He is a userscript, built from the [busy-clawd](https://github.com/samyin999/busy-clawd) desktop plugin.

<table>
<tr>
<td align="center" width="33%"><img src="docs/idle.gif" alt="A butterfly visits Clawd"><br><b>Waiting for you</b><br>He blinks and passes the time</td>
<td align="center" width="33%"><img src="docs/thinking-again.gif" alt="Clawd sits at his desk under a thought bubble"><br><b>Claude starts</b><br>He thinks at his laptop</td>
<td align="center" width="33%"><img src="docs/reply.gif" alt="Clawd types behind a laptop and a page fills with lines"><br><b>About a second later</b><br>He types until Claude stops</td>
</tr>
</table>

<sub>Enlarged animations from the desktop plugin. The userscript draws the same scenes.</sub>

> **In development.** There is no release yet, and he has only been tested on synthetic pages. He may not appear in every Claude.ai layout or language.
>
> Fan-made. Not made, endorsed or supported by Anthropic. Clawd and the Claude logo belong to Anthropic.

## Install

You need [Node.js](https://nodejs.org) 24 and a userscript manager, such as Tampermonkey or Violentmonkey.

1. Build the script from the root of this repository:

   ```sh
   npm ci
   npm run build
   ```

2. Add `dist/busy-clawd-web.user.js` to your userscript manager.
3. Reload Claude.ai. Clawd stands above the right end of the message box.

**To update him,** pull the latest code, build again and replace the script in your manager. **To remove him,** delete the script there.

**If he doesn't appear,** install `dist/busy-clawd-web-debug.user.js` instead. It adds a status badge at the bottom right, such as `no unique composer` or `no room`. Both builds share one identity, so use one at a time.

## Good to know

- **He follows the stop button.** He works while it is visible and rests shortly after it goes. When he starts typing is only for show and doesn't mean a response has begun.
- **He doesn't celebrate yet,** because a finished response and a cancelled one look the same to him.
- **He hides** when there is no room above the message box, or when he can't tell which box is the right one.
- **He never gets in the way:** clicks pass straight through him.
- **Reduced motion** keeps him still.
- Outfits, helpers, click reactions and messages are only in the [desktop plugin](docs/desktop-plugin.md).

## Privacy

He looks at the page's structure, such as where the message box is and whether a stop button is showing. He never reads what you or Claude write. He makes no network requests, stores nothing and asks for no special userscript permissions.

## Development

| Command | What it does |
|---|---|
| `npm run build` | checks types and writes both scripts to `dist/` |
| `npm test` | builds, then runs the unit tests |
| `npm run test:browser` | builds, then tests the scripts in Chromium on a synthetic page with a strict content security policy |

The browser test looks for Chromium at `/usr/bin/chromium`. Set `CHROMIUM_PATH` to use another one. It never contacts Claude.ai.

The browser code is in `web/`. It reuses the desktop plugin's motion and drawing code from `hooks/`, so a change there can affect both. See [plan.md](plan.md) for what is left to do and [AGENTS.md](AGENTS.md) for the rules on commits, reviews and releases.

### Making a release

1. Raise the version with `npm version patch --no-git-tag-version` (or `minor`), then commit and push to `main`. Skip this if the current version was never released.
2. On GitHub, open **Actions**, choose **Draft userscript release** and run it on `main`. It runs all userscript tests and attaches the tested file to a draft release.
3. Download that file from the draft and go through the checklist below.
4. Check the file and the notes for personal data, then publish the draft. Publishing creates the version tag.
5. After the first release, update the notice at the top of this README and point the install steps at the Releases page.

If a check fails, delete the draft, fix the problem and start again.

### Live verification checklist

Use Chromium with Tampermonkey and Firefox with Violentmonkey. Keep CSP enabled. For each pair record only the browser and manager versions, build version and pass or fail.

- Check new and existing chats. Reload, navigate, resize, change zoom and switch themes. Confirm one Clawd and no blocked controls.
- Use synthetic input. Check idle, generation, cancellation, retry and normal completion. Confirm that a short control replacement does not flicker.
- Switch tabs while generating. Check for a smooth return, then enable reduced motion and verify a static pose.
- If the script never starts, compare a temporary local copy with `@grant none` against the default header with the grant line omitted. Restore the default afterward. Never disable browser protections.
- Verify the final candidate separately after using the debug build. Keep the previous working bundle available to reinstall.

## Desktop plugin

The original plugin's code is still in this repository. Its [install steps, demos and documentation](docs/desktop-plugin.md) have their own page.

## Licence

The code is [MIT](LICENSE). That doesn't cover the Clawd character or the Claude logo, which are Anthropic's.
