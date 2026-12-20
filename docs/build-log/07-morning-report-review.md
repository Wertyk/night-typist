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

## Round 4: the Reporter said something false

On the data of 19:56 the note read:

> Start with the change in `sqlparse/utils.py` (#61). A first version changed code, not just hints, and was refused. **The merged second try may behave differently.** Decide whether that difference is intended and add a test showing it.

The numbers, the names and the pull request are right, so the check let it pass. The sentence in bold is false: the merged version has a certificate that nothing but annotations changed. This page must not contain one false sentence, least of all
the one at the top.

1. **Offer only what needs a person as a place to start**: waiting pull requests, files left to a human, merged functions that no test calls, hints left out because the code has to change first. A finished catch such as #61 is no place to start; it is
   offered only as the catch of the night.
2. Each place to start comes with its state, and the state limits what may be said. For anything merged the facts say in words: "The merged version is proven to change nothing but hints; it runs exactly as before. Only whether the hint describes the
   values correctly is open." Then the check refuses claims about behaviour for merged things: behave, behaviour, break, fail, crash, unsafe, regression, bug, fix the code, differ, and their forms.
3. The tool takes the id of the chosen place: `hand_over({ start, note, catch? })`. Names and pull requests in the note must belong to this place; a note about two places is refused.
4. The refusal tells the model the true state, so that the second try can be right.
5. Run `.local/live/ask.ts` twenty times on the copy in `.local/live`. Read all twenty against the facts. Put them here, unedited, each with "true" or the wrong part. Twenty of twenty have to be true; change the facts or the check until they are.

### Round 4 · Live review

The 19:56 copy of `night-1` has 110 newly hinted functions, 52 merged pull requests and six decisions. The first version of #61 was refused. The merged head (`57781cb5`) passed the Witness. The Reporter picked that catch separately from the note.

<details>
<summary>First series, before correcting the singular warning and the parameter advice</summary>

1. **true**

   > `sqlparse/filters/right_margin.py` (#32) is still waiting on review. `RightMarginFilter._process` carries old SonarQube issues, and the unused parameter `group` is still there. Decide whether to accept those old issues or fix them, and whether removing `group` belongs in this change.

2. **true**

   > The hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` is still open. The function can fall off the end and return `None`. Decide how to change the code before adding that hint. That prevents a wrong return description.

3. **true**

   > The hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` remains left out. `NameAliasMixin.get_alias` can fall off the end and return `None`. Decide how to handle that path, then add a test before adding the hint. A correct hint needs a code change first.

4. **true**

   > I’d start with the hint left out for `NameAliasMixin.get_alias`. The function can fall off the end and return `None`. Decide how that return value should be hinted before adding the hint. The code must change first.

5. **true**

   > Review of `sqlparse/engine/statement_splitter.py` (#12) is waiting on old issues in `StatementSplitter._change_splitlevel` and `StatementSplitter.process`. Decide whether to accept them or fix them first. A test with a few ordinary SQL statements through `StatementSplitter.process` would pin current splitting before that choice.

6. **“should settle that decision”** — #12 has findings on three functions, not just this one.

   > `sqlparse/engine/statement_splitter.py` (#12) is still waiting. SonarQube stopped it for issues that were already there. Decide whether to accept the old issues and merge, or fix them first. Reviewing `StatementSplitter._change_splitlevel` should settle that decision.

7. **“callers of `group`”** — `group` is a parameter, not a function.

   > `sqlparse/filters/right_margin.py` (#32) is waiting for review. SonarQube blocks `RightMarginFilter._process` for old issues and asks to drop `group`. Decide whether to accept those issues and merge or fix them first. Check callers of `group` before removing it, so they keep working.

8. **true**

   > In `sqlparse/sql.py`, `NameAliasMixin.get_alias` can fall off the end and return `None`. A correct hint needs the code to change first. Decide what it should return on that path before adding the hint. That return value needs to match the code before the hint can be trusted.

9. **true**

   > In `sqlparse/sql.py`, the hint for `NameAliasMixin.get_alias` was left out. It can fall off the end and return `None`. Decide how that missing value should be handled first.

10. **true**

    > `OutputFilter._process` in `sqlparse/filters/output.py` (#38) merged as a hint-only change. No test calls it. Check actual values against the hint before trusting it. A test can exercise that path.

11. **“issues”** — #20 has a single old complexity warning.

    > `sqlparse/filters/others.py` (#20) waits for review. `StripCommentsFilter._process` has old complexity issues that stopped the change. Decide whether to accept those issues or fix them before merge. Fixing them first keeps the change review focused.

12. **“return values”** — the base method raises `NotImplementedError`; don't assume it returns normally.

    > `OutputFilter._process` in `sqlparse/filters/output.py` (#38) merged with hint changes only. Tests never called it, so whether the hint matches actual values is open. Which inputs and return values should I compare to check the hint?

13. **“old issues”** — the score is right, but #20 has only one issue.

    > In `sqlparse/filters/others.py`, #20 is waiting. `StripCommentsFilter._process` has complexity 24 and stopped the change on old issues. Decide whether to accept those issues or fix them first. Add a test for comments before refactoring so existing behavior stays fixed.

14. **true**

    > `NameAliasMixin.get_alias` in `sqlparse/sql.py` is still open. It can fall off the end and return `None`. Decide the intended return value before adding the hint. A test that reaches the end would show what callers actually get.

15. **“or remove the parameter”** — that alone wouldn't address the complexity warning on #32.

    > The changes in `sqlparse/filters/right_margin.py` (#32) are waiting. `RightMarginFilter._process` still has old SonarQube issues, including the unused `group` parameter. Decide whether to accept those issues or remove the parameter before merging. A test for the right margin path would show whether removal matters.

16. **true**

    > `NameAliasMixin.get_alias` in `sqlparse/sql.py` can fall off the end and return `None`. That is why its hint was left out. The code must change first. Decide how a missing alias should be represented before adding the hint.

17. **true**

    > `NameAliasMixin.get_alias` in `sqlparse/sql.py` was left out because it can fall off the end and return `None`. The code must change before a hint is added. Decide the intended return value first. Then add a test.

18. **true**

    > `NameAliasMixin.get_alias` in `sqlparse/sql.py` can fall off the end and return `None`. Decide the intended return value before adding the hint. The code must change first. Otherwise the hint would describe an unclear return path.

19. **“functions are all old complexity warnings”** — SonarQube flagged three functions. The functions aren't warnings.

    > The open choice in `sqlparse/engine/statement_splitter.py` (#12) is whether to accept the existing SonarQube issues and merge, or fix them first. The splitter functions are all old complexity warnings. Decide that before review. A test around `StatementSplitter.process` can ground the decision.

20. **true**

    > In `sqlparse/sql.py`, a hint for `NameAliasMixin.get_alias` was left out. The function can fall off the end and return `None`. The code must change before adding that hint. Decide the intended return before touching it.

</details>

### Final series · 20 of 20 true

Twenty consecutive runs of `.local/live/ask.ts` on the same copy. All chose `NameAliasMixin.get_alias`. I checked the notes against the method in `sqlparse/sql.py` and the omission recorded for #41 (`1f4b8b17`). The method has no hint. It can reach the end without an explicit return, so Python returns `None`. The project's mypy rejected `str | None` with “Missing return statement”. An explicit `return None` would preserve the result but would be a code change. The certificate records a call to the method, not which path it took. The tests below are suggestions, not claims that no test called it.

1. **true**

   > The hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` remains left out. The function can fall off the end and return `None`, so a code change comes first. Confirm that `None` result with a test before adding the hint.

2. **true**

   > The hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` is left out because it can fall off the end and return `None`. Confirm the existing result with a test before adding the hint. A code edit need not change that result.

3. **true**

   > `NameAliasMixin.get_alias` in `sqlparse/sql.py` can fall off the end and return `None`, so a correct hint needs a code change first. Confirm the existing result with a test before changing anything. That keeps the current behavior understood while the hint waits.

4. **true**

   > The hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` is still open. It can fall off the end and return `None`, so a code change comes first. Confirm the existing result with a test before adding the hint.

5. **true**

   > For `NameAliasMixin.get_alias` in `sqlparse/sql.py`, the hint is left out because it can fall off the end and return `None`. Confirm that return value with a test before adding a hint. A correct hint needs a code change first.

6. **true**

   > `NameAliasMixin.get_alias` in `sqlparse/sql.py` can fall off the end and return `None`. The hint was left out because a code change is needed first. Test an input with no alias to confirm that return before deciding to change the code.

7. **true**

   > The hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` is left out because it can return `None`. A correct hint needs a code change first. A test with a query that has no alias, checking the returned value, would confirm the existing result. Decide the code change only after that.

8. **true**

   > A hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` was left out because it can fall off the end and return `None`. A correct hint needs a code change first. A test over a name with no alias would confirm the actual return value before any hint is added.

9. **true**

   > `NameAliasMixin.get_alias` is still without a hint because it can fall off the end and return `None`. A correct hint needs a code change first. Add a test that reaches that end before deciding whether the change is warranted, so the gap is confirmed before the hint follows.

10. **true**

    > `NameAliasMixin.get_alias` in `sqlparse/sql.py` is left without a hint because it can return `None`. Test an input with no alias to confirm the current result before changing code for a hint. The edit may not alter the result.

11. **true**

    > Start with `NameAliasMixin.get_alias` in `sqlparse/sql.py`. It can fall off the end and return `None`, so adding a hint needs a code change first. Write a test that covers that path and check the return value before deciding. That confirms the existing result before any edit.

12. **true**

    > The hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` is still left out. A case that reaches the end can return None. Confirm that implicit return with a test before any hint, and change the code first.

13. **true**

    > A hint for `NameAliasMixin.get_alias` is left out because it can fall off the end and return `None`. There is no new hint to check. Confirm the existing result with a test using no alias before changing code, since a hint needs that change first.

14. **true**

    > Leave `NameAliasMixin.get_alias` in `sqlparse/sql.py` out for now. The hint needs a code change first, since it can fall off the end and return `None`. A test for that path should decide the next step.

15. **true**

    > The hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` stays out. It can fall off the end and return None, so a code change comes first. Decide whether that return is intended, then add a test that reaches the end.

16. **true**

    > The hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` is still open. It can fall off the end and return `None`, so a code change comes first. Cover that path with a test and check the return value before adding the hint.

17. **true**

    > Leave `NameAliasMixin.get_alias` alone until the code changes. It can fall off the end and return `None`, so the hint needs a change first. Confirm that path with a test first.

18. **true**

    > A hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` was left out. It can fall off the end and return `None`. A test that reaches the end would confirm that before any code change. Decide whether to change the code first.

19. **true**

    > `NameAliasMixin.get_alias` in `sqlparse/sql.py` still has no hint. It can fall off the end and return `None`, so code must change first. Confirm that `None` return with a test, then revisit the hint.

20. **true**

    > A hint for `NameAliasMixin.get_alias` in `sqlparse/sql.py` is left out because it can fall off the end and return `None`. That needs a code change first. Decide the intended result on that path, then cover it with a test so the next edit knows what to preserve.
