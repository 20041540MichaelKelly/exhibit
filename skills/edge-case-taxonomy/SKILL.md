---
description: Edgehound's edge-case catalogue and test-design techniques (boundary values, equivalence classes, state transitions, pairwise, SFDIPOT) with 200+ concrete edge cases across inputs, state, auth, network, time, data, UI, accessibility and i18n. Use whenever designing tests or asking "what could break?"
user-invocable: false
---

# Edge-case taxonomy

Walk every section. For each item ask: *does this apply here, what exactly would I enter or do, and what should happen?* Skip a section only with a written reason.

## A. Techniques (use all of them)
- **Boundary value analysis**: for every limit L test L-1, L, L+1, plus min, max, zero, one. Find real limits in code (validators, DB column sizes, `LIMIT`, config), not just the UI.
- **Equivalence partitioning**: one representative per valid and invalid class; never two from the same class unless the code branches inside it.
- **State transitions**: every valid transition, plus illegal ones (skip a step via deep link, go back after completion, repeat a terminal action, act on a deleted/archived item).
- **Decision tables / pairwise**: when 3+ factors combine (role x plan x flag x device), cover all pairs instead of all combinations.
- **CRUD + lifecycle**: create, read, update, delete, restore, and what happens to things that *reference* the item.
- **Zero, one, many, too many**: empty list, single item, page-size items, page-size+1, 10k items.
- **SFDIPOT (product elements)**: Structure, Function, Data, Interfaces, Platform, Operations, Time.
- **Change-based risk**: test what the diff touched, then its callers, then anything sharing its data.
- **Follow the data**: trace one value from input -> API -> storage -> every place it is displayed, exported, emailed or searched.
- **Error guessing from history**: what broke here before (Jira history, git log of the file, past incidents)?

