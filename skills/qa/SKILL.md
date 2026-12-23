---
description: Full QA of a ticket, pull request, branch or address, start to finish - joins up what was asked and what was built, proves it, hunts edge cases in a real browser, and gives a sign-off, with bugs and tests ready to file and add. Use when asked to "QA", "test" or "find bugs in" something, or whether a pull request is safe to merge.
argument-hint: "<ticket | #PR | PR address | branch | app address> [--env=<address>] [--read-only] [--quick] [--file] [--no-tests]"
---

# QA, start to finish

Target: `$ARGUMENTS`

You run this and hand parts out. Use as much of it as the target deserves: a one-line fix does not need every step. Tell the person what you are doing in short notes.

Set by the person (blank means not set): app `${user_config.app_base_url}`, Jira project `${user_config.default_jira_project}`, file without asking `${user_config.auto_file_tickets}`.

**Flags:** `--read-only` reads the change and runs nothing. `--quick` covers high risks only. `--file` files bugs once they are written. `--no-tests` skips step 6.

## 0. What have we got?

- **A ticket** (`WEB-123`), **a pull request** (`#42` or its address), **a branch**, **an address**, or a description in the person's own words. Any of these is enough to start.
- Is there a repository here? Does `gh auth status` work? Is Jira connected, or did they paste the ticket? Where does the app run: `--env`, the setting above, `.exhibit/app.json`, or the project's own start command?
- Say in one line what you have and what you are doing without. Missing pieces make the answer weaker, not impossible.
- Keep working notes in `.exhibit/work/<name>/`. `exhibit work WEB-123` makes the folder and keeps it out of commits. Tell the agents you hand parts to which folder it is.

## 1. See the whole picture

Follow the `whole-picture` skill. For a large change, give this step to a `staff-qa` agent so its reading does not fill this conversation. What you need back: what was asked, what was built, and where the two differ. **Those gaps are often the best bugs of the day.**

No criteria at all? Write what you believe they are, mark them as yours, and ask the person while you carry on.

## 2. Decide what could hurt

Follow `find-edges`. Rank by risk. Decide for each high risk how it will be answered: a check in a case, a session in the browser, reading the code, or a question for a person.

With `--read-only`, stop here and go to step 5. Report the risk of merging, criteria with no code or no test, problems with file and line, and what a reviewer should try by hand.

## 3. Prove it

If there is an old and a new version, follow `prove-fix`. It works for features too: the `symptom` is that the feature is not there yet. It also sweeps the rest of the app for anything that got worse.

If there is only a running app, follow `explore`.

## 4. Go and look

Measurements only answer the questions you asked. Give the riskiest areas to the `browser-explorer` agent, one mission at a time since there is one browser: *"Explore <area> with <what> to find <which risk>"*. Up to three, or one with `--quick`. When one area turns up something bad, look harder there: bugs live near each other.

Then check every serious finding yourself, from a clean start. Drop what you cannot repeat, or say that you could not.

## 5. Say whether to ship

Follow `sign-off`. Findings go in `found`, and what was there before is marked so.

## 6. Leave something behind

- **Bugs:** follow `file-bugs`. Show the drafts and ask: all, some or none. Skip the question only if `--file` was given **and** "file without asking" is `true`.
- **Tests:** give the proven bugs to the `test-author` agent, unless `--no-tests`.
- **The case** stays in `.exhibit/cases/`, so `exhibit regress` checks it from now on.

## Your last message

The advice and its one reason. What was shown, for how many of the criteria. The bugs, worst first. What nobody has looked at. Questions only a person can answer. Where the report is. Every claim should lead back to a file.
