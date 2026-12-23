---
description: Reference for exhibit case files - every kind of check, step, measurement and option, with examples for visual, API, command, race-condition and deployed-site cases. Read before writing or fixing a case file.
user-invocable: false
---

# Case files

One JSON file per bug, in `.exhibit/cases/`. Unknown names are refused, with an explanation.

```json
{
  "id": "SHOP-142",
  "title": "On a small phone, the total bar covers the Pay now button",
  "before": { "ref": "main" },
  "after": { "ref": "HEAD" },
  "link": ["node_modules"],
  "serve": { "command": "npm start", "ready": "/health" },
  "criteria": [{ "id": "AC1", "text": "On a phone, Pay now can always be seen and pressed" }],
  "checks": [],
  "sweep": { "start": ["/"], "meant": ["/basket"] },
  "cause": { "kind": "layout", "what": "The total bar is fixed and the page leaves no room for it", "where": "style.css:13", "earliest": "page", "prevent": "Sweep every page at 320 px before merging a style change" },
  "notTested": [{ "what": "Bank transfers", "why": "The test bank was down.", "covers": ["E-3120b"] }]
}
```

| Field | Meaning |
|---|---|
| `before`, `after` | `{ "ref": … }` for a commit, branch or tag, `"WORKTREE"` for uncommitted work, or `{ "url": … }` on both for two deployed copies. Left out: where the branch left main, and `HEAD` |
| `setup` | A command run once in each version, such as `npm ci && npm run build` |
| `link` | Folders borrowed from your checkout instead of installed again. Do not use it if the change alters dependencies |
| `carry` | New files copied from the new version into the old one, so a new test can be seen to fail there |
| `serve` | How to start the app. It must listen on `$PORT`. It gets a fresh start for every run. `$EXHIBIT_TMP` is an empty folder for that run's data. Also `ready`, `env`, `cwd`, `timeout` (ms) |
| `runs` | How often to run each check on each version. 3 by default, 10 for `intermittent` |
| `redact` | Extra patterns to hide in text evidence |
| `browsers` | `["chromium", "webkit", "firefox"]`, for the whole case or one check. WebKit is the engine in Safari. Each needs `npx playwright install <name>` |
| `cause` | Why it happened. `kind`: `copy`, `missed`, `limit`, `race`, `error`, `data`, `layout`, `misread`, `dependency`, `setup`, `other`. `earliest`: `ticket`, `types`, `unit`, `api`, `page`, `people`, `live` |
| `retired` | A reason. `exhibit regress` then leaves the case out |

What every case shares, `serve`, `setup`, `link`, `redact`, `browsers` and `sweep`, can go once in `.exhibit/app.json`.

**The sweep** opens the rest of the app on both versions. It is on by itself when a case has a check on a page. `start`: where to begin. `follow`: whether to follow links (true). `limit`: how many pages (10). `widths`: `[320, 1280]`. `meant`: pages that should look different. `steps`: such as signing in first. `"sweep": false` turns it off, and the report says so. It never follows links that look like signing out or deleting.

## Checks

Every check has `id`, `title`, `role`, `kind` and `expect`. It may have `criterion`, `covers` (edge case ids) and `runs`.

- **`"role": "fix"`** must fail on the old code and pass on the new. It needs a `symptom`: what the old code does wrong, measured. The symptom must be seen on the old code and gone from the new.
- **`"role": "guard"`** must not have got worse.
- **`"intermittent": true`** on a fix is for bugs that only happen sometimes. It asks for enough runs that luck is an unlikely explanation (under 5%).

`expect` and `symptom` are lists of `{ "that": what to measure, "of": on what, operator: value }`. Operators: `is`, `not`, `contains`, `lacks`, `matches`, `lt`, `lte`, `gt`, `gte`, and `"missing": true` for a field that should not be in the JSON at all. All of them must hold. If something cannot be measured, such as a selector that matches nothing, it counts as "could not check", not as the bug.

`"that": "error"` is the text of whatever stopped the steps. Use it when the bug itself blocks them: `{ "that": "error", "contains": "on top of it" }`.

### On screen: `"kind": "page"`

```json
{
  "id": "small-phone", "title": "Pay now is clear of the total bar", "role": "fix", "criterion": "AC1",
  "kind": "page", "path": "/basket", "viewport": [320, 568],
  "steps": [{ "scrollTo": 9999 }],
  "region": "main",
  "symptom": [{ "that": "covered", "of": "#pay", "is": true }],
  "expect": [{ "that": "covered", "of": "#pay", "is": false }]
}
```

