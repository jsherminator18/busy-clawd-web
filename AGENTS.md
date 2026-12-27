# Busy Clawd Web

## Before repository work

Fetch the target branch from GitHub, check it out, fast-forward only, and verify HEAD against the live GitHub branch. Preserve local work. Stop and report any sync or verification failure. Read the synchronized AGENTS.md before edits, checks or development documentation. Repeat after resuming or changing branches.

## Privacy

Keep personal data out of the project and Git history. Use the project name and the connected account’s GitHub no-reply address for Git identity metadata only. Keep the address out of project files and commit messages. Do not include real names, personal addresses, account handles, identifying paths, prompts, chat content or session identifiers in changes, messages, trailers, branch names, logs, screenshots, fixtures, generated files or releases. Use synthetic data. Do not collect or transmit personal data.

Review the staged diff, filenames, metadata and artifacts manually before committing or publishing. Automated checks cannot identify all personal data. Report suspected leaks without repeating them. Preserve required license notices. Escalate any conflicts before release. Never rewrite published history without explicit authorization.

For each new checkout, configure the local project identity and checks before committing. Set GITHUB_NOREPLY to the account’s GitHub no-reply address privately in the shell.

```sh
git config --local user.name "Busy Clawd Web"
git config --local user.email "${GITHUB_NOREPLY:?Set the GitHub no-reply address first}"
git config --local core.hooksPath .githooks
```

## Before every userscript release

1. Simplify the changed code first. Remove duplication and unnecessary complexity while preserving behavior.
2. Review the simplified diff and built userscript for correctness, privacy, permissions, CSP compatibility, regressions and test coverage. Resolve findings and review any fixes again.
3. Run npm ci and npm test. Smoke-test the final bundle in a userscript manager on Claude.ai. Inspect metadata and release notes for personal data. Record the checks and findings without private details. Block release on unresolved findings or missing checks.
