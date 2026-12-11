---
description: How Edgehound traces a Jira ticket to its GitHub PRs, branches, commits and code (and back), to build the whole picture of a change - lookup order, gh/git commands, reading diffs for risk, and fallbacks. Use when connecting tickets to code or code to tickets.
user-invocable: false
---

# Context mapping: ticket <-> PR <-> code

## Start with the bundled helper
`qa-context <JIRA-KEY> [--repo owner/name] [--path /path/to/clone]` prints, as Markdown:
local branches and remote branches containing the key, commits whose message mentions it (all branches), PRs (open/merged/closed) whose title, body or branch mention it, and the files each PR changed. Run it first; then dig into whatever it found.

For a PR you already have: `qa-context --pr <number|url>` prints the PR's metadata, linked Jira keys found in it, checks, review state and changed files.

## Ticket -> code (lookup order; stop when you've found the implementation, but always do 1)
1. Jira dev panel: `qa-jira dev <KEY>` (or the Atlassian MCP issue data) lists linked PRs/branches/commits when the GitHub for Jira app is installed.
2. Remote links on the issue (`qa-jira get <KEY>` shows them).
3. `gh pr list --state all --search "<KEY>" --json number,title,url,state,headRefName,mergedAt,author --limit 50`
4. `git log --all --oneline -i --grep "<KEY>"` and `git branch -a --list "*<KEY>*"` (also try the lowercase key)
5. `gh search prs "<KEY>" --owner <org>` across the org when the repo is unknown; `gh search code` for feature flag names or i18n keys mentioned in the ticket.
6. Subtasks and linked issues often have their own PRs; repeat for each.
7. Still nothing: search the codebase for distinctive words from the ticket (route names, UI copy in quotes, API field names) with grep.

## Code -> ticket
Branch name, PR title/body, commit messages, and `git log -L` / `git blame` on the changed lines to find the earlier tickets that last touched the same code (great source of historical bugs).

## Reading a PR for QA risk
```
gh pr view <n> --json number,title,body,author,state,baseRefName,headRefName,files,commits,reviews,comments,statusCheckRollup,labels,url
gh pr diff <n>
gh pr checks <n>
gh api repos/{owner}/{repo}/pulls/<n>/comments --paginate     # inline review comments
```
If the PR isn't checked out locally, read files at the PR head with `gh api repos/{owner}/{repo}/contents/<path>?ref=<headRefName>` or `git fetch origin pull/<n>/head:pr-<n>` then `git show pr-<n>:<path>` (don't switch the user's working branch without asking).

Classify each changed file:
- **Entry points**: routes, controllers, resolvers, pages, CLI commands -> what users/clients can now do
- **Rules**: validators, schemas, permission/guard/middleware, feature-flag checks -> boundaries and roles for test design
- **Data**: models, migrations, queries, serializers -> legacy data, nulls, constraints, performance
- **Side effects**: emails, webhooks, jobs, payments, analytics, caches -> duplicates, retries, ordering
- **Shared code**: utils, hooks, base components -> blast radius; find callers with grep / "find references"
- **Tests**: what's covered, what's only happy-path, what was deleted or skipped (`.skip`, `xit`, `@Disabled`)
- **Config**: env vars, defaults, CI changes

For each risky function, read its callers (one level up at least) and its error handling. Note magic numbers, off-by-one comparisons (`<` vs `<=`), unchecked nulls, swallowed exceptions, missing awaits, timezone-naive date handling, string/number coercion, and any TODO/FIXME/HACK added in the diff.

## Historical bugs
`project = <P> AND type = Bug AND (component in (<components>) OR text ~ "<feature words>") ORDER BY created DESC` - plus `git log --oneline -- <changed files> | grep -iE "fix|bug|hotfix|revert"` for files with a history of fixes.

## When things are missing
- No Jira access: ask the user to paste the ticket; or derive intent from the PR description and say it's inferred.
- No GitHub/gh: use local git only; or ask for the PR diff.
- No repo: map from the ticket and the running app only, and mark section 2-3 of the map as "not available".
Always record in the map what you could not see, so the confidence of every later conclusion is clear.
