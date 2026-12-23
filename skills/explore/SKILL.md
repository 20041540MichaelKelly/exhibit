---
description: Explore a running app for bugs nobody has reported, and write them up worst first. Use when asked to look over, bug-hunt, try to break or test an app or a page without a specific fix to check, or before a launch.
argument-hint: "[address, folder, or part of the app] [what to worry about]"
---

# Explore

There is no list of what to check. You are learning the app, deciding what to try and trying it, all at once.

Target: `$ARGUMENTS`. If there is no address, try `${user_config.app_base_url}`, then `.exhibit/app.json`.

1. **Get it running** on test data. Ask before touching anything live, and then only read.
2. **Let the machine find the obvious:** `exhibit sweep --url <address>`. It opens every page it can reach, on a phone and a desktop, and lists broken pages, covered buttons, "NaN" on the screen, sideways scrolling, failed requests and hard-to-read text. **Look at the pictures it saved.** It only sees pages as they first open, and it does not know what is *right*. Everything below is yours.
3. **Read the code for the promises and the gaps.** What does the help page promise? What does the server accept that the form does not offer? Where is an answer not checked, or text from a person put into a page?
4. **Make the app do its job, then look again.** Fill it with data. Most pages look fine empty. After each action, look at every page that should show it.
5. **Take short tours**, each with one question. Drive the browser yourself with the `browser_*` tools (read `${CLAUDE_PLUGIN_ROOT}/skills/explore/DRIVING.md` first), or give a tour to the `browser-explorer` agent as a mission. Pick the ones that matter for this app:
   - **The money:** can I pay the wrong amount, nothing, or less than nothing?
   - **The liar:** send the server what the form would never send: a missing field, −1, 0, dates the wrong way round, someone else's number, `<img src=x onerror=alert(1)>` as a name.
   - **The bad day:** make each request fail, be refused and be slow. Does the page tell the truth?
   - **The impatient:** press twice, go back, reload halfway, use two tabs.
   - **The other person:** signed out, no permission, one person's link opened by another.
   - **The small screen, the keyboard, the long name.**
   - **The calendar:** the clock change, the month end, 29 February.
   For more ideas, read the matching sections of `${CLAUDE_PLUGIN_ROOT}/skills/find-edges/CATALOGUE.md`.
6. **When something looks odd, stop and chase it.** One bug often has a family. Get it down to the fewest steps.

## Write each one up

- **Title:** what goes wrong, for whom. "A failed upload still says Saved", not "Bug in upload.js".
- **Steps** from a clean start, with exact values. **What happened. What should happen**, and how you know that.
- **Who it hurts** and how badly, how often it happens, and **where** in the code if you found it.

Check each one again from a clean start before you report it. Say which you are sure of and which you are not. Then say **what you did not look at**. Finding nothing in a place you never went is not a result.

If you were asked whether it can go live, finish with the `sign-off` skill. Then offer to write the bugs up (`file-bugs`) or lock them in (`write-tests`).
