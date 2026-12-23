---
description: Turn findings into bug reports a developer can fix on first read, check they are not already known, and file them in Jira or GitHub once approved. Also for commenting on a ticket or adding evidence to one. Use for "write this up", "file these bugs", "raise a ticket".
argument-hint: "[findings, a sign-off, or a description of the bug]"
---

# File bugs

A good report gets fixed on first read. A vague one bounces back three times.

**Nothing is sent until the person says so.** Write every report first, show a short table (title, how bad, new or known), and ask: all, some or none. The one exception is when they set "file without asking" (`${user_config.auto_file_tickets}`) to `true` and also asked for bugs to be filed.

## 1. Sort them

- One cause, one report, however many places it shows.
- **A question is not a bug.** If nobody ever said what should happen, collect these into one numbered comment on the ticket, each with the answer you suggest.
- Leave out what you could not repeat, or say so in the first line.

## 2. Is it known already?

```
qa-jira search 'project = WEB AND type = Bug AND statusCategory != Done AND text ~ "<two to four telling words>"'
qa-jira search 'project = WEB AND type = Bug AND statusCategory = Done AND text ~ "<the same words>" ORDER BY resolved DESC'
gh issue list --search "<the same words>" --state all
```

Open already: add your evidence as a comment. Closed before: it has **come back**, so file a new one, link the old one, and find the commit with `exhibit origin`.

## 3. How bad is it?

| | Means | Jira priority |
|---|---|---|
| S1 | Lost or wrong data, money, security, privacy, or people cannot do the main thing | Highest |
| S2 | Something important is broken for many, or the way round it is painful. Also anything that shuts out people using a keyboard or screen reader | High |
| S3 | Wrong, with a reasonable way round it | Medium |
| S4 | Looks wrong, works fine | Low |

This is how bad it is, not how soon to fix it. The team decides that.

## 4. Write it

Title: `[Area] what goes wrong when what happens`, such as `[Uploads] The page says Saved when the upload was refused`.

```markdown
## What is wrong
One or two sentences. Who it hurts.

## Steps
From a clean start, with exact addresses, values and kind of account.

## What happened, and what should have
**Total shows -€5.00.** It should never go below zero (AC4 of WEB-123).

## Evidence
Pictures, the failing request and its answer, the console line. How often: 3 of 3.

## Where
The version, browser and screen size. Likely cause: `src/file.ts:48`, from pull request #42. Not confirmed.

## Not caused by the latest change
Only if it was there before.
```

If you do not know what should happen, say it is your suggestion. Say "likely" about a cause until it is proven. **Never** put in passwords, keys, cookies or a real customer's details, and look at each picture for them: Exhibit cleans text, not pictures.

Save each as `bugs/<n>.md` in the folder that `exhibit work <name>` gives you.

## 5. File the approved ones

Where does this team keep bugs? Go by what they use. If it is not obvious, ask.

**Jira:** the Atlassian tools, or `qa-jira`, which can also attach pictures:

```
qa-jira create --project WEB --summary "[Uploads] …" --description-file 1.md --priority High --labels exhibit --send
qa-jira attach WEB-456 .exhibit/runs/…/before-1.png --send
qa-jira link WEB-456 WEB-123 --send
```

Without `--send` it only shows what it would do. The project comes from the ticket, or `${user_config.default_jira_project}`, or ask. It needs `JIRA_BASE_URL`, `JIRA_EMAIL` and `JIRA_API_TOKEN`.

**GitHub:** `gh issue create --title … --body-file 1.md`. Pictures have to be added by hand.

Do not assign, reprioritise, move or close anything that was already there unless asked. Finish with the list of what was filed, and links.
