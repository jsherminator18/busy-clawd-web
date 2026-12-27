# Busy Clawd Web

A small Clawd who stands on the message box in [Claude Code on the web](https://claude.ai/code) and gets to work when Claude does. He is a userscript, built from the [busy-clawd](https://github.com/samyin999/busy-clawd) desktop plugin.

<table>
<tr>
<td align="center" width="33%"><img src="docs/idle.gif" alt="A butterfly visits Clawd"><br><b>Waiting for you</b><br>24 small idles, and a nap after five quiet minutes</td>
<td align="center" width="33%"><img src="docs/thinking.gif" alt="Clawd stands under a thought bubble"><br><b>Claude starts</b><br>He thinks on his feet, and later at his desk</td>
<td align="center" width="33%"><img src="docs/reply.gif" alt="Clawd types behind a laptop and a page fills with lines"><br><b>No step to show</b><br>He types after about a second</td>
</tr>
<tr>
<td align="center" width="33%"><img src="docs/command.gif" alt="Clawd hops from key to key on a giant keyboard in front of a terminal"><br><b>Running a command</b><br>He works in a terminal</td>
<td align="center" width="33%"><img src="docs/edit.gif" alt="A red line of code is swapped for a green one"><br><b>Editing a file</b><br>Red line out, green line in</td>
<td align="center" width="33%"><img src="docs/web.gif" alt="A web page loads and scrolls"><br><b>On the web</b><br>He browses pages</td>
</tr>
</table>

<sub>Enlarged animations from the desktop plugin. The userscript draws the same scenes. Each response gets one of five computers at random, from a laptop to the giant keyboard he hops on, so any step can happen at any of them.</sub>

> **In development.** He has only been tried briefly on the real site. He may not appear in every layout or language.
>
> Fan-made. Not made, endorsed or supported by Anthropic. Clawd and the Claude logo belong to Anthropic.

## Install

1. Add a userscript manager to your browser: [Tampermonkey](https://www.tampermonkey.net) or [Violentmonkey](https://violentmonkey.github.io). In Chrome, Tampermonkey may also need **Allow User Scripts** turned on in its extension details.
2. Open [`busy-clawd-web.user.js`](../../releases/latest/download/busy-clawd-web.user.js) from the latest release and confirm the install.
3. Reload [Claude Code](https://claude.ai/code). Open a session, and Clawd stands on the right end of the message box.

If your manager doesn't offer to install the script, create a new script in it, replace everything there with the contents of the file and save.

**To update him,** open the link again. From the first version after 0.2.0, your manager also looks for new versions by itself, unless you turned that off. **To remove him,** delete the script in your manager.

## Good to know

- **Claude Code sessions only:** he stays hidden in regular Claude.ai chats, and on the page for starting a new session, which already has a Claude of its own. The script still loads there, because moving between pages doesn't reload them.
- **He follows the stop button,** and the line with the timer and token count. He works while either shows that Claude is busy.
- **He matches the step Claude is on:** a command, an edit, reading or searching, the web, a message, or an agent. He goes by the label of the newest step, such as "Running a command". A step he doesn't know gets the terminal. Between steps, he thinks for as long as the line with the timer and token count says "Thinking", with his last work still on the screen. With nothing to go by, he thinks for a second and then types. That typing is only for show. Labels are only recognised in English.
- **He hops when a response is done.** If you stop it, or the page says that it failed, he waits at his desk for half a minute instead. He goes by the page's own announcement for screen readers.
- **He sits still at his desk** while Claude waits for you to answer a question.
- **He puts on his nightcap** when the usage button in the sidebar says 100%, and **squashes text on his laptop** while the conversation is compacted. The nightcap hasn't been seen on the real page yet.
- **He turns up in one of nine ways** when you open a session or reload.
- **A mini Clawd stands beside him for each agent,** up to five if the message box is wide enough. With agents still at work after the response, he stays at his desk to watch them.
- **A small terminal** stands beside him while a command runs in the background and he isn't at his desk. It shows whether the command failed.
- **Click him** and he smiles, and waves if his hands are free.
- **He hides** when there is no room above the message box, or when he can't tell which box is the right one.
- **He never gets in the way:** clicks on him still reach whatever is behind him.
- **Reduced motion** keeps him still, also when he is clicked.
- **Only in the [desktop plugin](docs/desktop-plugin.md):** the wardrobe, messages between agents and sessions, and the scenes for an agent that fails and a lost connection.

## Privacy

He looks at the page's structure, such as where the message box is and whether a stop button is showing. While Claude works, he also reads the short label of the newest step, such as "Running a command", and the words beside the timer, such as "1.5K tokens", "Thinking" and "2 subagents working", to pick a scene. Claude may have worded that label. He also reads the page's announcement of how a response ended, the few words with which it says that a background command is over, whether Claude is waiting for your answer, and the percentage on the usage button. He notices clicks on himself and on the stop button, and the Escape key. He doesn't read your messages, Claude's replies, or the contents of commands and files. He makes no network requests himself (your userscript manager asks GitHub for new versions), stores nothing (apart from the debug script's list) and asks for no special userscript permissions.

## Development

You need [Node.js](https://nodejs.org) 24. To build the script yourself, run this from the root of the repository, then add `dist/busy-clawd-web.user.js` to your userscript manager:

```sh
npm ci
npm run build
```

**If he doesn't appear,** use `dist/busy-clawd-web-debug.user.js` instead. It adds a status badge at the bottom right, such as `no unique composer`, `no room` or `not in a session`. Both builds share one identity, so use one at a time.

**To help him learn more,** work as usual with the debug script and then click **Phrases** on the badge. It lists the step labels, states and words beside the timer seen in that tab, with the labels he has no scene for first, marked `?`. Below them are the parts of the page he can't act out yet: failed responses or agents, and requests for permission. The debug script picks these up by itself when they appear, and the button shows how many of the two it has. It keeps only their markup and common interface words, and masks everything else with `…` and numbers with `#`. The list leaves out messages, replies and the labels of finished steps, and drops what Claude calls a command once it knows it is one. Claude may have worded some labels, so read the list before sharing it. The list is kept in the tab's session storage until you click **Clear** or close the tab, and is never sent anywhere.

| Command | What it does |
|---|---|
| `npm run build` | checks types and writes both scripts to `dist/` |
| `npm test` | builds, then runs the unit tests |
| `npm run test:browser` | builds, then tests the scripts in Chromium on a synthetic page with a strict content security policy |

The browser test looks for Chromium at `/usr/bin/chromium`. Set `CHROMIUM_PATH` to use another one. It never contacts Claude.ai.

The browser code is in `web/`. It reuses the desktop plugin's motion and drawing code from `hooks/`, so a change there can affect both. See [AGENTS.md](AGENTS.md) for the rules on commits and releases.

### Making a release

1. Raise the version with `npm version patch --no-git-tag-version` (or `minor`), then commit and push to `main`.
2. Check the built script (the release also names this repository, as the place to look for new versions) and the release notes in `.github/workflows/release.yml` for personal data.
3. On GitHub, open **Actions**, choose **Release userscript** and run it on `main`. If all userscript tests pass, it publishes the tested file and creates the version tag.

### Optional live checks

The automated tests use synthetic pages, so these help when Claude.ai changes or he doesn't appear. Use Chromium with Tampermonkey or Firefox with Violentmonkey, and keep CSP enabled.

- Check new and existing Claude Code sessions, and that he hides in regular chats and before a new session starts. Reload, navigate, resize, change zoom and switch themes. Confirm one Clawd and no blocked controls.
- Use synthetic input. Check idle, generation, cancellation, retry and normal completion, and that he hops only after the last. Confirm that a short control replacement does not flicker.
- Switch tabs while generating. Check for a smooth return, then enable reduced motion and verify a static pose.
- If the script never starts, compare a temporary local copy with `@grant none` against the default header with the grant line omitted. Restore the default afterward. Never disable browser protections.

## Desktop plugin

The original plugin's code is still in this repository. Its [install steps, demos and documentation](docs/desktop-plugin.md) have their own page.

## Licence

The code is [MIT](LICENSE). That doesn't cover the Clawd character or the Claude logo, which are Anthropic's.
