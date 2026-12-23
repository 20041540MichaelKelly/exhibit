---
description: Check that everything Exhibit can use is set up on this machine, and say how to fix what is not.
disable-model-invocation: true
---

# Is everything set up?

1. Run `exhibit doctor`. It checks Node, git, the browser, GitHub and Jira's settings.
2. Are the `browser_*` tools here? They let you drive a browser by hand. If not: `/mcp`, then look at `plugin:exhibit:playwright`. They need Google Chrome (`npx playwright install chrome`). Exhibit's own page checks use Playwright's Chromium (`npx playwright install chromium`). These are two different browsers, and one can work without the other.
3. **Jira is optional.** Either sign in through `/mcp`, `plugin:exhibit:atlassian`, or set `JIRA_BASE_URL`, `JIRA_EMAIL` and `JIRA_API_TOKEN` and run `qa-jira whoami`. The second can also attach pictures.
4. Is there an `.exhibit/app.json` saying how to start the app? If not, offer to write one from the project's own start command, and show it first.
5. Settings: app `${user_config.app_base_url}`, Jira project `${user_config.default_jira_project}`, file without asking `${user_config.auto_file_tickets}`. They are changed from `/plugin`.

Give one short table: what, whether it works, how to fix it. Say which gaps matter for what they want to do. End with the one command to try next.
