---
description: Testability review of a Jira story before or during development - finds ambiguous or missing acceptance criteria, rewrites them as Given/When/Then, lists the edge cases the team must decide on, and checks what's already been built against it. Use for "review this ticket", "is this ready for dev", "what's missing from PROJ-123".
argument-hint: "<JIRA-KEY> [--comment]"
---

# Edgehound ticket review

Ticket: `$ARGUMENTS`

Goal: catch bugs while they're still sentences. Read-only unless `--comment` is passed and the user approves the comment text.

1. **Read everything** about the ticket: fields, description, AC, comments, subtasks, parent epic, linked issues, attachments list. Use the Atlassian MCP tools, or `qa-jira get <KEY>` as fallback (see `${CLAUDE_PLUGIN_ROOT}/skills/jira-ticket-standard/SKILL.md`).
2. **Check for existing implementation** with `qa-context <KEY>` (branches, commits, PRs). If code exists, delegate a light pass to `context-cartographer` and fold its *Gaps* section into your review.
3. **Score readiness** against INVEST + testability: Is the user and goal clear? Is every AC observable and pass/fail-able? Are non-happy paths specified (validation, errors, empty, loading, permissions, limits)? Are non-functionals stated where they matter (performance, a11y, i18n, analytics, audit logging)? Dependencies and flags named? Out-of-scope stated?
4. **Produce**:
   - Readiness verdict: Ready / Ready with questions / Not ready
   - Problems with the current AC (quote, then say what's ambiguous)
   - Rewritten AC in Given/When/Then (keep intent; mark additions as `[proposed]`)
   - Edge cases needing a product decision (use `${CLAUDE_PLUGIN_ROOT}/skills/edge-case-taxonomy/SKILL.md`; aim for the 10-20 that actually matter here, each phrased as a question with a suggested default)
   - Test ideas the team should automate
   - If code exists: mismatches between ticket and implementation
5. Save to `.qa/reviews/<KEY>.md`. If `--comment` was passed, show the exact comment text and post it to the ticket only after the user says yes.
