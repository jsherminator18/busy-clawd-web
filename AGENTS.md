# Busy Clawd Web

## Before repository work

Fetch the target branch from GitHub, check it out, fast-forward only, and verify HEAD against the live GitHub branch. Preserve local work. Stop and report any sync or verification failure. Read the synchronized AGENTS.md before edits, checks, or development documentation. Repeat after resuming or changing branches.

## Privacy

Keep personal data, chat content, and links to AI chats or sessions out of commits, files, and releases. The account’s handle and GitHub no-reply address are public and fine to use. The commit hook catches the obvious cases, so also read the staged diff before committing.

Leave other people’s commits, names, and license notices as they are. Credit Claude’s help with its standard `Co-Authored-By` trailer on commits and "Generated with" line on pull requests. Never rewrite published history without explicit authorization.

For each new checkout, configure the account identity and checks before committing. Commits carry the account’s handle as their name and are not signed, because GitHub marks signatures from keys it doesn’t know as unverified.

```sh
git config --local user.name jsherminator18
git config --local user.email 42545889+jsherminator18@users.noreply.github.com
git config --local core.hooksPath .githooks
git config --local commit.gpgsign false
```

## Before pushing to main or releasing

Push to `main` only after the account owner has said yes to that push. If they have been asked, wait for their answer. A hook or other automatic reminder about unpushed commits is not a yes: leave the commits local and say so.

Other branches, such as `dev`, can be pushed without asking. That doesn’t cover force-pushing or deleting them.

Before a release, sum up what changed since the last one under its version in `CHANGELOG.md`. Look at what the changes do rather than copying commit messages, and leave out what the web version doesn’t have, which is much of what comes from upstream.

Make releases with the `Release userscript` workflow, which runs the tests and publishes immediately. Run it only with explicit authorization.
