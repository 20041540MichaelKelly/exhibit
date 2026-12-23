---
description: Say whether a change or release should ship, with what has been shown, what has not, and what was found, in a form that is checked against its evidence. Use for "can we ship this?", a release or pull request sign-off, or a go / no-go.
argument-hint: "[pull request, branch or release]"
---

# Sign-off

Judgement on top of evidence, with the two kept visibly apart.

1. **Collect the evidence** for the code as it is now. No run yet? Do `prove-fix` first. For a release, also run `exhibit regress` and `exhibit sweep`.
2. **Match evidence to risk.** For each way this could really hurt someone: which run shows it is handled? If none does, that is the headline.
3. **Weigh it.**
   - **ship**: shown to work, nothing worse, and what is not shown would not hurt much.
   - **ship-and-follow-up**: right, but something should be done soon after. Say what.
   - **do-not-ship**: what was asked for is not true yet, something got worse, or a serious risk has not been looked at. Name the one reason.

   A problem that was there before does not block a fix that is right. Report it, and say how urgent it is. A good fix should ship: do not hold it up for tidiness.
4. **Ask about afterwards.** What would tell us it is going wrong? Can it be switched off? Who hears about it?
5. **Write `.exhibit/signoff.json`:**

   ```json
   {
     "what": "DOC-12: Uploads over 25 MB are refused",
     "advice": "do-not-ship",
     "because": "The one reason that decides it, in plain words with the actual values.",
     "runs": [".exhibit/runs/DOC-12-20270601101500000"],
     "found": [
       { "title": "What goes wrong", "where": "src/file.js:12, or a page", "hurts": "Who, and how", "before": false }
     ],
     "notShown": ["Anything the runs do not already list"],
     "prevent": "The one change that would stop the next bug like this"
   }
   ```

   `before` is true if the problem was there before this change. `advice` is `ship`, `ship-and-follow-up` or `do-not-ship`.
6. **Check it:** `exhibit signoff .exhibit/signoff.json`. It refuses advice to ship that a run contradicts, evidence for older code, and edited evidence. It copies the gaps from the runs, so they cannot be left out, and writes `signoff.md`. If it refuses, change the advice or get the evidence. Do not word your way round it.

To file what was found, go on to `file-bugs`. To post the result on a pull request, show the text first and use `gh pr comment` only when they say yes. Never approve or block a pull request on someone's behalf.

Never write that something has no bugs. Write what was tried and what happened. You advise; a person decides, and a person accepts the risk.
