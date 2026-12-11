---
description: How Edgehound drives the Playwright MCP browser for exploratory testing (snapshots, evidence capture, viewports, dialogs, uploads, console/network checks) and how it writes durable @playwright/test specs (locators, web-first assertions, fault injection with page.route, clock control, multi-context concurrency, roles). Use when testing in a browser or writing Playwright tests.
user-invocable: false
---

# Playwright practices

## Part 1 - Exploring with the Playwright MCP tools

**See with snapshots.** `browser_snapshot` returns the accessibility tree with element refs; use those refs for clicks and typing. It's faster and more reliable than screenshots, and it doubles as an accessibility check: a button with no name in the snapshot is a bug.

**Core moves**
- Navigate: `browser_navigate`, `browser_navigate_back`, `browser_tabs` (new/select/close tabs for multi-tab cases)
- Act: `browser_click` (supports double-click for double-submit tests), `browser_type` (can submit, can type slowly to trigger key handlers), `browser_fill_form` (many fields at once), `browser_select_option`, `browser_press_key` (Tab/Shift+Tab/Enter/Escape for keyboard-only passes), `browser_hover`, `browser_drag`, `browser_file_upload`, `browser_handle_dialog` (accept/dismiss alerts/confirms; always handle them or the page blocks)
- Wait: `browser_wait_for` (text appears/disappears, or a short time). Prefer waiting for text over waiting for time.
- Layout: `browser_resize` to 320x640, 375x667, 768x1024, 1440x900
- Inspect: `browser_console_messages`, `browser_network_requests`, `browser_evaluate` (read `localStorage`, `document.title`, computed values, `navigator.onLine`; never use it to bypass the UI for the action under test)
- Evidence: `browser_take_screenshot` (full page when layout matters, element when it's one control). Files land in `.qa/playwright-output/`; copy or rename the ones you cite into `<run-dir>/evidence/F-<id>-<n>.png`.
- Setup: `browser_install` if the browser binary is missing.

**Evidence checklist for each finding**: snapshot excerpt or screenshot showing the wrong state, console lines with timestamps, the failing/odd request (method, URL, status, small body excerpt, scrubbed of secrets), viewport and account, and the repro count.

**Exploration heuristics while driving**
- After every action, ask: did the URL change sensibly? Did the page title change? Did focus go somewhere sensible? Any new console error? Any request fail or fire twice?
- Try the same action three ways: mouse, keyboard, and via direct URL.
- Interrupt flows: back, refresh, second tab, idle until session expiry where feasible.
- Inputs: use the exact values from the matrix; for any field you meet that isn't in the matrix, at minimum try empty, whitespace, max+1 and a unicode/emoji string.
- Logged-in state persists between sessions by default in Playwright MCP; for role-switching or clean-state checks, log out explicitly or use a new tab/context, and say which you did.

**What the MCP session is bad at** (hand to test-author as `spec` cases): forcing API errors/timeouts, controlling the clock or timezone, many-iteration repetition, precise race conditions, cross-browser matrices. Don't fake these by hand.

## Part 2 - Writing durable specs (@playwright/test)

**Locators**: `getByRole('button', { name: 'Save' })`, `getByLabel('Email')`, `getByText`, `getByTestId`. Never layout-coupled CSS/XPath.

**Assertions**: web-first and auto-waiting:
```ts
await expect(page.getByRole('alert')).toHaveText(/must be 255 characters or fewer/i);
await expect(page).toHaveURL(/\/orders\/\d+$/);
```
No `page.waitForTimeout()`. Use `expect.poll` for eventually-consistent backend checks.

**Data-driven edge cases**
```ts
const names = ["Seán Ó Briain", "O'Brien", "李小龙", "👩‍👩‍👧", "a".repeat(255)];
for (const name of names) {
  test(`profile saves name: ${JSON.stringify(name).slice(0, 30)} @edgehound @edge`, async ({ page }) => {
    await page.goto('/profile');
    await page.getByLabel('Full name').fill(name);
    await page.getByRole('button', { name: 'Save' }).click();
    await page.reload();
    await expect(page.getByLabel('Full name')).toHaveValue(name);
  });
}
```

**Fault injection**
```ts
await page.route('**/api/orders', r => r.fulfill({ status: 500, body: '{"error":"boom"}' }));
await page.route('**/api/orders', r => r.abort('timedout'));
await page.route('**/api/orders', async r => { await new Promise(f => setTimeout(f, 8000)); await r.continue(); });
await page.route('**/api/items', r => r.fulfill({ json: [] }));          // empty state
await page.route('**/api/items', r => r.fulfill({ body: '{"items": [' })); // malformed JSON
await context.setOffline(true);
```

**Time and locale**
```ts
test.use({ timezoneId: 'Europe/Dublin', locale: 'ga-IE' });
await page.clock.install({ time: new Date('2026-03-29T00:59:30Z') }); // just before Irish DST jump
await page.clock.fastForward('01:00');
```

**Concurrency**
```ts
const a = await browser.newContext({ storageState: 'auth/editor.json' });
const b = await browser.newContext({ storageState: 'auth/editor2.json' });
// both open the same record, both save; assert conflict handling, not silent overwrite
```
Double submit: `await btn.dblclick()` then assert exactly one request: count with `page.on('request')` or check the resulting records via API.

**Roles**: one `storageState` file per role created in a setup project; a table-driven test of role x URL/action asserting allowed/forbidden (UI *and* API via `request` fixture).

**Regression tests for open bugs**
```ts
test('WEB-456: total never negative with >100% discount @edgehound @regression', async ({ page }) => {
  test.fail(true, 'Open bug WEB-456 - remove when fixed');
  // ...
});
```

**Hygiene**: each test creates its own data (prefer API setup via `request`), unique names (`qa-${Date.now()}`), cleans up in `afterEach`, no dependence on test order, tags `@edgehound` plus `@regression`/`@edge`. Verify stability with `--repeat-each=3`. Run with `npx playwright test --grep @edgehound`.
