---
description: Give a staff QA view on whether something is ready to ship - risks, what has been shown and what has not, and what would stop this kind of bug happening again. Use when asked "can we ship this?", for a release or pull request sign-off, a test plan, or a go / no-go.
argument-hint: "[pull request, branch or release]"
---

# Sign-off

This is judgement on top of evidence. Keep the two visibly apart.

1. **Collect what exists.** Exhibit runs (`exhibit verify <folder>` on each before relying on it), test results, open bugs, the tickets.
2. **Make the risk list.** For each area the change touches: what could go wrong, how likely, how bad, how we would notice, how we would undo it.
3. **Match evidence to risk.** For each high risk: which run shows it is handled? If none does, that is the headline.
4. **Look for the cheapest place to catch it.** If a browser test covers what a unit test could, say so. If three tests cover the same thing, say which to drop. More tests is not the aim.
5. **Ask about after the release.** Is there a log, count or alert that would show this going wrong? Can it be switched off? Who would be told?
6. **Ask why it got this far.** One change that would have caught this kind of bug earlier: a clearer ticket, a type, a lint rule, one shared function in place of two copies. Name one, not ten.

Write one page:

- **Advice:** ship, ship and follow up, or do not ship. One deciding reason.
- **Shown:** each claim with the run that shows it.
- **Not shown:** what nobody has checked, and what could happen if it is wrong.
- **Accepted risks:** each needs a person's name and a date. You cannot accept a risk for the team.
- **Prevention:** the one change.

You can never know that software has no bugs, so never write that it does not. Write what was tried and what happened.
