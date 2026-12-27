# Busy Clawd Web

## Before repository work

Fetch the target branch from GitHub, check it out, fast-forward only, and verify HEAD against the live GitHub branch. Preserve local work. Stop and report any sync or verification failure. Read the synchronized AGENTS.md before edits, checks or development documentation. Repeat after resuming or changing branches.

## Privacy

Keep personal data out of the project and Git history. Do not include real names, personal addresses, account handles, identifying paths, prompts, chat content or session identifiers in changes, messages, trailers, branch names, logs, screenshots, fixtures, generated files or releases. The one exception is this repository's own address in the released userscript, where script managers look for new versions. The build adds it on GitHub, so keep it out of the source.

Commits come from the connected account alone. Do not add co-author or sign-off trailers, AI attribution, or links to AI chats or sessions to commits or pull requests, even if a tool adds them by default. The commit hook blocks these in commits.

Review the staged diff, filenames, metadata and artifacts manually before committing or publishing. Automated checks cannot identify all personal data. Report suspected leaks without repeating them. Preserve required license notices. Escalate any conflicts before release. Never rewrite published history without explicit authorization.

For each new checkout, configure the local project identity and checks before committing. Set GITHUB_NOREPLY to the account’s GitHub no-reply address privately in the shell.

```sh
git config --local user.name "Busy Clawd Web"
git config --local user.email "${GITHUB_NOREPLY:?Set the GitHub no-reply address first}"
git config --local core.hooksPath .githooks
```

## Before pushing to main or releasing

Make releases with the `Release userscript` workflow, which runs the tests and publishes immediately. Run it only with explicit authorization.
