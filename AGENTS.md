# Busy Clawd Web

## Before repository work

Fetch the target branch from GitHub, check it out, fast-forward only, and verify HEAD against the live GitHub branch. Preserve local work. Stop and report any sync or verification failure. Read the synchronized AGENTS.md before edits, checks or development documentation. Repeat after resuming or changing branches.

## Privacy

Keep personal data out of the project and Git history. Use the project name and the connected account’s GitHub no-reply address for Git identity metadata only. Keep the address out of project files and commit messages. Do not include real names, personal addresses, account handles, identifying paths, prompts, chat content or session identifiers in changes, messages, trailers, branch names, logs, screenshots, fixtures, generated files or releases. Use synthetic data. Do not collect or transmit personal data.

Commits come from the connected account alone. Do not add co-author or sign-off trailers, AI attribution, or links to AI chats or sessions to commits or pull requests, even if a tool adds them by default. The commit hook blocks these in commits.

Review the staged diff, filenames, metadata and artifacts manually before committing or publishing. Automated checks cannot identify all personal data. Report suspected leaks without repeating them. Preserve required license notices. Escalate any conflicts before release. Never rewrite published history without explicit authorization.

For each new checkout, configure the local project identity and checks before committing. Set GITHUB_NOREPLY to the account’s GitHub no-reply address privately in the shell.

```sh
git config --local user.name "Busy Clawd Web"
git config --local user.email "${GITHUB_NOREPLY:?Set the GitHub no-reply address first}"
git config --local core.hooksPath .githooks
```

## Before pushing to main or releasing

Assess the entire outgoing diff by risk, even for a one-line fix. A change is significant if it affects behavior, composer detection, rendering, permissions, privacy, security, dependencies, builds, CI or release controls. Include substantial refactors and meaningful changes to test coverage. Use the full process for mixed or uncertain changes.

For routine edits such as typos, comments, formatting or documentation with no behavior or policy impact, inspect the diff, run relevant checks and keep the privacy checks above. Skip dedicated review agents and the full suite.

For significant changes, complete these steps in order before committing for main or releasing.

1. Simplify the changed code while preserving behavior.
2. Review the resulting diff and any affected bundle for correctness, privacy, permissions, CSP compatibility, regressions and test gaps. Use a fresh reviewer, such as a subagent, when the tool supports one. Otherwise do a separate pass and say so. Resolve findings and review the fixes.
3. Run `npm ci`, `npm test` and `npm run test:browser`. If `hooks/` or `types/` changed, also run `claude plugin test .` where available and report it if it could not run. Check the final staged diff and Git identity. Report the review outcome and tests without private details. Stop on unresolved findings or failed checks.

Reuse completed reviews and tests for identical changes. Every userscript release still requires a final live smoke test in a userscript manager on Claude.ai and inspection of the exact bundle and release notes for personal data. Block release on missing checks.

Make releases with the `Draft userscript release` workflow, which only creates a draft. Run the live smoke test on the file attached to the draft. Publish it only with explicit authorization.

After any authorized push, verify the remote main commit. GitHub Actions runs automated tests after pushes touching userscript inputs, tests or the workflow. It cannot judge significance or perform the pre-push reviews. Check the run when applicable and report any unavailable result.
