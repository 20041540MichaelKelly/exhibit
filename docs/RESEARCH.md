# What makes a staff QA engineer, and how this agent does it

This is the reasoning behind Exhibit: what the evidence says, and what was built because of it. Papers marked *preprint* have not necessarily been peer reviewed. Where a choice is ours and not a finding, it says so.

## 1. The problem: "fixed" is often wrong

- In a study of Linux, OpenSolaris, FreeBSD and a commercial system, **at least 14.8% to 24.4% of the sampled fixes for released bugs were themselves incorrect** and affected users. Concurrency bugs were the hardest to fix properly. [1]
- AI agents add a second problem: they say they are finished when they are not. In a test of twelve models on code review tasks, **67.9% of runs did not read every file, and 80.4% of those incomplete runs gave a misleading final answer**, by claiming too much or by not mentioning the gap. Runs that overclaimed were about 1.8 times as likely to miss a planted defect. [2, preprint]
- A related study calls this false success: a claim of completion that the actual state of the system contradicts. Judges that read the transcript tended to be persuaded by the confident wording. [3, preprint]

**So:** the agent does not get to say "fixed". `verdict.mjs` decides, from recorded measurements. The report always lists what was not shown. `exhibit verify` works the verdict out again from the observations.

## 2. Proof for any fix: fail before, pass after

- SWT-Bench measures tests written from bug reports by whether they fail on the original code and pass on the fixed code. Used as a filter, such tests gave **over twice the precision** for one agent's fixes. [4]
- Asking a model directly for a failing test worked in only 3.6% of cases on one version of that benchmark. AssertFlip did much better by **first writing a test that passes on the buggy behaviour, then turning it round**: 43.6% on a verified set. [5, preprint]
- When generated bug tests go wrong, a common reason is ordinary set-up trouble: environment errors were 12.1% of all tests in one analysis and wrong API calls 10.2%. [6, preprint]

**So:** every fix check needs a `symptom`, the measured wrong behaviour, and it must be seen on the old code. That is AssertFlip's idea turned into a rule. A check that fails for another reason is reported as "wrong reason", and something that cannot be measured is never counted as the bug.

## 3. Proof for visual fixes

- Studies of app screenshots keep finding the same kinds of display bug: **overlapping text, components hidden behind others, and missing images**, varying by device. One found display issues in a "non-negligible portion" of 10,330 screenshots. [7]
- Playwright's own comparison waits for two identical pictures, turns animations off and lets you mask what changes, because raw picture comparison is noisy. It needs a stored baseline and a tolerance you choose. [8]

**So:** a visual fix needs a number *and* a picture. The number (`covered`, `overlaps`, `clipped`, `lines`, `contrast`, `overflowX`) is the proof. The picture is there so that a person can disagree. The old code is the baseline, so there are no stored pictures to go stale. Pixels that differ between two runs of the *same* version are treated as noise, which replaces the usual guessed tolerance (our design). Changes outside the area that was meant to change are pointed out.

## 4. Proof for non-visual fixes

- In 198 failures of large distributed systems, **92% of the catastrophic ones came from handling an error badly after it had been signalled**, sometimes with an empty handler or a TODO. [9]
- Developers say the most useful things in a bug report are **steps to reproduce, stack traces and test cases**. Those are also what reporters find hardest to supply. [10]

**So:** request and command checks keep the full exchange, the app's own output and the steps, for each version. Checks look at the end state (how many orders exist), not at whether a call returned 200. Error handling is the first thing `exhibit edges` looks for.

## 5. Bugs that come and go

- The top three causes of flaky tests in the best-known study are **waiting for something asynchronous, concurrency, and test order**. [11] In UI tests, waiting accounted for 45.1% of 235 cases. [12]
- How many repeats are enough depends on the test. One study suggests five or fewer reruns to see whether a *failure* is flaky. [13] Another found it would take about 170 runs to be 95% sure that a *passing* test is not. [14]

