# Exhibit

**"It's fixed." Is it?**

Exhibit is a staff-level QA agent for Claude Code, with a tool underneath that will not take anyone's word for it. It runs the same check on the old code and the new code, on screen or behind the scenes. A fix is proven only if the check **fails on the old code, in the way the bug was described, and passes on the new code**, every time.

![Old code: the total bar covers the Pay now button. New code: the button is clear. A third picture marks what changed, and a table gives the measurements](docs/visual.png)

The agent decides what to check. The tool decides the verdict, from measurements. So a confident summary counts for nothing.

## Five claimed fixes

`demo/run.sh` builds a small cinema website with real bugs and a branch for each claimed fix, then puts each on trial:

| Claimed fix | Verdict | Why |
|---|---|---|
| Pay now is no longer covered on phones | **Proven**, with gaps | Covered in 3 of 3 runs, now clear in 3 of 3. Nothing moved on a desktop |
| Pressing Pay now twice makes one order | **Not proven** | It does fix that. It also stops anyone booking a second time |
| The same, second attempt | **Proven**, with gaps | Also shows an older bug: if the connection drops, nobody is told |
| Two people cannot buy the last seat | **Proven**, with gaps | A race, so it runs 12 times on each version and rules out luck |
| Ten people get the group discount | **Not proven** | They are charged the right price and still shown the wrong one. The fix's own test passes without the fix |

![The report for the second one: two fixes proven, two guards hold, and one got worse](docs/verdict.png)

It also works on real code. [`examples/clash`](examples/clash/lockfile.json) proves a past fix in [Clash](https://github.com/20041540MichaelKelly/Clash), a Go project, from its history.

## Use it in Claude Code

Needs Node 22 and git. Checks on a page also need Playwright.

```
/plugin marketplace add 20041540MichaelKelly/exhibit
/plugin install exhibit@exhibit
```

| Ask for | What happens |
|---|---|
| `/exhibit:prove-fix SHOP-142` | Reproduces the bug, writes the case, runs it on both versions, reports |
| `/exhibit:find-edges` | Lists the edge cases this change raises, worst first |
| `/exhibit:sign-off` | Ship or not, with what has been shown and what has not |
| "Have staff-qa check this" | A separate agent that did not see the fix being written, and has no editing tool |

## Use it without an agent

```bash
npm i -D playwright && npx playwright install chromium   # for page checks
node path/to/exhibit/src/cli.mjs doctor

exhibit edges                                # questions raised by this diff
exhibit init SHOP-142                        # start a case
exhibit prove .exhibit/cases/SHOP-142.json   # run it on both versions
exhibit verify .exhibit/runs/SHOP-142-…      # has anyone edited the evidence?
```

A case is a small JSON file: [every option, with examples](skills/case-file/SKILL.md). Keep it in the repository and it becomes a regression test. [`templates/exhibit.yml`](templates/exhibit.yml) runs new cases on each pull request.

## What counts as evidence

| | Visual bugs | Everything else |
|---|---|---|
| **Measured** | Covered, overlapping, cut off, line count, contrast, position, sideways scroll, text | Status, body, headers, time, exit code, output, and what was really saved |
| **Kept** | A picture from every run, a comparison, console errors, requests | The full exchange, the app's own output |
| **Told apart** | Changes that were meant, changes that were not, and flicker | The bug itself, some other failure, and a check that could not run |

Every run writes `report.html` (one file, opens anywhere), `report.md` (for the pull request or ticket) and the raw records, with a fingerprint of each. Passwords and keys are removed from text. They are **not** removed from pictures: use `mask`.

## Verdicts

- **Proven**: every fix check failed on the old code as described and passed on the new, nothing got worse, and every criterion has a check.
- **Proven, with gaps**: the same, with a list of what this does not show. This is the usual result, and an honest one.
- **Not proven**: with the reason. `not reproduced`, `wrong reason`, `not fixed`, `got worse`, `looks different`, `comes and goes`, `not enough runs`, `could not check`.

## Where it fits

| | Question |
|---|---|
| [Edgehound](https://github.com/20041540MichaelKelly/edgehound) | What bugs are in here? |
| **Exhibit** | Is this bug really fixed, and can you show me? |
| Watertight | Do this pull request's own tests prove anything? |
| Seaworthy | Which pull requests can merge, and in what order? |

## Limits

- It shows what was tried and what happened. It cannot show there are no bugs.
- Page checks use Chromium only.
- `exhibit edges` matches patterns in the diff. It is the least you should answer, and it cannot see what is missing.
- `exhibit verify` catches edits made after a run. Only running the case again shows the run was honest.
- It runs your project's code. Do not point it at a branch you would not run yourself.

[Why it works this way, with the research](docs/RESEARCH.md)

MIT licensed.
