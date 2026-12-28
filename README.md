# Busy Clawd Web

A small Clawd who stands on the message box in [Claude Code on the web](https://claude.ai/code) and gets to work when Claude does. He is a userscript, built from the excellent [busy-clawd](https://github.com/samyin999/busy-clawd) desktop plugin.

<table>
<tr>
<td align="center" width="33%"><img src="docs/command.gif" alt="Clawd hops from key to key on a giant keyboard in front of a terminal"><br><b>Works when Claude does</b><br>Commands, edits, reading, and web searches each have their own screen</td>
<td align="center" width="33%"><img src="docs/agents.gif" alt="Three mini Clawds with laptops pop up, work, hop, and leave"><br><b>Has a mini for each subagent</b><br>Up to five, if there is room beside him</td>
<td align="center" width="33%"><img src="docs/background.gif" alt="Clawd hums beside a small terminal, which ends with a green tick"><br><b>Reacts to background commands</b><br>A small terminal shows how each one went</td>
</tr>
<tr>
<td align="center"><img src="docs/compact.gif" alt="Clawd hops on a soft laptop and squashes lines of text into one"><br><b>Squashes the conversation</b><br>When it is compacted</td>
<td align="center"><img src="docs/idle.gif" alt="A butterfly visits Clawd"><br><b>Keeps himself busy</b><br>27 small things to do while he waits, and then a nap</td>
<td align="center"><img src="docs/click.gif" alt="Clawd is clicked, smiles, and waves"><br><b>Says hello</b><br>Click him or a mini</td>
</tr>
</table>

<details>
<summary><b>See all his screens</b></summary>
<br>

<table>
<tr>
<td align="center" width="33%"><img src="docs/thinking.gif" alt="Clawd stands under a thought bubble"><br><b>Claude starts</b><br>He thinks on his feet</td>
<td align="center" width="33%"><img src="docs/command.gif" alt="Clawd hops from key to key on a giant keyboard in front of a terminal"><br><b>Running a command</b><br>A terminal, also for any step he doesn’t know</td>
<td align="center" width="33%"><img src="docs/edit.gif" alt="A red line of code is swapped for a green one"><br><b>Editing a file</b><br>He tidies up a line of code</td>
</tr>
<tr>
<td align="center"><img src="docs/read.gif" alt="A highlighted line moves down a page"><br><b>Reading or searching</b><br>A highlighted line</td>
<td align="center"><img src="docs/web.gif" alt="A web page loads and scrolls"><br><b>Browsing the web</b><br>Pages loading</td>
<td align="center"><img src="docs/thinking-again.gif" alt="Clawd sits at his desk under a thought bubble"><br><b>Thinking partway through</b><br>His last work waits on the screen</td>
</tr>
<tr>
<td align="center"><img src="docs/reply.gif" alt="Clawd types behind a laptop and a page fills with lines"><br><b>Writing a message</b><br>A page filling up, also when there is no step to show</td>
<td align="center"><img src="docs/done.gif" alt="Clawd leaves his desk, hops twice with a few sparks, and smiles"><br><b>Finished</b><br>Two small hops</td>
<td align="center"><img src="docs/nightcap.gif" alt="Clawd in a nightcap sips cocoa"><br><b>Out of usage</b><br>Nightcap and cocoa, or asleep on his keyboard</td>
</tr>
<tr>
<td align="center" colspan="3"><img src="docs/offline.gif" alt="A signal on the screen never gets through" width="33%"><br><b>Connection lost</b><br>He keeps trying to get through</td>
</tr>
</table>

</details>

<details>
<summary><b>See his idles, and how he turns up</b></summary>
<br>

![24 of the idles, each with its name](docs/idles.gif)

![Clawd puts on a fedora, one white glove, and shiny shoes, moonwalks away and back, and strikes a pose](docs/moonwalk.gif)

![Clawd trips over nothing, falls flat on his face, gets up, looks round to see who saw, and whistles his way home](docs/trip.gif)

![All nine arrivals, each with its name](docs/arrivals.gif)

</details>

<sub>The pictures come from the desktop plugin and are enlarged. The userscript draws the same scenes. His screens are just for show, so you won't see your own work on them.</sub>

> Claude.ai can change at any time, and he may miss things until the script catches up. Step labels are only recognised in English.
>
> Fan-made. Not made, endorsed, or supported by Anthropic. Clawd and the Claude logo belong to Anthropic.

## Install

1. Add a userscript manager to your browser: [Tampermonkey](https://www.tampermonkey.net) or [Violentmonkey](https://violentmonkey.github.io). In Chrome, Tampermonkey may also need **Allow User Scripts** turned on in its extension details.
2. Right-click [this link to the script](../../releases/latest/download/busy-clawd-web.user.js) and copy its address. There is no need to download the file.
3. Give the address to your manager:
   - **Tampermonkey:** open the **Dashboard**, then **Utilities**. Paste the address under **Import from URL** and choose **Install**.
   - **Violentmonkey:** open the dashboard, choose **+**, then **Install from URL**, and paste the address.
4. Confirm the install on the page that opens.
5. Reload [Claude Code](https://claude.ai/code) and open a session. Clawd stands on the right end of the message box.

In some browsers, just opening the link brings up the install page too.

**To update him,** do nothing: your manager looks for new versions by itself, unless you turned that off.

**To remove him,** delete the script in your manager.

**If he doesn't appear,** check that you are in a session and that there is room above the message box. The [debug script](#the-debug-script) can tell you more.

## Good to know

**What he does**

- **Each response gets one of five computers,** from a laptop to the giant keyboard he hops on.
- **When the page doesn't say what Claude is doing,** he types after about a second. That is only for show.
- **If you stop a response,** or the page says that it failed, he waits at his desk for half a minute instead of hopping.
- **While Claude waits for your answer** to a question, he sits still at his desk.
- **If subagents are still at work after the response,** he stays at his desk to watch them. How many minis fit depends on how wide the message box is.
- **The small terminal** is there while he isn't at his desk. It ends with a green tick, or a red cross if the command failed.
- **After five quiet minutes** he falls asleep. Click him to wake him up.
- **When you are out of usage,** he rests until there is some again. You can turn on a small clock in his menu that shows when that is.
- **In a long think** he now and then does something silly, such as juggling his three dots or getting rained on.
- **He turns up in one of nine ways** when you open a session or reload.
- **In December, January, and February** he now and then shivers while he waits.
- **In December** he wears a Santa hat from the 1st to the 30th, until you pick an outfit yourself.

**Where he is**

- **Only in Claude Code sessions.** He stays hidden in regular Claude.ai chats, and on the page for starting a new session, which already has a Claude of its own. The script still loads there, because moving between pages doesn't reload them.
- **He hides** when there is no room above the message box, or when he can't tell which box is the right one.
- **He never gets in the way:** clicks on him still reach whatever is behind him. Only a right-click is his, for his menu.

**Dress him up**

Right-click Clawd or one of his minis to open his menu:

- **Outfits** dresses all six at once, as pirates, wizards, a film crew, and more. You can also click one of them at the top to pick a set, hat, clothes, or accessory just for them, and save your own looks as favourites. **Schedule** dresses them by the clock or the calendar, such as pyjamas in the evening or party hats at New Year. When the time is over, they change back.
- **Animations** lets you choose how he turns up, which computers he uses, his silly thoughts, whether he celebrates, and what he does while he waits or is out of usage. That includes taking two minis to the bar, which he only does if you pick it. You also pick how many minis may stand beside him there, whether a clock shows when your usage comes back, and whether he moves. If animations are turned off on your computer, he holds still until you turn that on.

**Reset to default**, at the bottom of the menu, clears everything you picked, including your favourites and schedule. He asks first.

To get your browser's own menu instead, hold Shift while you right-click.

**Only in the [desktop plugin](docs/desktop-plugin.md):** messages between agents and sessions, and the scene for an agent that fails.

## Privacy

He doesn't read your messages, Claude's replies, or the contents of commands and files. He makes no network requests and asks for no special userscript permissions. He only stores what you pick in his menu, how he last turned up, and what he last did while you were out of usage, so that he doesn't repeat himself. All of that stays in your browser's storage for claude.ai.

To pick a scene, he looks at:

- the page's structure, such as where the message box is and whether a stop button is showing
- the short labels of the steps that are running, such as "Running a command", which Claude may have worded
- the words beside the timer, such as "1.5K tokens", "Thinking", and "2 subagents working"
- whether Claude is waiting for your answer, how a response ended, and how a background command ended
- whether the page says the connection is lost
- the percentage on the usage button, and when it says your usage resets
- clicks and right-clicks on himself, clicks on the stop button, and the Escape key
- the page's background color, so that his menu matches it
- your computer's clock, for his Santa hat, his shivers, the outfits you schedule, and for when there is usage again

## Development

You need [Node.js](https://nodejs.org) 24. To build the script yourself, run this from the root of the repository, then add `dist/busy-clawd-web.user.js` to your userscript manager:

```sh
npm ci
npm run build
```

| Command | What it does |
|---|---|
| `npm run build` | checks types and writes both scripts to `dist/` |
| `npm test` | builds, then runs the unit tests |
| `npm run test:browser` | builds, then tests the scripts in Chromium on a synthetic page with a strict content security policy |

The browser test looks for Chromium at `/usr/bin/chromium`. Set `CHROMIUM_PATH` to use another one. It never contacts Claude.ai.

The browser code is in `web/`. It reuses the desktop plugin's motion and drawing code from `hooks/`, so a change there can affect both.

### The debug script

The build also writes `dist/busy-clawd-web-debug.user.js`. It isn't part of the releases and doesn't update itself. Your manager treats it and the normal script as the same one, so installing either replaces the other.

**If he doesn't appear,** its badge at the bottom right says why, such as `no unique composer`, `no room`, or `not in a session`.

**To help him learn more,** work as usual and then click **Phrases** on the badge. The list has:

- the step labels, states, and words beside the timer seen in that tab, with the labels he has no scene for first, marked `?`
- the parts of the page he can't act out yet: failed responses or agents, and requests for permission. The button shows how many of the two it has. Only their markup and common interface words are kept. Everything else is masked with `…`, and numbers with `#`

It leaves out messages, replies, and the labels of finished steps, and drops what Claude calls a command once it knows it is one. Claude may have worded some of the other labels, so **read the list before sharing it**. It stays in the tab's session storage until you click **Clear** or close the tab, and is never sent anywhere.

### Making a release

1. Raise the version with `npm version patch --no-git-tag-version` (or `minor`). Add a section for it to [CHANGELOG.md](CHANGELOG.md), or ask Claude to sum up the changes there. Read it, then commit and push to `main`.
2. Check the built script (the release also names this repository, as the place to look for new versions), the new section in `CHANGELOG.md` and the text for the release notes in `.github/workflows/release.yml` for personal data.
3. On GitHub, open **Actions**, choose **Release userscript**, and run it on `main`. If all userscript tests pass, it publishes the tested file and creates the version tag.

### Optional live checks

The automated tests use synthetic pages, so these help when Claude.ai changes or he doesn't appear. Use Chromium with Tampermonkey or Firefox with Violentmonkey, and keep CSP enabled.

- Check new and existing Claude Code sessions, and that he hides in regular chats and before a new session starts. Reload, navigate, resize, change zoom, and switch themes. Confirm one Clawd and no blocked controls.
- Use synthetic input. Check idle, generation, cancellation, retry, and normal completion, and that he hops only after the last. Confirm that a short control replacement does not flicker.
- Have Claude ask a question, and scroll up while agents are at work. Check that he waits at his desk, and that the minis stay.
- Switch tabs while generating. Check for a smooth return, then enable reduced motion and verify a static pose.
- If the script never starts, compare a temporary local copy with `@grant none` against the default header with the grant line omitted. Restore the default afterward. Never disable browser protections.

## Licence

The code is [MIT](LICENSE). That doesn't cover the Clawd character or the Claude logo, which are Anthropic's.
