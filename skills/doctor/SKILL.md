---
description: Check that Edgehound's integrations are set up - Node/npx, Playwright MCP and browsers, Atlassian (Jira) MCP or API-token fallback, GitHub CLI auth, and the plugin's config values. Use when first installing Edgehound or when a QA run reports missing tools.
disable-model-invocation: true
---

# Edgehound doctor

Run each check, then print one table: Check | Status (OK / WARN / FAIL) | Fix.

1. **Node**: `node --version` (need 18+), `npx --version`.
2. **Playwright MCP**: are `browser_*` tools from the `playwright` server available in this session? If not, tell the user to run `/mcp` and check `plugin:edgehound:playwright`. Try `browser_navigate` to `about:blank`; if it says the browser isn't installed, call the `browser_install` tool or run `npx playwright install chromium`.
3. **Jira via Atlassian MCP**: are tools from the `atlassian` server available? If they're listed but unauthenticated, the fix is: run `/mcp`, select `plugin:edgehound:atlassian`, and sign in (OAuth in the browser). Then try a harmless read (e.g. list accessible resources / current user).
4. **Jira fallback**: `qa-jira whoami`. Needs env vars `JIRA_BASE_URL` (e.g. https://yourco.atlassian.net), `JIRA_EMAIL`, `JIRA_API_TOKEN` (create at id.atlassian.com > Security > API tokens). WARN, not FAIL, if the MCP route works. Note: the fallback is what attaches screenshots to tickets.
5. **GitHub**: `gh --version`, `gh auth status`. In a repo: `git remote -v` and `gh repo view --json nameWithOwner`.
6. **Playwright Test in the repo** (for regression specs): look for `playwright.config.*` and `@playwright/test` in package.json. WARN if missing (test-author will offer to set it up).
7. **Config**: show the values below; blank is fine.
   - app_base_url: `${user_config.app_base_url}`
   - default_jira_project: `${user_config.default_jira_project}`
   - auto_file_tickets: `${user_config.auto_file_tickets}`
   Change them with `/plugin configure edgehound@edgehound` (or the plugin's entry in `/plugin`).
8. **Run dir hygiene**: is `.qa/` git-ignored in this repo?

End with the one or two commands the user should run next, e.g. `/edgehound:qa PROJ-123` or `/edgehound:explore http://localhost:3000`.
