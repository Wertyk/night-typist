# 07 · The morning report

Implemented with Tirion.

## Goal

A maintainer opens one page with their first coffee and knows in a minute: what changed, what they have to decide, what went wrong, and
how far they can trust the rest. Today's `report.md` is a list of every batch with 40-character hashes. After a night of 300 batches nobody reads it.

The reader is a maintainer of the library, not somebody who knows this crew. They never heard of batches, attempts, tokens or
checkpoints. Write for them: "pull request", "function", "check", "stopped and started again".

The report is also honest. A page that admits what went wrong is worth more than one with only wins. And it may be fun to read, in the
dry way of a night watchman's logbook, as long as every joke is a fact.

## Output

`runs/<shift>/report.html` (one self-contained file, no scripts, no external requests, light and dark, prints on one A4 page) and `runs/<shift>/report.md` (the
same content for GitHub). Everything per pull request goes to `runs/<shift>/ledger.md`: one table row for each, linked from the report.

Order of the page:

1. **Headline**, a sentence with the result: "212 functions got type hints in 98 merged pull requests. 5 things need you." Below it the time:
   "17:59 to 00:59, 7 h alone. Stopped 0 times." Local time with the zone, and the longest stretch without a human.
2. **Needs you**: what the maintainer has to decide, grouped by cause, the most useful first, at most five groups. Each says what is going on in
   plain words, what the options are, and links the pull requests. "SonarQube stopped 4 pull requests because these functions were too complex
   before we came. Accept that in SonarQube and merge, or simplify them first: #12, #31, #40, #77."
3. **What went wrong**: rejected attempts, red gates, outages, crashes, libraries we could not work on, time lost. Include what the
   crew itself got wrong and what caught it: "The first version of `parse` claimed `-> str`; the tests returned `None`. Sent back, fixed on the second try."
   If nothing went wrong, say what was checked to be able to say that.
4. **Catch of the night**: the best single thing the Witness or SonarQube caught, with the wrong hint, the evidence and the outcome. Left out when there is none.
5. **How far to trust this**: proven for all merged changes: nothing but annotations changed (link to a certificate). Seen in the tests: for how many functions
   real values passed through the new hints. Not seen: the functions no test calls; their hints are only checked by mypy and SonarQube; list up to
   ten and link the rest in the ledger. The number of `Any`.
6. **Per library**: name, functions with hints before and after, merged, waiting, what is left. Small bars are fine; they need a text equivalent.
7. **Handover**: three or four sentences by the Reporter, see below. And where the raw log is.

Every statement links to its proof: the pull request, SonarQube's analysis of that commit (`https://sonarcloud.io/dashboard?id=<key>&pullRequest=<n>`), or the
certificate in `runs/<shift>/certificates/`. Short hashes only.

Numbers come only from the store and the journal. "Before" comes from the survey at the start of the shift; if it is not stored yet, store it. Durations come from
the journal's timestamps. Times when nothing happened for more than ten minutes are in the report, not hidden.

## The Reporter

An Omega agent like the Dispatcher and the Reviewer, run once at the end of a shift. It gets the finished facts of the page as data and calls one tool:
`hand_over({ note, catch })`: a note of at most 70 words, and the id of the best catch from the offered list. The note is in the voice of the night crew: dry, short, no
exclamation marks, no praise for itself.

It may choose and phrase, never state. Check the answer in code: every number in the note occurs in the facts, every name in backticks and every
pull request number was offered, the length fits, no links, no HTML. On failure it gets the reason once; after that the page has a plain note
built from the facts, and the journal says so. The page says which text was written by the agent.

A replay after a crash must not produce a second, different note: store the answer like the other agents' answers.

`report --shift <id>` builds the page again from stored data at any time, without calling a model, also for an unfinished shift ("still running").

## Layers

`application`: pure functions from stored batches and journal events to the report's facts (group causes, find catches, totals), and from facts to
Markdown and HTML. Escape everything that comes from repositories, issues and models. `apps/night-shift`: the Reporter and writing files.

## Test data

`.local/sample/trial-4/` is the output of a real short shift, `.local/sample/sqlparse/` the stored state of a longer one in progress. They have few failures,
so add fixtures for: a rejected attempt that succeeded on the second, a red gate with new issues, a red gate with old debt only, an annotation reader
handed to a human, an outage, two crashes, a library with an error, a night with nothing to do, 300 merged batches. Look at the HTML of the real and the
large one in both themes before you call it done; put both in `.local/preview/`.

## Done when

- The page of the 300-batch fixture prints on one A4 page, and its Markdown has at most 80 lines.
- All numbers on the page agree with each other, with the ledger and with the log; a test adds them up.
- Rebuilding the report gives the same bytes.
- `pnpm check:all` passes, coverage of new code at least 90%, tests first. SonarQube's defaults apply: cognitive complexity 15, no nested
  ternaries, no array index as identity. Do not commit.

Another build works on the judge's command at the same time (`local.ts`, `judge.ts`, `README.md`, `package.json`). Leave those alone.