## B. Text inputs
- Empty; only spaces; only tab/newline; leading/trailing whitespace (is it trimmed before validation *and* storage?)
- Exactly max length; max+1; 10x max; max length using multi-byte characters (UTF-8 byte limits vs character limits)
- Unicode: accents and fadas (Seán Ó Briain), apostrophes and hyphens in names (O'Brien, Smith-Jones), emoji (incl. ZWJ sequences like family emoji, skin tones), CJK, RTL (Arabic/Hebrew) mixed with LTR, combining characters (e + U+0301 vs é: equality and length), zero-width space/joiner, non-breaking space, full-width digits, homoglyphs (Cyrillic "а" in an email or username)
- Case sensitivity: "Admin" vs "admin" for usernames, emails, coupon codes, tags; Turkish dotless i
- Markup/injection as *data* (expect it to be shown literally, never executed): `<b>x</b>`, `<img src=x onerror=alert(1)>`, `"><svg onload=alert(1)>`, `{{7*7}}`, `${7*7}`, `' OR '1'='1`, `; DROP TABLE`, `../../etc/passwd`, `%00`, CRLF `\r\n` in headers/emails
- Spreadsheet formula injection in anything exported to CSV/Excel: `=1+1`, `+cmd`, `-1+1`, `@SUM(1)`
- Single name / very long name / name with numbers; titles and suffixes (Dr, Jr, III)
- Multi-line text: very long lines without spaces (overflow), 1000 lines, pasted rich text with hidden formatting

## C. Numbers, money, quantities
- 0, -0, 1, -1, smallest positive (0.01), max for the type, max+1 (int32 2147483647, JS `Number.MAX_SAFE_INTEGER` 9007199254740991)
- Decimals: 0.1+0.2 style float errors, more decimal places than allowed, rounding mode (half-up vs banker's), currency minor units (JPY has none, BHD has three)
- Locale formats: `1,000.50` vs `1.000,50`, spaces as thousand separators, leading `+`, leading zeros (`007`), scientific notation (`1e3`), hex (`0x10`)
- Non-numeric in numeric fields; `NaN`, `Infinity`; pasting `12abc`; arrow keys/scroll wheel changing a number input
- Money: discount > 100%, discount making total negative, stacking coupons, tax on zero, refund more than paid, currency switch mid-flow, price changing between cart and checkout
- Quantities: 0, negative, more than in stock, fractional where integer expected

## D. Dates and time
- Today, yesterday, tomorrow; midnight exactly; 23:59:59.999
- Month ends (Jan 31 + 1 month), Feb 29 in leap and non-leap years, Dec 31 -> Jan 1, week 53
- DST transitions (Europe: last Sunday of March and October; US: second Sunday of March, first Sunday of November): the missing hour and the repeated hour
- User timezone different from server timezone; UTC+14 and UTC-12; half-hour zones (India +5:30, Newfoundland -3:30); traveller changing timezone mid-session
- Date formats: DD/MM vs MM/DD ambiguity (03/04), 2-digit years, ISO with and without offset
- Far past (1900, 1970-01-01 epoch, birthdays of 100+ year-olds), far future (2038-01-19 for 32-bit, 9999-12-31)
- End date before start date; same start and end; durations of 0 and of years
- Expiry: token/session/link/coupon/trial expiring *during* a flow; "valid until" inclusive or exclusive?
- Clock skew between client and server; scheduled jobs around midnight and DST

## E. Structured formats
- Email: plus addressing (a+b@x.com), subdomains, new TLDs (.photography), IDN domains, uppercase, trailing dot, consecutive dots, quoted local parts, 254-char max
- Phone: E.164 vs local, with/without country code, spaces/dashes/brackets, extensions, Irish 08x mobiles vs landlines
- URLs: with/without scheme, query strings, fragments, unicode, very long, `javascript:` scheme (must be rejected for links)
- Postcodes/Eircodes/ZIPs: with and without space, lowercase, countries without postcodes
- IDs: non-existent, deleted, belonging to another user/tenant, malformed, negative, UUID vs integer

## F. Files and uploads
- 0-byte file; exactly at the size limit; 1 byte over; huge (500MB+)
- Wrong extension vs actual MIME (renamed .exe to .jpg); double extensions (`a.jpg.exe`); no extension; uppercase extension
- Filenames with spaces, unicode, emoji, `../`, very long, same name as an existing file (overwrite? suffix?)
- Images: EXIF rotation, CMYK, transparent PNG, animated GIF, SVG with script, 1x1 and 10000x10000 pixels, HEIC from iPhones
- Corrupt files, password-protected PDFs/zips, zip bombs (only where safe to test)
- Multiple files at once; cancelling mid-upload; network drop mid-upload; upload then navigate away

## G. State, flow and concurrency
- Double-click / double-submit (two requests? two records? two charges?)
- Back button after submit; refresh on a POST result page; refresh mid-wizard; deep link to step 3 without steps 1-2
- Multiple tabs: same form in two tabs; logout in one tab then act in another; edit in both and save both (lost update?)
- Two users editing the same record; optimistic locking/version conflicts; deleting something another user is viewing
- Session expiry mid-form (is the input preserved after re-login?)
- Undo/redo; cancel halfway; draft autosave; leaving with unsaved changes (warning?)
- Retries: user clicks again after a slow response; idempotency of payments and emails
- Optimistic UI: server rejects after UI already shows success; rollback shown?
- Feature flag on/off/toggled mid-session; A/B variant mismatch between client and server

## H. Auth, permissions and privacy
- Every role x every action (including "no role", guest, suspended, deleted user, admin impersonating)
- Direct URL access to pages/APIs above your role; hidden button but working API endpoint
- IDOR: change an ID in the URL/API body to another user's or tenant's resource
- Role or plan changed while logged in (downgrade mid-session); permission revoked while a page is open
- Login: wrong password lockout, password with spaces/unicode/max length, paste into password field, SSO vs password account with the same email, email case variations
- Logout really invalidates the session (back button, other tabs, API with old token)
- Password reset: link reuse, expired link, link for a changed email, rate limiting
- Sensitive data in URLs, page titles, browser storage, console logs, analytics calls, error messages; stack traces shown to users; autocomplete on sensitive fields
- Multi-tenant isolation in search, exports, notifications and caches

## I. Network and backend behaviour
- API returns 400/401/403/404/409/422/429/500/502/503/504: is each shown sensibly, recoverable, and not a blank screen?
- Timeout; very slow response (spinner forever? double submit?); connection drop mid-request; offline then back online
- Malformed or partial JSON; unexpected nulls; extra fields; missing optional fields; empty arrays vs null
- Huge responses (10k rows); pagination at 0, 1, page-size, page-size+1, last page, page beyond the end, items added/removed between pages
- Sorting stability with equal keys; filtering with no results; search with special characters, very long queries, leading/trailing spaces, accents vs no accents
- Rate limiting and retries with backoff; CORS errors; mixed content; third-party script failing to load (payments, maps, analytics, chat widgets)
- Caching: stale data after an update (CDN, service worker, client cache); cache busting after deploy

## J. Data lifecycle and integrity
- Legacy data: records created before this change (null new columns, old enum values, missing defaults)
- Delete something referenced elsewhere (soft vs hard delete, cascades, orphaned rows, broken links in emails)
- Archived/disabled items in lists, search, dropdowns, reports
- Unique constraints with different casing/whitespace; duplicates created by races
- Imports/exports round-trip: export then re-import yields the same data; encodings (UTF-8 BOM, Windows-1252); delimiters inside values
- Migrations: up and down, on large tables, with existing bad data
- Audit trail/history entries created for every change? Correct actor and timestamp?

## K. UI, layout and responsiveness
- Viewports: 320, 375, 414 (phones), 768, 1024 (tablets), 1280, 1440, 1920, ultrawide 2560+; portrait and landscape
- Browser zoom 200% and 400% (WCAG reflow); OS large text; very long translated strings (German ~30% longer); very short strings
- Overflow: long words/URLs/emails without spaces, long numbers, 50-item dropdowns, names that truncate (is the full value available on hover/focus?)
- Empty, loading, error, partial and "too many" states for every list and widget
- Modals: open over modals, scroll lock, closing with Escape/back button, focus return
- Dark mode, high-contrast mode, reduced motion; printing a page/receipt
- Sticky headers covering focused elements; virtual keyboards covering inputs on mobile

## L. Accessibility (WCAG 2.2 AA quick sweep)
- Keyboard only: every action reachable, logical tab order, visible focus, no keyboard traps, skip link
- Accessible names on every control (check the Playwright accessibility snapshot: buttons with no name, inputs without labels)
- Errors announced and associated with fields; not conveyed by colour alone
- Headings hierarchy, landmarks, page titles change on navigation (SPAs)
- Contrast of text and focus indicators; target size at least 24x24 CSS px
- Images have alt text (or are marked decorative); icons-only buttons have labels
- Dynamic updates (toasts, live search) announced via live regions; timeouts can be extended

## M. Browser and platform
- Chromium, Firefox, WebKit (Safari behaviour differs on dates, inputs, storage, autoplay)
- Cookies blocked/third-party cookies off; localStorage/sessionStorage unavailable or full; private mode
- Ad/tracker blockers removing analytics or third-party scripts the app depends on
- Autofill and password managers filling fields (does validation run? do hidden fields get filled?)
- Copy/paste with trailing whitespace or formatting; drag and drop; right-click/middle-click open in new tab on SPA links
- Slow devices (CPU throttling), slow 3G, flaky Wi-Fi

## N. Async, notifications and integrations
- Emails/SMS/push: sent once (not twice on retry), correct recipient, correct locale/timezone, links work and expire properly, unsubscribe works
- Webhooks: duplicates, out-of-order delivery, signature failures, receiver down
- Background jobs: retries, partial failure, job runs twice, job runs while the record was deleted
- Eventual consistency: UI shows stale state after action; polling/websocket reconnects after sleep/offline

## O. Observability as a test oracle
On every page and action, treat these as failures even if the UI looks fine:
- Console errors, unhandled promise rejections, React/Vue warnings (keys, hydration mismatch), CSP violations
- Network 4xx/5xx that the UI swallowed; duplicate requests; requests that leak PII in query strings
- Missing or wrong analytics/audit events if the ticket mentions them

## P. Domain prompts (ask which apply)
E-commerce (stock, cart merge after login, price changes, coupons, refunds), SaaS billing (plan limits, proration, seat counts, trial end), scheduling/calendars (recurrence, timezones, all-day events, overlaps, cancellations), messaging (ordering, unread counts, mentions, attachments, blocking), forms/wizards (conditional fields, saved drafts), search (relevance, typos, synonyms, empty query), maps/location (permissions denied, no GPS, borders), media (autoplay, codecs, captions), ads/CTV (VAST errors, empty ad pods, frequency caps, tracking pixels fired once).
