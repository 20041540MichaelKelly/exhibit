---
description: Find the edge cases a code change raises and rank them by risk. Use when asked what could break, what to test, for edge cases of a diff, pull request or feature, or before writing a case for exhibit.
argument-hint: "[branch or pull request]"
---

# Find edge cases

Start with the change, not with a generic list.

1. **Run `exhibit edges`** (add `--after WORKTREE` for uncommitted work). It reads the diff and asks a question for each risky kind of line. It is pattern matching: treat it as the least you must answer. It also points at the old version of a changed rule still sitting in another file, and at files that usually change together with these but did not this time. It cannot see a copy that uses other names.
2. **Ask what the diff does not show:**
   - Who else calls this? Search for every use of what changed.
   - Is the same rule worked out somewhere else, perhaps under other names: the browser and the server, the import and the export, the email?
   - What does the new code make possible that was not possible before? Do it twice, backwards, and from two tabs.
   - What was there before this change? Old rows, saved drafts, cached pages, links in old emails, the previous version of the app still running during a deploy.
   - Which error is not handled? A study of 198 failures in large systems traced 92% of the catastrophic ones to errors that were signalled and then handled badly. Make each error happen.
3. **Open the catalogue**, `${CLAUDE_PLUGIN_ROOT}/skills/find-edges/CATALOGUE.md`. It has over 200 cases by kind: text, numbers and money, dates, files, doing things twice, permissions, networks, old data, layout, accessibility, browsers, notifications. Read the sections this change touches, and pick what applies. For a change with no obvious shape, walk James Bach's seven and write a line for each: structure, function, data, interfaces, platform, operations, time.
4. **For anything with a number or a length**, take the limit from the code, the database and the ticket. If they disagree, that is your first finding. Test one below, on it, one above.
5. **When options combine** (role, plan, device, flag), do not test everything and do not guess. Put them in a file and run `exhibit pairs factors.json`. NIST found most failures come from one or two factors together, and hardly any need more than a few. Go beyond pairs only for money and safety.
   ```json
   { "role": ["guest", "editor"], "device": ["phone", "desktop"], "flag": [true, false], "never": [{ "role": "guest", "flag": true }] }
   ```
6. **For anything on screen**, check the ways pages usually break: text overlapping, something on top of something else, text cut off, a missing image, sideways scrolling. Widths: 320, and one pixel either side of each breakpoint. Then 200% zoom, a very long word, keyboard only, dark mode.
7. **Read the real limits out of the code**: every `if`, early `return`, `catch`, permission check and length in what changed is a branch somebody should go down.
8. **Rank them.** For each: how likely, how bad, who notices. High means money, lost data, access, or someone unable to finish.

Give back a table: edge case, why this change raises it, risk, and how it will be answered: a check in a case, a session in the browser, reading the code, a question for a person, or "not tested" with a reason. Give exact values: "a name of 256 characters", not "a long name". Every line needs a reason that points at this code. If a line would be true of any app, cut it.
