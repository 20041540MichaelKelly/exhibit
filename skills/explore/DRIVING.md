# Driving the browser by hand

For the `browser_*` tools that come with Exhibit.

**See with snapshots.** `browser_snapshot` returns the accessibility tree with element refs; use those refs for clicks and typing. It's faster and more reliable than screenshots, and it doubles as an accessibility check: a button with no name in the snapshot is a bug.

**Core moves**
- Navigate: `browser_navigate`, `browser_navigate_back`, `browser_tabs` (new/select/close tabs for multi-tab cases)
- Act: `browser_click` (supports double-click for double-submit tests), `browser_type` (can submit, can type slowly to trigger key handlers), `browser_fill_form` (many fields at once), `browser_select_option`, `browser_press_key` (Tab/Shift+Tab/Enter/Escape for keyboard-only passes), `browser_hover`, `browser_drag`, `browser_file_upload`, `browser_handle_dialog` (accept/dismiss alerts/confirms; always handle them or the page blocks)
- Wait: `browser_wait_for` (text appears/disappears, or a short time). Prefer waiting for text over waiting for time.
- Layout: `browser_resize` to 320x568, 375x667, 768x1024, 1440x900. `browser_emulate_media` for dark mode
- Inspect: `browser_console_messages`, `browser_network_requests` (and `browser_network_request` for one in full), `browser_evaluate` (read `localStorage`, `document.title`, computed values, `navigator.onLine`; never use it to bypass the UI for the action under test)
- Evidence: `browser_take_screenshot` (full page when layout matters, element when it's one control). Always give a `filename` with the whole path, such as `.exhibit/work/<name>/1-saved-but-refused.png`. A bare name lands in the middle of the person's project, and no name leaves a dated file in `.exhibit/browser/`. Look at each picture for private details before you use it.
- Setup: it uses the Google Chrome on this machine. If there is none, `npx playwright install chrome` adds it. Ask first: that installs a program.

**Evidence checklist for each finding**: snapshot excerpt or screenshot showing the wrong state, console lines with timestamps, the failing/odd request (method, URL, status, small body excerpt, scrubbed of secrets), viewport and account, and the repro count.

**Exploration heuristics while driving**
- After every action, ask: did the URL change sensibly? Did the page title change? Did focus go somewhere sensible? Any new console error? Any request fail or fire twice?
- Try the same action three ways: mouse, keyboard, and via direct URL.
- Interrupt flows: back, refresh, second tab, idle until session expiry where feasible.
- Inputs: for any field you meet, at least try empty, whitespace, max+1 and a unicode/emoji string.
- Logged-in state persists between sessions by default in Playwright MCP; for role-switching or clean-state checks, log out explicitly or use a new tab/context, and say which you did.

**What driving by hand is bad at:** forcing errors and timeouts, setting the clock, repeating something many times, exact races, other browsers. Do not fake these. Put them in an Exhibit case: `mock`, `clock`, `runs`, `parallel` and `browsers` are made for them (see the `case-file` skill).
