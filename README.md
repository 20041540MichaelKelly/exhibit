# Edgehound QA

An autonomous QA team for **Claude Code**. Point it at a Jira ticket, a GitHub PR or a URL and it:

1. **Maps the whole picture.** Reads the Jira story, epic, comments, linked bugs and history, finds the PRs, branches and commits that implement it, reads the diff and the code around it, and writes a traceability matrix plus a list of *gaps* between what was asked and what was built.
2. **Hunts edge cases.** Boundary values, equivalence classes, state transitions, roles, pairwise, plus a 200+ item taxonomy (unicode and fadas, DST, double-submit, IDOR, 500s, empty states, 320px layouts, keyboard-only...). Everything is risk-ranked.
3. **Tests in a real browser** with the Playwright MCP server, capturing screenshots, console errors and failed network calls as evidence.
4. **Writes Jira tickets developers can fix on first read.** It checks for duplicates, links each bug to the story and the likely PR/commit, attaches screenshots, and only files after you approve.
5. **Locks it in** with durable `@playwright/test` specs, including what exploration can't reach (API failures, clock and timezone, multi-user races).

## The team

| Agent | Job |
|---|---|
| `context-cartographer` | Jira + GitHub + code -> `system-map.md` (traceability, gaps, risk heat map) |
| `edge-case-hunter` | System map -> `edge-case-matrix.md` + exploratory charters |
| `browser-explorer` | Runs charters with Playwright, logs `findings.md` + evidence |
| `bug-reporter` | Dedupes, drafts and (after approval) files Jira bugs with evidence and links |
| `test-author` | Turns cases and bugs into Playwright regression specs, runs them |

## Commands

| Command | What it does |
|---|---|
| `/edgehound:qa PROJ-123` | Full pipeline on a ticket. Also takes a PR URL, `#42`, or a URL. Flags: `--env=<url>`, `--file`, `--quick`, `--no-tests` |
| `/edgehound:explore https://staging.app.com "checkout"` | Quick edge-case sweep of a live page, no ticket needed |
| `/edgehound:review-ticket PROJ-123` | Testability review before dev: ambiguous AC, Given/When/Then rewrite, decisions needed |
| `/edgehound:review-pr #42 --test` | QA review of a PR against its ticket, optionally testing the preview deploy |
| `/edgehound:doctor` | Checks Playwright, Jira, GitHub and config setup |

You can also just ask in plain English ("QA WEB-512 on staging", "what could break in this PR?") and Claude will pick the right skill or agent.

Each run writes to `.qa/runs/<timestamp>-<key>/`: `system-map.md`, `edge-case-matrix.md`, `charter-log.md`, `findings.md`, `evidence/`, `tickets/`, `report.md`.

## Install

Requirements: Claude Code, Node 18+ (for `npx`), Python 3 (for the `qa-jira` helper), and the GitHub CLI `gh` (logged in with `gh auth login`).

**From GitHub (once this repo is pushed):**
```
/plugin marketplace add 20041540MichaelKelly/edgehound
/plugin install edgehound@edgehound
```

**From a local folder (try it out):**
```
unzip edgehound.zip -d ~/tools
claude --plugin-dir ~/tools/edgehound
```
or add it as a local marketplace so it's always on:
```
/plugin marketplace add ~/tools/edgehound
/plugin install edgehound@edgehound
```

Then:
1. Run `/mcp`, select **plugin:edgehound:atlassian** and sign in to Atlassian (OAuth).
2. If Playwright's browser isn't installed yet: `npx playwright install chromium`.
3. Run `/edgehound:doctor`.
4. Optional: set defaults with `/plugin` -> Installed -> edgehound -> Configure (default Jira project, app URL, auto-filing).

### Jira API token fallback (recommended, enables screenshot attachments)
```
export JIRA_BASE_URL=https://yourco.atlassian.net
export JIRA_EMAIL=you@yourco.com
export JIRA_API_TOKEN=...   # id.atlassian.com > Security > API tokens
```
Put these in your shell profile (not in the repo). The bundled `qa-jira` command then works: `qa-jira get PROJ-123`, `qa-jira search '<JQL>'`, `qa-jira attach PROJ-456 shot.png`, etc. Add `--dry-run` to any write.

## Safety defaults
- Never files, comments on, or links Jira issues without your approval (unless you turn on auto-filing **and** pass `--file`).
- Treats anything that looks like production as read-only unless you say it's safe.
- Never changes your application code, never uses real payment details, never writes secrets or customer PII into tickets or tests.

## Customising
Everything is Markdown. Edit `agents/*.md` to change behaviour, `skills/edge-case-taxonomy/SKILL.md` to add your domain's edge cases, and `skills/jira-ticket-standard/SKILL.md` to match your team's ticket template, fields and severity scale. Run `claude plugin validate .` after changes.

## Layout
```
.claude-plugin/plugin.json        manifest + user config
.claude-plugin/marketplace.json   lets this repo act as its own marketplace
.mcp.json                         Playwright MCP (local) + Atlassian Rovo MCP (remote)
agents/                           the five sub-agents
skills/                           commands (qa, explore, review-ticket, review-pr, doctor) + reference skills
bin/qa-jira                       Jira REST helper (get/search/create/comment/attach/link/dev)
bin/qa-context                    ticket/PR -> branches, commits, PRs, files (git + gh)
```

MIT licensed.
