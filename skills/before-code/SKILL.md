---
description: Question a ticket, idea or design before any code is written, so the bug never gets built. Turns it into acceptance criteria with real examples, finds what it does not say, and says how it will be checked. Use for "is this ticket ready?", acceptance criteria, refinement, a design or API review, or when someone describes a feature they are about to build.
argument-hint: "[ticket, file, or a description in your own words]"
---

# Before the code

The cheapest bug to fix is the one in the sentence. A ticket is a starting point: the person's own words here are just as good.

0. **Read all of it.** For a Jira ticket: `qa-jira get WEB-123`, or the Atlassian tools. Comments count, because decisions are made there. `qa-context WEB-123` shows whether someone has already started. If they have, use `whole-picture` to compare.
1. **Say it back.** One sentence: who wants what, and why. If you cannot, that is the first problem.
2. **Look at what exists.** Find the code this will touch. `exhibit map` shows whether it has been trouble before. Look for a rule that is already written down somewhere else: a help page, a contract, an old test.
3. **Turn it into examples with real values.** "Large files are refused" hides ten questions. "A 25 MB file is accepted, and one byte more is refused with the message …" hides none. Cover the ordinary case, each side of every limit, and the case where the answer is no.
4. **Ask what it does not say.** Only what matters for this one:
   - What happens at nothing, one, the limit, and far too many?
   - Who must *not* be able to do this?
   - What if it is done twice, by two people at once, or halfway and then abandoned?
   - What about the data that is already there?
   - What does the person see when it goes wrong?
   - Which day does it happen on? Time zones, clock changes, month ends.
   - How will we know it is broken once it is live, and how do we turn it off?
5. **Ask whether it can be tested at all.** Can we set the date, force the failure, see the result? If not, that is part of the work.

## Give back

- **Ready, or not yet**, and the one thing that decides it.
- **Acceptance criteria**, numbered `AC1`, `AC2`…, each with its example. Use Given / When / Then if the team does. Keep what they meant, and mark what you added. Each must be able to fail. They go straight into a case's `criteria`.
- **Questions**, at most five, the most expensive first. Offer the answer you would assume, so a quick "yes" is enough.
- **How each will be checked**, and at which level. Prefer the cheapest one that would really catch it: types, a unit test, a request, the page.
- **The risk you would watch.**

Do not pad. A small change may need two criteria and no questions. If they want it kept, write it to `.exhibit/plans/<id>.md`. To put it on the ticket, show the exact comment first and send it only when they say yes.