**So:** the app is started afresh for every run, and old and new take turns, so nothing carries over and slow drift hits both alike. Three runs is the default because three failures out of three, then none out of three, has a 1 in 20 chance of being luck (Fisher's exact test). That is arithmetic, not a finding, and it assumes runs are independent. Races are marked `intermittent` and must pass the same test at whatever rate the bug really shows. Three clean runs do **not** show that a new, rare failure is absent.

## 6. Finding edge cases

- NIST's work on real failures found that **most involve one or two factors together, with fewer and fewer needing more, and none or almost none beyond six**. [15] So testing every pair is a good bargain, and testing everything is rarely needed.
- James Bach's Heuristic Test Strategy Model gives prompts for what to cover: structure, function, data, interfaces, platform, operations and time. It also makes the point that testing can never "verify" quality, only inform a view of it. [16]

**So:** `exhibit edges` turns the diff into questions, the same ones every time, so none can be dropped quietly. Unanswered high-risk ones appear in the report. `exhibit pairs` builds the combinations. The skill adds what a pattern matcher cannot see, such as a second copy of the same rule. The list of patterns is ours, from experience and the sources above. It has not been measured for how many real bugs it would have caught.

## 7. Knowing where to look

- Counting how much a file has changed predicts bugs poorly. Counting it **relative to things like its size** predicted them well in Windows Server 2003. [18]
- Past trouble predicts more trouble. By following recent faults, one study narrowed attention to a small part of a project, usually **10% of the files**. [19] A later paper found that simply **ranking files by their number of bug-fix commits** did about as well, and that Google went on to use it. [20]
- Files that change together tend to need changing together. After a first change, one tool could name **26% of the other files** that needed to change, and **30% of its suggestions were right**. [21]

**So:** `exhibit map` counts recent changes and gives fixes three times the weight. The weights are ours. `exhibit edges` speaks up when a file that nearly always changes with this one did not, going by at least five shared changes and 80% of the total. It asks a question, because history like this is wrong more often than it is right. It also looks for the old version of a changed rule elsewhere in the code. That part is our own idea. Replayed over 39 commits in four real projects, it raised 3 questions, all worth asking. That shows it is quiet, not how much it catches.

## 8. Finding what nobody reported

- In one experiment, 90-minute sessions of exploratory testing **found significantly more defects than following written test cases**, of varying difficulty and severity. [22] It is weak at showing that requirements were met, so practitioners recommend both. [23]
- In 2026, 95.9% of a million home pages had accessibility failures a machine can detect. Six kinds make up about **96% of them**: faint text, pictures without descriptions, fields without labels, empty links, empty buttons, and no language set. [24] A machine can find only some of the failures there are: WebAIM once put it at about a quarter. [25]

**So:** the `sweep` does what a machine is good at, on every page, on the old and the new code, so new problems stand apart from old ones. The `explore` skill does the rest: short tours, each with one question.

## 9. Keeping them fixed

- A study of Windows found that bugs are reopened mainly for three reasons: **the fix was poor, the bug came back after later changes**, or the way bugs were handled. [26]

**So:** each proven bug leaves a case behind, and `exhibit regress` checks them all again. `exhibit origin` finds the commit that brought one back.

## 10. The staff part

GitLab's framework for a staff engineer in test asks for risk analysis, input on test strategy, efficient coverage and removing duplicate tests. [17] Current job adverts for staff and principal roles add **strategy across teams, root-cause analysis with preventive action, and quality practices early in development**. [27, 28] That is judgement more than tools. The rest of this list is our reading of the role, drawn from the evidence above.

| Quality | Where it is |
|---|---|
| Gets involved before the code | `before-code`: criteria with real examples, and the questions nobody asked |
| Understands the need before testing | Criteria are copied from the ticket. One with no check stops the verdict |
| Reproduces before believing | `symptom` on the old code. If the ticket's example does not show it, the agent has to find the condition |
| Finds the cause, and its copies | `cause` in every case, `origin`, the forgotten-copy search |
| Puts effort where the risk is | `map`, risk-ranked edge cases, `strategy` |
| Tries to break the fix | Guards, edge cases, and "what does this make possible that was not possible before?" |
| Checks what else was affected | The sweep, on every case with a page |
| Finds what nobody asked about | `explore` |
| Shows, does not tell | Before and after, raw records |
| Is honest about limits | "What this does not show", which the agent cannot edit out |
| Is independent | No tool for editing code. Nobody's word is evidence, however senior |
| Keeps opinion apart from fact | The tool's verdict, then the agent's advice, and `signoff` refuses if they clash |
| Lets good work through | An exam task where the right answer is yes |
| Makes the next bug less likely | `lessons`, and one preventive change in each case |

## 11. How we would know

Saying "staff level" proves nothing, so there is an exam. Each of its seven tasks is built around a way that QA goes wrong: stopping at the ticket's example, missing the second copy, trusting a green test, taking a senior colleague's word, calling a rarer race a fixed one, and blocking good work. The design is ours. The marking is by key words, so a right answer in unusual words can lose points.

It was calibrated on stand-ins, which are scripts, not people or AI. That shows the exam can be passed and is not passed by luck, bluff or caution. **It says nothing yet about the agent.** Seven tasks in one small app is also a narrow test: passing it is evidence, not proof.

## What this cannot do

- Tell whether the ticket asked for the right thing.
- Prove there are no bugs. It shows what was tried and what happened.
- Judge taste. It can say a button moved 4 pixels, not whether that looks better.
- Stop someone determined to cheat. Seals show that files were edited later. Only running the case again shows that the run was honest, which is why CI should do it.
- Replace the parts of the job that are about people: winning an argument about quality, coaching a team, knowing which customer will be furious.
- Test load, real devices, or security beyond the basics.

## Sources

1. Yin et al., [How Do Fixes Become Bugs?](https://www.eecg.utoronto.ca/~yuan/papers/incorrect_fix_abstract.html), ESEC/FSE 2011
2. [Quantifying Overclaiming Propensity in Frontier LLM Agents](https://arxiv.org/abs/2609.20812), 2026, preprint
3. Advani, [From Confident Closing to Silent Failure](https://arxiv.org/abs/2606.09863), 2026, workshop paper
4. Mündler et al., [SWT-Bench](https://arxiv.org/abs/2406.12952), 2024
5. Khatib et al., [AssertFlip](https://arxiv.org/abs/2507.17542), 2025, preprint
6. [A Taxonomy of Failing Bug Reproduction Tests on SWT-Bench](https://arxiv.org/abs/2611.13395), 2026, preprint
7. Liu et al., [Owl Eyes](https://arxiv.org/abs/2009.01417), 2020, and [Nighthawk](https://arxiv.org/abs/2205.13945), 2022
8. Playwright, [Visual comparisons](https://playwright.dev/docs/test-snapshots)
9. Yuan et al., [Simple Testing Can Prevent Most Critical Failures](https://www.usenix.org/conference/osdi14/technical-sessions/presentation/yuan), OSDI 2014
10. Zimmermann et al., [What Makes a Good Bug Report?](https://thomas-zimmermann.com/publications/files/zimmermann-tse-2010.pdf), IEEE TSE 2010
11. Luo et al., [An Empirical Analysis of Flaky Tests](https://huang.isis.vanderbilt.edu/cs8395/paper/flakytest.pdf), FSE 2014
12. Romano et al., [An Empirical Analysis of UI-based Flaky Tests](https://arxiv.org/abs/2103.02669), 2021
13. Lam et al., [study of flaky tests and test order](https://cs.gmu.edu/~winglam/publications/2020/LamETAL20ISSRE.pdf), ISSRE 2020
14. Gruber et al., [An Empirical Study of Flaky Tests in Python](https://arxiv.org/abs/2101.09077), 2021
15. NIST, [Interactions involved in software failures](https://csrc.nist.gov/projects/automated-combinatorial-testing-for-software/combinatorial-methods-in-testing/interactions-involved-in-software-failures)
16. Bach, [Heuristic Test Strategy Model](https://www.satisfice.com/download/heuristic-test-strategy-model)
17. GitLab, [Staff Software Engineer in Test competencies](https://handbook.gitlab.com/handbook/engineering/careers/matrix/quality/software-engineer-in-test/staff)
18. Nagappan and Ball, [Use of Relative Code Churn Measures to Predict System Defect Density](https://www.st.cs.uni-saarland.de/edu/recommendation-systems/papers/ICSE05Churn.pdf), ICSE 2005
19. Kim et al., [Predicting Faults from Cached History](https://www.st.cs.uni-saarland.de/edu/softmine2007/Papers/kim-icse-2007.pdf), ICSE 2007
20. Rahman et al., as described in [Defect Prediction Guided Search-Based Software Testing](https://arxiv.org/pdf/2109.12645), section 2.2
21. Zimmermann et al., [Mining Version Histories to Guide Software Changes](https://www.st.cs.uni-saarland.de/softevo/changes.php?lang=en), ICSE 2004
22. Afzal et al., [An experiment on the effectiveness and efficiency of exploratory testing](https://www.es.mdu.se/pdf_publications/3527.pdf), 2014
23. Ghazi et al., [Exploratory Testing: One Size Doesn't Fit All](https://arxiv.org/pdf/1704.00537), 2017
24. WebAIM Million 2026, as reported by [Level Access](https://www.levelaccess.com/blog/five-most-common-accessibility-errors-in-software-design-and-development)
25. [The WebAIM Million, 2019](https://webaim.org/projects/million/2019), Method
26. Zimmermann et al., ICSE 2012, as summarised in [Evolutionary Conflict Checking](https://arxiv.org/pdf/2009.10340)
27. Eightfold, [Staff Engineer, SDET](https://jobs.generalcatalyst.com/companies/eightfold/jobs/93435520-staff-engineer-sdet), September 2026
28. Disney, [Principal Software Development Engineer in Test](https://www.showbizjobs.com/jobs/disney-principal-software-development-engineer-in-test-in-new-york/jid-gme722d)

These were read as abstracts, extracts or summaries in December 2026, not all in full. Check a figure at its source before quoting it.
