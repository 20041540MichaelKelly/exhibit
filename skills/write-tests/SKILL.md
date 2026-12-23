---
description: Turn proven bugs and important edge cases into lasting tests in the project's own suite, each shown to fail on the old code. Use for "add a regression test", "lock this in", "automate this", or when writing Playwright tests.
argument-hint: "[bug, case file, or area]"
---

# Tests that last

`exhibit regress` already rechecks proven cases. Write a test in the project's own suite when developers should see it fail while they work.

## Before writing

- **Follow what is there:** the folder, the names, the helpers, the way it signs in, the way it makes data. If the project has no such tests, suggest the smallest set-up and ask before adding anything.
- **Pick the cheapest level that would really catch it.** A rule about money is a unit test. Two requests at once is an API test. A covered button needs a browser.
- Look for a test that already covers this. Fixing a weak one beats adding another.

## Each test must earn its place

**Show that it fails without the fix.** A test nobody has seen fail is a guess. Exhibit can prove it, by carrying the new test back to the old code:

```json
{ "carry": ["tests/upload.spec.ts"],
  "checks": [{ "id": "own-test", "title": "The new test catches the old bug", "role": "fix", "kind": "command",
    "run": "npx vitest run tests/upload.spec.ts",
    "symptom": [{ "that": "stdout", "contains": "says Saved when refused" }, { "that": "exit", "is": 1 }],
    "expect": [{ "that": "exit", "is": 0 }] }] }
```

Then run it several times (`--repeat-each=5` in Playwright). If it comes and goes, it is not finished.

- Name it after what it protects, with the ticket: `WEB-123: a refused upload never says Saved`.
- Check what the person ends up with, and what was really stored.
- It makes its own data, cleans up, and does not care what ran before it.
- For a bug that is still open, mark it as expected to fail, with the ticket. It then speaks up on the day the bug is fixed.
- Never loosen a check to get to green. Never change the app's own code.

## In Playwright

- Find things the way a person does: `getByRole('button', { name: 'Save' })`, `getByLabel('Email')`. Not by position or style.
- Let it wait for you: `await expect(page.getByRole('alert')).toHaveText(/refused/i)`. Never `waitForTimeout`.
- One test for many values: `for (const name of ["Seán Ó Briain", "O'Brien", "李小龙", "a".repeat(255)]) test(…)`.
- Failures: `page.route('**/api/upload', (r) => r.fulfill({ status: 500 }))`, `r.abort('timedout')`, an empty list, half a piece of JSON, `context.setOffline(true)`.
- Dates: `page.clock.install({ time })` with `test.use({ timezoneId: 'Europe/Dublin' })`.
- Two people: two `browser.newContext()`s. Twice: `dblclick()`, then count the requests.
- Roles: one saved sign-in for each, and a table of who may do what, checked on the page **and** the API.

Say what you added, that each was seen to fail on the old code, and the one command that runs them.
