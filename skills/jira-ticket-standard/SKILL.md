---
description: Edgehound's standard for reading and writing Jira tickets - bug template, severity/priority scale, duplicate search (JQL), linking bugs to stories and PRs, and how to use the Atlassian MCP or the qa-jira command-line fallback (which also attaches screenshots). Use whenever reading, drafting, filing or commenting on Jira issues.
user-invocable: false
---

# Jira ticket standard

## Two ways to reach Jira
1. **Atlassian MCP** (preferred for reading/searching/creating): tools from the `atlassian` server (shown in `/mcp` as `plugin:edgehound:atlassian`). Authenticate once via `/mcp`. Use its search (JQL), get-issue, create-issue, edit, comment and link tools. If you need the cloud ID/site, call its accessible-resources tool first.
2. **`qa-jira` command** (fallback, and the way to **attach files**). Bundled with Edgehound, already on PATH. Needs `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` in the environment.
   ```
   qa-jira whoami
   qa-jira get PROJ-123                    # fields, AC, comments, links, subtasks, remote links
   qa-jira get PROJ-123 --json             # raw JSON
   qa-jira search 'project = PROJ AND statusCategory != Done AND text ~ "checkout total"' --max 20
   qa-jira create --project PROJ --type Bug --summary "[Checkout] Total goes negative when discount > 100%" \
       --description-file .qa/runs/<run>/tickets/F-003.md --priority High --labels edgehound,qa-found
   qa-jira comment PROJ-123 --file comment.md
   qa-jira attach PROJ-456 .qa/runs/<run>/evidence/F-003-1.png
   qa-jira link PROJ-456 PROJ-123 --type Relates
   qa-jira remote-link PROJ-456 https://github.com/org/repo/pull/42 --title "PR #42"
   qa-jira dev PROJ-123                    # PRs/branches/commits from the Jira development panel (best effort)
   ```
   Add `--dry-run` to any write command to print the payload instead of sending it. Descriptions are Markdown files; `qa-jira` converts headings, lists, bold, inline code, code blocks and links to Jira's format.

If neither works, write the drafts to disk and tell the user how to enable one route (`/edgehound:doctor`).

## Reading a ticket properly
Read: summary, type, status, priority, description, acceptance criteria (description section or a custom field: look for fields named like "Acceptance Criteria"), **all comments** (decisions live there), subtasks, parent/epic, issue links with their direction, components, labels, fix versions, attachments list, remote links, and the development panel. Note who the reporter and assignee are, for questions.

## Duplicate search (always, before drafting a create)
Run 2-3 searches and inspect the top hits:
```
project = <P> AND type = Bug AND statusCategory != Done AND text ~ "<2-4 distinctive words>"
project = <P> AND type = Bug AND component = "<component>" AND updated >= -90d ORDER BY updated DESC
project = <P> AND type = Bug AND statusCategory = Done AND text ~ "<words>" ORDER BY resolved DESC   (regressions)
issue in linkedIssues(<STORY-KEY>)
```
Open match -> add evidence as a comment instead of a new ticket. Closed match with the same symptom -> new bug, link "relates to" the old one, label `regression`.

## Severity (impact) vs priority (urgency)
| Sev | Meaning | Examples |
|-----|---------|----------|
| S1 Critical | Data loss/corruption, security or privacy breach, money wrong, core flow blocked for many users, no workaround | IDOR exposes other users' invoices; payment taken twice |
| S2 Major | Important feature broken or wrong for a significant group; workaround is painful | Can't save profile with an accented name |
| S3 Minor | Feature works with a reasonable workaround; edge-case input; clear UX defect | Error message unclear at max length |
| S4 Trivial | Cosmetic, copy, small layout issue | Button misaligned at 320px |
Map to Jira Priority (suggest, don't insist): S1 -> Highest, S2 -> High, S3 -> Medium, S4 -> Low. Accessibility blockers (keyboard trap, unlabeled primary control) are at least S2.

## Bug ticket template (Markdown description)
**Title:** `[Area] <Symptom> when <condition>`  (under ~90 chars; e.g. `[Checkout] Order total becomes negative when discount code exceeds 100%`)

```markdown
## Summary
One or two sentences: what's wrong and who is affected.

## Environment
- URL / env: https://staging.example.com (build abc1234 if known)
- Browser / viewport: Chromium 13x, 1440x900 (also seen on WebKit 375x667)
- Account / role: test user with role "Editor"; feature flag `new-checkout` = on

## Preconditions
- Cart contains 1x "Test Product" (EUR 10.00)

## Steps to reproduce
1. Go to /checkout
2. Enter discount code `TEST150` (150% off)
3. Click **Apply**

## Expected result
Discount is capped at the order value; total shows EUR 0.00 (per AC4 of PROJ-123).

## Actual result
Total shows **-EUR 5.00** and the **Pay** button stays enabled.

## Evidence
- Screenshot: F-003-1.png (attached)
- Console: `TypeError: Cannot read properties of undefined (reading 'amount')` at checkout.js:212
- Network: `POST /api/cart/discount` -> 200 `{"total": -500}`
- Repro rate: 3/3

## Impact
Customers could place orders with negative totals; finance reconciliation impact.

## Likely cause (from code review, unconfirmed)
`src/cart/applyDiscount.ts:48` applies the percentage without clamping; introduced in PR #42 (abc1234).

## Links
- Story: PROJ-123   - PR: https://github.com/org/repo/pull/42
- Found by Edgehound QA run 20261211-1430-PROJ-123, case EC-031
```
Fields: project (from the story, else the configured default, else ask), type Bug, priority from severity, labels `edgehound`, `qa-found` (+ `regression` when applicable), component(s) from the story, affects version if known. Link to the story ("relates to"), add a remote link to the PR, attach the evidence files.

## Spec-gap comment template (on the story)
```markdown
**QA questions from Edgehound (run <id>)**
1. <Question>? Today the build does <X>. Suggested default: <Y>. (Blocks: EC-012, EC-013)
2. ...
```

## Hard rules
- Never include secrets, tokens, passwords, cookies, or real customer personal data. Use test accounts' role names, not their passwords.
- Don't transition, assign, or change priority of existing issues unless the user asks.
- Creating, commenting, attaching and linking are visible to the whole team: only do them in file mode, after the user approves (or auto-filing is explicitly enabled).
