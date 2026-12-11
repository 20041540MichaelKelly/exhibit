---
description: Quick exploratory edge-case sweep of a live URL with Playwright, without needing a Jira ticket or repo. Use for "poke at this page", "smoke test this site", or "what breaks on this form?"
argument-hint: "<url> [focus, e.g. 'checkout form' or 'mobile layout'] [--minutes=30]"
---

# Edgehound quick explore

Target and focus: `$ARGUMENTS`  (default URL if none given: `${user_config.app_base_url}`)

This is the lightweight path: no full system map, no ticket filing unless asked.

1. Make a run dir `.qa/runs/<YYYYMMDD-HHMM>-explore-<slug>/` with `evidence/`.
2. **Recon (5 min, you):** open the URL with the Playwright MCP tools, take a snapshot, and inventory: pages/routes reachable from here, forms and their fields (types, `required`, `maxlength`, patterns visible in the accessibility tree), primary actions, auth walls. If this page belongs to a repo in the cwd, glance at the matching route/component for validation rules.
3. **Design (you):** read `${CLAUDE_PLUGIN_ROOT}/skills/edge-case-taxonomy/SKILL.md` and pick the 25-60 highest-value cases for what you saw, in a short matrix saved as `edge-case-matrix.md`. Always include: empty/whitespace/max-length/unicode inputs on every field, double submit, back/refresh mid-flow, 320px viewport, keyboard-only pass, console and network error sweep.
4. **Execute:** delegate to `browser-explorer` with the matrix as one or two charters (or run it yourself if the scope is tiny). Respect the time box (`--minutes`, default 30).
5. **Report:** summarise findings by severity with evidence paths and the cases that passed. Offer next steps: "file these in Jira" (hand off to `bug-reporter` in draft mode), "write regression specs" (`test-author`), or "run the full `/edgehound:qa` pass with a ticket".

Safety: if the URL looks like production and the user hasn't said it's safe, do read-only checks only (no submitting forms that create real data, no purchases, no messages).
