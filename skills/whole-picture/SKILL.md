---
description: Join a ticket, its pull requests and commits, and the code into one picture, and show where what was built differs from what was asked. Use for "what does this ticket actually touch?", "does this pull request do what was asked?", tracing code to a ticket or a ticket to code, and before testing any larger change.
argument-hint: "[ticket, pull request or branch]"
---

# The whole picture

Someone who reads only the ticket misses half the bugs. Someone who reads only the code misses the other half. You read, trace and write down. You do not test here, and you change nothing in Jira or GitHub.

## What was asked

Read everything: description, criteria (sometimes in their own field), **every comment**, because decisions get made there, sub-tasks, the parent, linked tickets, and the names of attachments. `qa-jira get WEB-123` prints it all, or use the Atlassian tools. The person's own description is as good a source as any ticket.

Number the criteria `AC1`, `AC2`… word for word. Mark any you had to infer.

## What was built

1. `qa-context WEB-123` finds branches, commits, pull requests and the files they touched. `qa-context --pr 42` starts from a pull request and shows its checks and reviews.
2. Nothing found? Try `qa-jira dev WEB-123`, the sub-tasks' keys, `gh search prs "WEB-123" --owner <org>`, then words from the ticket in the code: a page address, a label in quotes, a field name.
3. Read the change (`gh pr diff 42`), then **around** it: who calls this, what shares its data, what reads what it writes. To read a pull request without moving the person's branch: `git fetch origin pull/42/head:pr-42`, then `git show pr-42:path`.
4. Sort what changed by what it can hurt: ways in (pages, routes), rules (checks, permissions, flags), data (tables, migrations), side effects (emails, payments, jobs), shared code, settings. Notice tests that were deleted, skipped or loosened.
5. Look back: `exhibit map`, and `git log --oneline -- <files>` for earlier fixes to the same lines. In Jira: `qa-jira search 'project = WEB AND type = Bug AND text ~ "<words>" ORDER BY created DESC'`.

## Put them side by side

| | Asked for | Built in | Tested by | Notes |
|---|---|---|---|---|
| AC1 | … | `file:line` | … | |

Then the part that matters:

- **Asked for and not built.**
- **Built and never asked for.** Nobody has agreed to it, so nobody has checked it.
- **The ticket says one thing and the code does another.**
- **Not mentioned by either:** what happens on failure, when there is nothing to show, without permission, and to data from before.
- Open review comments, and checks that failed or were skipped.

## Give back

One page: the goal in a sentence, the table, the gaps, the three biggest risks and why, how to reach the feature (address, kind of account, flags), and questions for a person. If there is more to do, save it as `picture.md` in the folder that `exhibit work <name>` gives you.

Point at the source of each claim: a comment, a field, `file:line`. Say what you could not see. Read large changes in order of risk and say what you skimmed. If you find a password or key, say where, never what.
