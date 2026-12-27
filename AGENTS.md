# Busy Clawd Web

## Before repository work

Fetch the target branch from GitHub, check it out, fast-forward only, and verify HEAD against the live GitHub branch. Preserve local work. Stop and report any sync or verification failure. Read the synchronized AGENTS.md before edits, checks or development documentation. Repeat after resuming or changing branches.

## Privacy

These rules protect the account owner. Keep the owner’s personal data out of the project and Git history: real name, personal addresses, identifying paths, prompts, chat content and session identifiers. This covers changes, messages, trailers, branch names, logs, screenshots, fixtures, generated files and releases. The account’s handle and this repository’s address are public and fine to use. The account’s no-reply address belongs only in the author of commits and in `.mailmap`, which shows older commits under the same name.

Other people’s work comes in as they published it. Keep their names, handles, authorship, commit messages and trailers unchanged, and credit them freely. The commit hook doesn’t check what a merge or cherry-pick brings in from the other side.

When Claude helped with a commit or pull request, credit it with its standard attribution: the `Co-Authored-By` trailer on commits, and the "Generated with" line on pull requests. Never link to AI chats or sessions, even if a tool adds the link by default. The commit hook blocks those links in commits.

Review the staged diff, filenames, metadata and artifacts manually before committing or publishing. Automated checks cannot identify all personal data. Report suspected leaks without repeating them. Preserve required license notices. Escalate any conflicts before release. Never rewrite published history without explicit authorization.

For each new checkout, configure the account identity and checks before committing. Commits carry the account’s handle as their name and are not signed, because GitHub marks signatures from keys it doesn’t know as unverified. Set GITHUB_NOREPLY to the account’s GitHub no-reply address privately in the shell.

```sh
git config --local user.email "${GITHUB_NOREPLY:?Set the GitHub no-reply address first}"
handle=${GITHUB_NOREPLY#*+}
git config --local user.name "${handle%@*}"
git config --local core.hooksPath .githooks
git config --local commit.gpgsign false
```

## Before pushing to main or releasing

Make releases with the `Release userscript` workflow, which runs the tests and publishes immediately. Run it only with explicit authorization.
