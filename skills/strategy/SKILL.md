---
description: Work out where a codebase is most likely to break and what to test, at which level, and what to stop testing. Use for a test strategy or test plan, "where are we weak?", "what should we test?", a coverage or flaky-test review, or a look back at bugs that got through.
argument-hint: "[area, release, or nothing for the whole project]"
---

# Where to look, and what to stop doing

A strategy is a choice. If it says "test everything", it is not one.

1. **Ask history:** `exhibit map` ranks files by recent changes and fixes. It is a hint about where, not why. A short history proves little.
2. **Ask the bugs:** `exhibit lessons` shows what the proven ones have in common, and the earliest place each could have been caught. Read recent fix commits as well.
3. **Ask the business:** what would hurt most? Money, lost data, access, being unable to finish. Something that rarely breaks and would ruin a customer's day still belongs at the top.
4. **Look at the tests there are.** For each important area: does a test fail if the code is wrong? What runs on every change, how long does it take, and which ones do people rerun without reading?
5. **Put each risk at the cheapest level that would really catch it.** Types or a lint rule, then a unit test, then a request, then the page. Use a browser for what only a browser shows. If two levels catch the same thing, keep the cheaper one.
6. **Look for the missing seams.** One rule worked out in two places, a date nobody can set, a failure nobody can force. Fixing one of those is often worth more than twenty tests.

## Give back one page

| Risk | How likely, how bad | Caught today by | Do |
|---|---|---|---|

- **The three things to do first**, each small enough for one pull request, with why.
- **What to stop:** tests that catch nothing, repeat another, or that people have learned to ignore.
- **What you chose not to cover**, and what would change your mind.
- **How we will know it worked:** one number, such as bugs that reached customers in this area.

Keep old bugs from coming back: `exhibit regress` checks every case again, so run it on each release. Retire a case with `"retired": "why"` when it no longer means anything. A suite nobody prunes becomes one nobody reads.
