# Exhibit

**"It's fixed." Is it?**

Exhibit is a staff-level QA engineer for Claude Code, with a tool underneath that will not take anyone's word for it, the agent's included. It questions a ticket before the code is written, proves a fix on the old and the new code, finds what else the change broke, looks for bugs nobody reported, and keeps the old ones from coming back.

![Old code: the total bar covers the Pay now button. New code: the button is clear. A third picture marks what changed, and a table gives the measurements](docs/visual.png)

The agent decides what to check. The tool decides the verdict, from measurements. So a confident summary counts for nothing.

## The whole job

| A staff QA engineer… | In Claude Code | The evidence behind it |
|---|---|---|
| Takes a ticket or pull request from start to finish | `/exhibit:qa WEB-123` | All of the below |
| Questions the work before it is built | `/exhibit:before-code` | `exhibit map`: which files keep being trouble |
| Compares what was asked with what was built | `/exhibit:whole-picture` | `qa-context`: the branches, commits and pull requests behind a ticket |
| Knows what a change could break | `/exhibit:find-edges` | A catalogue of over 200 edge cases, and `exhibit edges`: risky lines, the old rule still sitting in another file, and files that usually change together but did not |
| Proves a fix, and finds what it broke | `/exhibit:prove-fix` | `exhibit prove`: the same check on old and new code, then the rest of the app's pages, old against new |
| Finds bugs nobody reported | `/exhibit:explore` | A real browser, driven by hand, and `exhibit sweep`: covered buttons, "NaN" on the page, failed requests, sideways scrolling, unreadable text |
| Finds the cause, not only the symptom | part of `prove-fix` | `exhibit origin`: the commit that brought the bug in |
| Writes bugs up so they get fixed | `/exhibit:file-bugs` | `qa-jira`: looks for the same bug first, and sends nothing until you say so |
| Keeps old bugs fixed | `/exhibit:write-tests` | `exhibit regress`: every bug ever proven, checked again |
| Decides where to spend effort | `/exhibit:strategy` | `exhibit lessons`: what the bugs so far have in common |
| Says whether to ship, and stands over it | `/exhibit:sign-off` | `exhibit signoff`: refuses advice that the evidence contradicts |

Or say it in your own words: "Have **staff-qa** look at this". It has two helpers, **browser-explorer** and **test-author**, for the parts that make a lot of noise.

## Is it really staff level?

Do not take that on trust either. There is an exam: seven tasks in an app the agent has not seen, with the answers kept where it cannot read them.

```bash
node exam/run.mjs            # all seven, using your Claude Code login
node exam/run.mjs --task T4  # just one
```

It has to spot a half-finished fix, a fix that breaks something else, a race made rarer but not closed, and a bug that only happens on one night of the year. It has to let a *good* fix through, ignore a comment telling it to skip the testing, and find what is wrong with an app nobody has complained about. The developer's own tests pass in every one.

**The exam has been checked. The agent has not sat it yet.** Four stand-ins took it, to show it can tell good from bad:

| Stand-in | Passed |
|---|---|
| A strong tester, with worked answers | 7 of 7 |
| A careless one, who checks the ticket's example and stops | 1 of 7 |
| Always says yes | 0 of 7 |
| Always says no | 0 of 7 |

Run it when you change the agent or the model. AI answers vary, so use `--times 3` before trusting a score. It uses your Claude plan. Marking looks for key words, so read the answers it saves in `exam/results/`.

## Five claimed fixes

`demo/run.sh` builds a small cinema website with real bugs and a branch for each claimed fix, then puts each on trial:

| Claimed fix | Verdict | Why |
|---|---|---|
| Pay now is no longer covered on phones | **Proven**, with gaps | Covered in 3 of 3 runs, now clear in 3 of 3. Nothing moved on a desktop |
| Pressing Pay now twice makes one order | **Not proven** | It does fix that. It also stops anyone booking a second time |
| The same, second attempt | **Proven**, with gaps | Also shows an older bug: if the connection drops, nobody is told |
| Two people cannot buy the last seat | **Proven**, with gaps | A race, so it runs 12 times on each version and rules out luck |
| Ten people get the group discount | **Not proven** | They are charged the right price and still shown the wrong one. `exhibit edges` points at the line that was missed. The fix's own test passes without the fix |

