---
description: QA-focused review of a GitHub pull request - reads the diff and its linked Jira ticket, checks the change against the acceptance criteria, finds untested branches and risky edge cases, and optionally tests the preview deployment with Playwright. Use for "QA this PR", "what should I test in #123", "is this PR safe to merge".
argument-hint: "<PR-URL | #number> [--env=<preview-url>] [--test] [--comment]"
---

# Edgehound PR review

PR: `$ARGUMENTS`

1. **Pull the PR**: `gh pr view <pr> --json number,title,body,author,headRefName,baseRefName,state,url,files,commits,reviews,statusCheckRollup,labels` and `gh pr diff <pr>`. Note failing or skipped checks.
2. **Find the ticket**: Jira key in branch name, title, body or commit messages (`[A-Z][A-Z0-9]+-\d+`). Read it (Atlassian MCP or `qa-jira get`). No ticket? Say so; that is itself a finding for anything non-trivial.
3. **Map it**: delegate to `context-cartographer` with the PR and ticket. Use its traceability matrix and gaps.
4. **Hunt**: delegate to `edge-case-hunter` scoped to *the diff and its callers* (change-based risk). Ask for a `code-review` method column to be used generously: things provable by reading the code (missing null check, off-by-one in a loop bound, unhandled promise, missing auth middleware on a new route, migration without down/backfill, N+1 query).
5. **Test (optional, `--test` or `--env`)**: find the preview URL (`--env`, PR body, deployment status via `gh pr checks` / `gh api repos/{owner}/{repo}/deployments`), then delegate the top charters to `browser-explorer`.
6. **Output** `.qa/reviews/PR-<n>.md`:
   - Merge risk: Low / Medium / High, with reasons
   - AC coverage table (AC -> code -> test -> verified?)
   - Code-level QA findings with `path:line`
   - Missing tests (concrete test names to add)
   - Manual test checklist for the reviewer, ordered by risk
   - Browser findings (if tested)
7. `--comment`: draft a concise PR review comment (risk, top findings, test checklist) and post with `gh pr comment` only after the user approves the text. Never approve or request changes on the user's behalf.
