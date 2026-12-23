---
description: Prove whether a bug fix works. Reproduces the bug on the old code, runs the same checks on the new code, covers edge cases and produces a report with before and after evidence. Use when asked to prove, verify or QA a fix, for visual and non-visual bugs.
argument-hint: "[ticket, pull request, branch, or a description of the bug]"
---

# Prove a fix

Target: `$ARGUMENTS`. If it is empty, use the work on the current branch, uncommitted changes included.

1. **Check the machine:** `exhibit doctor`. If only the browser is missing, non-visual checks still work.
2. **Pin down the two versions.** Old is where the branch left main, unless told otherwise. New is `HEAD`, or `WORKTREE` for uncommitted work. For a pull request, fetch its branch and use that.
3. **Write down what was asked for.** Copy the acceptance criteria word for word into `criteria`. If there are none, write one sentence from the bug report and mark it as yours.
   For anything bigger than a small fix, use the `whole-picture` skill first: it finds what was asked for and never built.
4. **Reproduce the bug on the old code by hand** (if the ticket's own example does not show it, the ticket left something out: read the code, work out what would make it happen, and use that) and note the exact wrong value or measurement. That becomes the `symptom`. It is easier to describe what the code does now than to guess at a failing test, and it proves you are looking at the right bug.
5. **List the edge cases:** `exhibit edges`, then the `find-edges` skill.
6. **Write the case.** `exhibit init <ticket>` makes a starting point. The `case-file` skill has every option. Include:
   - at least one `fix` check for each thing that was asked for, at the level a user or caller sees it
   - at least one `guard` for what the change could have hurt
   - the high-risk edge cases, each named in a check's `covers`
   - `cause`: why it happened, the earliest place it could have been caught, and what would stop the next one. `exhibit origin <case>` finds the commit that brought it in
   - `notTested` for what you are leaving out, with an honest reason
   - `sweep.meant`: the pages that are supposed to look different
7. **Run it:** `exhibit prove .exhibit/cases/<ticket>.json`. After your checks it opens the rest of the app, old and new, and reports what got worse there
8. **Read the result:**

   | It says | It means | You do |
   |---|---|---|
   | proven | Wrong on the old code, right on the new | Look at the pictures too |
   | not reproduced | Your check passes without the fix | Your check is not testing the bug. Get closer to what the user sees |
   | wrong reason | The old code failed, but not like the ticket says | Usually a typo or bad set-up in the case. Read the raw record |
   | not fixed | Still wrong | Report it. Do not touch the check |
   | got worse, looks different | The fix broke something | Report it with both pictures |
   | comes and goes | It depends on something you do not control | Find out what. If the bug itself is a race, use `intermittent` |
   | not enough runs | Luck could explain it | Raise `runs`, or make the race easier to hit |
   | was already broken | Not this change's fault | Report it separately |
   | New problem on … | The sweep found something worse on another page | Look at its picture, then report it |

9. **Hand over** `report.md` for the pull request or ticket and `report.html` for the evidence. Commit the case file if the person wants it kept: `exhibit regress` checks it again on every release. Do not commit `.exhibit/runs/`.

If the question is whether to ship, go on to the `sign-off` skill. To put a test in the project's own suite, use `write-tests`. For a second opinion that has not seen how the fix was written, give this to the `staff-qa` agent.