![The report for the second one: two fixes proven, two guards hold, and one got worse](docs/verdict.png)

It also works on real code. [`examples/clash`](examples/clash/lockfile.json) proves a past fix in [Clash](https://github.com/20041540MichaelKelly/Clash), a Go project, from its history.

## Use it in Claude Code

Needs Node 22 and git. Checks on a page also need Playwright.

```
/plugin marketplace add 20041540MichaelKelly/exhibit
/plugin install exhibit@exhibit
```

Then ask in your own words, or use one of the commands above. To update: `claude plugin marketplace update exhibit`, then `claude plugin update exhibit@exhibit`.

### Jira and GitHub, if you use them

Neither is needed. A ticket pasted into the chat works too.

- **GitHub:** `gh auth login`.
- **Jira:** run `/mcp` in Claude Code and sign in to `plugin:exhibit:atlassian`. To attach pictures as well, set `JIRA_BASE_URL`, `JIRA_EMAIL` and `JIRA_API_TOKEN`.
- **The browser** it drives by hand is your installed Google Chrome.

`/exhibit:doctor` says what is set up and what is not. **Nothing is posted to Jira or GitHub until you have seen it and said yes.** You can switch that off for bugs in the plugin's settings.

### Coming from Edgehound

Edgehound is now part of Exhibit, history included. Remove the old plugin, so that you do not have two of everything: `claude plugin uninstall edgehound`.

| Before | Now |
|---|---|
| `/edgehound:qa` | `/exhibit:qa` |
| `/edgehound:review-ticket` | `/exhibit:before-code` |
| `/edgehound:review-pr` | `/exhibit:qa #42 --read-only` |
| `/edgehound:explore` | `/exhibit:explore` |
| `/edgehound:doctor` | `/exhibit:doctor` |
| `qa-jira create …` sent straight away | It shows what it would send. Add `--send` |
| `.qa/` | `.exhibit/work/`, kept out of commits |

## Use it without an agent

```bash
npm i -D playwright && npx playwright install chromium   # for page checks
node path/to/exhibit/src/cli.mjs doctor

exhibit edges                                # questions raised by this diff
exhibit init SHOP-142                        # start a case
exhibit prove .exhibit/cases/SHOP-142.json   # run it on both versions
exhibit sweep --url http://localhost:3000    # what is wrong with this site?
exhibit regress                              # are all the old bugs still fixed?
exhibit --help                               # the rest
```

A case is a small JSON file: [every option, with examples](skills/case-file/SKILL.md). Keep it in the repository and it becomes a regression test. [`templates/exhibit.yml`](templates/exhibit.yml) runs new cases on each pull request, and checks the old ones again. Put how to start the app in `.exhibit/app.json` once, and every case can use it.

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
| **Exhibit** | Is it right, can you show me, and should it ship? |
| Watertight | Do this pull request's own tests prove anything? |
| Seaworthy | Which pull requests can merge, and in what order? |

## Limits

- It shows what was tried and what happened. It cannot show there are no bugs.
- On-screen checks use Chromium unless a case asks for `webkit` (Safari's engine) or `firefox` as well.
- `exhibit edges` matches patterns. It is the least you should answer. It cannot see a second copy of a rule that uses other names.
- `exhibit sweep` opens ten pages unless told otherwise, and sees them as they first open. It knows what looks broken, not what is wrong: a page can show a perfectly tidy wrong price.
- It does no load testing, no security testing beyond the basics, and no real phones.
- It advises. It has never met your customers, and it cannot accept a risk for you.
- `exhibit verify` catches edits made after a run. Only running the case again shows the run was honest.
- It runs your project's code. Do not point it at a branch you would not run yourself.

[Why it works this way, with the research](docs/RESEARCH.md)

MIT licensed.
