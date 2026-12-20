# 07 · Review of the morning report

Reviewed by building the page from a copy of the running night (sqlparse, 23 merged, 4 waiting) with the real model as the Reporter. The facts are
right, the layout is good, the page is short. What follows is about the words, and about what a maintainer still cannot see.

## Must change

1. **The Reporter's note is a database dump.** Three live answers, word for word:

   > `sqlparse` night shift: 23 merged, 4 waiting, 4 decisions. Three decisions say the functions were already too complex; one says existing issues
   > only. 1 item unseen, 5 omitted, 4 red, 0 catches. No catch id to hand over.

   > `sqlparse`: 23 merged, 4 waiting, 4 decisions: 3 complexity, 1 existing issues. 5 omitted, 1 unseen, 4 red. Shift: 0 stops, 0 outages, longest 34 min,
   > lost 0 s, rework 0 s. No catch id.

   The model repeats what we hand it, and we hand it field names. So:
   - Give it the facts as plain English sentences in the maintainer's words, only the ones that matter tonight; leave out everything that is zero. The
     ids of the catches go in a separate part, and only if there are any. Without catches the tool has no `catch` parameter.
   - Say what the note is for: the page already has the numbers. The note says what the numbers do not: where to start and why, which part of the library
     gave the crew trouble, what the crew would look at twice. Sentences a tired colleague writes at the end of a shift.
   - Show two example notes about an invented library, so the voice is clear. The check must refuse a note that copies them.
   - Check in code as well: at most two numbers in the note; none of the words of our own machinery (catch id, offered, omitted, unseen, red, parked, batch,
     attempt, gate, token, decisions as a count); no colon or semicolon lists. The reason for a refusal says what to write instead.
   - Give the Reporter things to say. Compute in `application` what stands out and offer it as sentences: the file with most functions waiting, the most
     complex function that stopped a merge (name, complexity from SonarQube's message), the slowest pull request, the function that needed most tries, the
     hour with least work. Each is a fact with a source.

   `.local/live/ask.ts` runs the Reporter with the real model on that copy; about 2 seconds and one request a run. Run it until five answers in a row are
   notes you would be glad to find in the morning, and put those five into this file, unedited.

2. **"Needs you" starts with the links.** The reader sees `#12 (analysis), #20 (analysis), #35 (analysis)` before the reason. Start with the situation
   and the decision, then name the functions, each with its pull request: "**3 functions were already too complex for SonarQube.** Their hints are ready. Accept the old issue and
   merge, or simplify first: `StatementSplitter._change_splitlevel` (complexity 42, #12), ...". The complexity is in SonarQube's message. One link to the analysis per function is
   enough.

3. **Two wordings for one cause.** "Already too complex" and "only existing issues" are the same decision. Merge groups whose decision is the same, or
   say in plain words what the other existing issue is.

4. **Backticks in the note come out as `&#96;`.** Offered names in backticks are code in Markdown and HTML.

5. **Before, after and left are unknown for a shift that started with the older crew.** The plan stores the base commit, and the Witness's survey of
   a commit always gives the same answer, so `report --shift <id> --config <file>` may take the survey of that base commit from the shift's own clone, store it
   beside the report, and say in the ledger that it was computed later. The config also supplies the SonarQube project, so that the analysis links work.

## Add

6. **The night at a glance.** Under the headline a strip over the whole width: the shift from start to end, hours marked, one thin mark for each pull request at
   the time it was merged, another colour and shape for the ones that wait for the maintainer, gaps for outages, a clear mark for each crash and restart, and the
   library names below their part. Inline SVG, no scripts, readable in both themes and in print, with a text equivalent. It must
   not need a legend longer than one line. This is the picture people remember, so spend time on it and look at it with 12, 60 and 300
   pull requests.

7. **What went wrong** names the worst thing in words first, then the counts: which function, what was claimed, what happened. "5 hints left out" needs
   the names and that the crew gave no reason, or the reason.

## Tools

Headless Chrome with a temporary `HOME` made macOS show the user a "Keychain Not Found" dialog. Start it with
`--use-mock-keychain --password-store=basic` and a `--user-data-dir` under `.local/`, and leave `HOME` alone.

## Done when

Points 1 to 7 are done, five live notes are in this file, `.local/live`, `trial-4`, `mixed` and `large` previews are rebuilt and looked at in both
themes, the large one still prints on one A4 page, `pnpm check:all` passes. Do not commit.

## Five consecutive live handovers

From `.local/live/ask.ts` on the copy of `night-1`, in order and unedited:

> I’d start with `OutputFilter._process`. Tests never called it, so only static checks guard the hints. Add one test that exercises it before trusting them. The older complexity issues can wait.

> I’d start with `OutputFilter._process`. No test called it, so only static checks cover its hints. A small call-through test would catch a wrong claim. That keeps this review separate from older complexity.

> Start with `OutputFilter._process`. Its hints are merged, but no test called it, so only static checks cover them. Add a test that calls it. That would show the hints hold in use.

> I’d start with `OutputFilter._process`. Tests never called it, so only static checks cover its hint. A wrong assumption could ship unnoticed. Add one test that calls it with real input.

> I’d start with #12. Old complexity findings are holding up the merge, not the new hint. Fixing everything at once risks hiding a regression in statement splitting. Review that cleanup separately first.

## Round 3, after one hour of a real night

The strip is what we hoped for, "Needs you" starts with the decision, and the five notes are worth reading. Then the page was built again from a fresh copy: 39 merged, 4 waiting, 20 hints
left out on purpose.

1. **The page does not fit a real night.** The crew gives careful reasons for hints it leaves out, and "What went wrong" printed all of them: eight paragraphs after one hour, more than fifty after
   seven. The large fixture missed this, because nothing was left out in it. Leaving a hint out on purpose is no failure either. New section **Left alone on purpose**:
   one sentence with the count, then at most three reasons, the rest in the ledger. Choose those that tell the maintainer something about their code, for example "`NameAliasMixin.get_alias` can fall off the
   end and return `None`; a correct hint needs a code change first". Functions without a reason are one number: "12 without a reason given". That one does belong under "What went wrong".
2. **Never cut in the middle of a word** ("materializ…", "which the task forbid…"). Take whole sentences up to a limit; if the first one is too long, cut at a word. The ledger has the full text.
3. **Limits everywhere**: at most six functions by name in one group of "Needs you", then "and 14 more" with a link. The large fixture gets 150 hints left out with reasons of 60 to 400
   characters, 40 waiting pull requests in four causes, three rejected versions, one outage and one crash. That fixture prints on one A4 page. The empty night still works.
4. **The note was refused twice on fresh data**, so the page had the plain one. Print why while running `.local/live/ask.ts`, then fix what is too strict or too unclear: run it ten times on this data, at least nine notes accepted within
   the allowed tries, all worth reading. One more try is fine. The journal keeps the reasons of refused notes.
5. **The note moves up**, directly under the strip, without a heading of its own: it is the voice of the page and says where to start. Keep "Written by the Reporter" small beside it.
6. The catch of the night repeats the first paragraph of "What went wrong" word for word (see `mixed`). Say it once.
7. A remark of SonarQube about another old issue reads as if it belonged to the text ("— Remove the unused function parameter "group""). Put it as its own entry: "also asks to remove the unused parameter `group`".

`.local/live` holds a fresh copy now, with the clone of the library. Chrome does not start inside your sandbox: checking with WeasyPrint is fine, the reviewer looks at it in Chrome. `pnpm check:all` passes. Do not commit.