A value to fill can come from the environment: `["#password", { "env": "TEST_PASSWORD" }]`.

**Steps:** `goto`, `click`, `dblclick`, `hover`, `fill` (`["#name", "Seán"]`), `select`, `press`, `waitFor`, `wait` (ms), `scrollTo` (pixels or a selector), `back`, `reload`, `offline` (true or false). Add `"times": 3` to repeat. Prefer `waitFor` to `wait`.

**Measurements**

| About one element (`of`) | |
|---|---|
| `text`, `value`, `count`, `visible`, `focused` | What it says, holds, how many, whether it shows |
| `attr` (with `name`), `style` (with `prop`) | An attribute or a computed style |
| `x`, `y`, `width`, `height`, `right`, `bottom` | Its box, in CSS pixels |
| `covered` | Is something else on top of any part of it? It must be scrolled into view |
| `overlaps` (`with` another selector) | Do the two boxes touch? |
| `clipped`, `lines`, `inViewport` | Is its content cut off, how many lines of text, is it all on screen |
| `contrast` | Text against background. 4.5 is the usual minimum, 3 for large text |

About the page: `title`, `url`, `overflowX` (pixels of sideways scrolling), `consoleErrors`, `failedRequests`, `requests` (`"to": "POST /orders"`), `error`.

**Pictures.** Taken in every run. Pixels that differ between runs of the same version are left out as noise, so no threshold needs tuning.
- `region`: where the change is meant to be. Changes outside it are reported.
- `"same": true` on a guard: nothing in this view may change at all.
- `mask`: selectors to cover, for private data. `fullPage`: the whole page, not only the visible part.

**Conditions:** `mock` (`[{ "url": "**/orders", "status": 500 }]`, or `json`, `body`, `delay` in ms, `"abort": true`), `clock` (`"2027-03-28T00:59:00Z"`), `timezone`, `locale`, `colorScheme`, `scale`, `touch`, `headers` (sent with every request the page makes, to any site), `storageState`.

### A request: `"kind": "http"`

```json
{
  "id": "two-at-once", "title": "The same booking sent twice makes one order", "role": "fix", "kind": "http",
  "steps": [
    { "path": "/orders", "headers": { "idempotency-key": "k1" }, "json": { "qty": 2 }, "times": 2, "parallel": true },
    { "name": "afterwards", "path": "/orders" }
  ],
  "symptom": [{ "that": "body.count", "is": 2 }],
  "expect": [{ "that": "body.count", "is": 1 }]
}
```

Steps take `method`, `path`, `headers`, `json` or `body`, `times`, `parallel`, `timeout`, `name`, and `save` (`{ "id": "body.id" }`, used later as `{{id}}`). Measure `status`, `statuses` (all of them, in order of size), `body`, `body.items[0].price`, `body.items.length`, `text`, `header` (with `name`), `ms` (the slowest). The last step is measured unless you add `"on": "afterwards"`.

### Anything else: `"kind": "command"`

A unit test, a script, a database query, a build.

```json
{ "id": "race", "title": "Never more seats sold than there are", "role": "fix", "intermittent": true, "runs": 12,
  "kind": "command", "server": true, "run": "node \"$EXHIBIT_CASE_DIR/crowd.mjs\"",
  "symptom": [{ "that": "json.sold", "gt": 3 }], "expect": [{ "that": "json.sold", "is": 3 }] }
```

It runs in that version's folder. Measure `exit`, `stdout`, `stderr`, `lines`, `json.path`, `ms`. `"server": true` starts the app first and gives its address in `$URL`. `$EXHIBIT_CASE_DIR` is the folder of the case file, so the same script runs against both versions.

## Mistakes to avoid

- **Checking the function when the bug is on the page.** If a customer sees a wrong price, check the price on the page.
- **Checking that something is absent, too early.** "No second order" is true before anything happens. Wait for the end first.
- **An expectation copied from the new code.** Take it from the ticket.
- **A symptom that is only "not the right answer".** Give the actual wrong value.
- **A test command that runs nothing.** Many test runners exit 0 when no test matches the name. Check the output names the test.
- **Only checking the example in the ticket.** Add a neighbour, or a fix that special-cases the example will pass.
