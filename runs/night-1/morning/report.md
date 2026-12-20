# 621 functions got type hints in 256 merged pull requests. 15 things need you.

17:59 to 00:59 Europe/Moscow · 6 h 59 min elapsed · Longest stretch alone: 6 h 59 min · Stopped 0 times · [Time was up](../events.jsonl)

[Night at a glance](ledger.md#night-at-a-glance) · Timed pull requests: 256 merged, 8 waiting.

The shift has ended. The ledger links the merged changes to their checks. Start with the choices below. — *From the records*

## Needs you

**10 functions were already too complex for SonarQube.** Accept the old issues and merge, or fix the old issues first. `StatementSplitter._handle_closing_keyword` ([complexity 23](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=12), [#12](https://github.com/Wertyk/sqlparse/pull/12)) · `StatementSplitter._change_splitlevel` ([complexity 31](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=12), [#12](https://github.com/Wertyk/sqlparse/pull/12)) · `StatementSplitter.process` ([complexity 18](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=12), [#12](https://github.com/Wertyk/sqlparse/pull/12)) · `StripCommentsFilter._process` ([complexity 24](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=20), [#20](https://github.com/Wertyk/sqlparse/pull/20)) · `RightMarginFilter._process` ([complexity 19](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=32), [#32](https://github.com/Wertyk/sqlparse/pull/32)) · `validate_options` ([complexity 32](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=35), [#35](https://github.com/Wertyk/sqlparse/pull/35)) · [and 4 more](ledger.md#decisions)

For [#32](https://github.com/Wertyk/sqlparse/pull/32), SonarQube also asks to remove the unused parameter `group`.

**This code reads annotations at run time.** Review the effect by hand or leave it unchanged. [toolz/_signatures.py](ledger.md) · [toolz/functoolz.py](ledger.md) · [src/cachetools/_descriptor.py](ledger.md) · [jmespath/functions.py](ledger.md) · [boltons/funcutils.py](ledger.md) · [boltons/namedutils.py](ledger.md)

**SonarQube did not clear the change.** Check the analysis and retry, or close the pull request. `merge_sorted` ([analysis](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=6), [#6](https://github.com/Wertyk/toolz/pull/6)) · `_merge_sorted_binary` ([analysis](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=6), [#6](https://github.com/Wertyk/toolz/pull/6)) · `_merge_sorted_binary_key` ([analysis](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=6), [#6](https://github.com/Wertyk/toolz/pull/6))

**The checks could not approve the hints.** Correct them and rerun the checks, or leave them out. [src/cachetools/__init__.py](ledger.md)

## What went wrong

mypy found a new type error in `TokenList.flatten` (`sqlparse/sql.py`). Not merged. [Witness](../certificates/c7b193673e398ce88749bafefde8259e688e072d.json) · [sqlparse/sql.py](ledger.md)

We lost one finished change to our own housekeeping: a temporary folder could not be removed (`sqlparse/sql.py`). It can be tried again. · We lost one finished change to our own housekeeping: a temporary folder could not be removed (`toolz/itertoolz.py`). It can be tried again. · [5 more errors](ledger.md#shift-record) · [Log](../events.jsonl)

2 versions rejected by the checks; 14 min on versions sent back; 8 failed SonarQube checks. Hints left out: 48 without a reason given. [Details](ledger.md)

[No events](ledger.md#shift-record): 19:04–19:14 (10 min), 20:47–20:57 (10 min).

## Catch of the night

One version changed code, not just hints, in `sqlparse/utils.py`. The Witness refused it; the second try was clean and was merged. [Witness](../certificates/1337ceeb691933ca55fbae6900d54b81626b6d24.json) · [#61](https://github.com/Wertyk/sqlparse/pull/61)

## Left alone on purpose

We left out 23 hints. [All reasons](ledger.md)

`NameAliasMixin.get_alias` ([#41](https://github.com/Wertyk/sqlparse/pull/41)). It can fall off the end and return `None`. A correct hint needs a code change first.

`Parser._error_nud_token` ([#30](https://github.com/Wertyk/jmespath.py/pull/30)). -&gt; NoReturn rejected by mypy with &quot;Implicit return in function which does not return&quot; because the unannotated `_raise_parse_error_for_token` call is not …

`TokenList._token_matching` ([#48](https://github.com/Wertyk/sqlparse/pull/48)). The method has a bare `return None` and also `return None, None`, while `token_first` indexes its result with `[1]`.

## How far to trust this

Only annotations changed: proven for all 256 merged pull requests ([certificate](../certificates/8fce6a308cfbf6d406ba67f394e6c3773d57d840.json) · [all evidence](ledger.md)).

Real values passed through 600 of 621 newly hinted functions in tests. Across 254 of 256 merges with counts, 637 of 1561 new hints say `Any`, which checks nothing; for 0 the crew says why.

Not seen in tests (21): [OutputFilter._process](../certificates/5e3ebb21446193dfbb888cd6ef2a53055261b757.json), [TokenList.get_real_name](../certificates/fdd9efb419c3c15b7517e5632a7287cd98a71dfc.json), [SquareBrackets._groupable_tokens](../certificates/f698e60aea82c7e4d727ed165ca349b2b9246eab.json), [Cache.__missing__](../certificates/bee7ebf6ccc918c870e6b5ffe2847ee41795decd.json), [Parser._raise_parse_error_for_token](../certificates/6dd3c8f240b8fb98ede5c558d78c8f6368619f9e.json), [Parser._raise_parse_error_maybe_eof](../certificates/aa489f17266e218e2a4cea35c3a971c42fe394bb.json), [ParsedResult.__repr__](../certificates/d28bda849bc4c2e8ffaa88b78b4220b7b6cc50f4.json), [Visitor.default_visit](../certificates/f3c56820d65bde2e65cc2e0e7569a473ec323b21.json), [TreeInterpreter.default_visit](../certificates/008ef613e2d3db517e5010c160304a92bf387c7f.json), [SortedList.__setitem__](../certificates/2c0ab28e141571fcb78623f519981b24d9cd64d3.json), [11 more](ledger.md). Only mypy and SonarQube checked these hints.

## A second opinion

**cachetools**: People have written types for this library too. The crew never saw them tonight (the model may have, in training). Both are definite in 9 places: 9 the same, 0 wider, 0 narrower, 0 different. The crew gave up on 14 places where the stubs are definite (`Any`). 64 open, 294 missing. Where they know better: `hashkey` (`args`): `Hashable` instead of `Any`; `methodkey` (`self`): `Unused` instead of `Any`; `typedkey` (`args`): `Hashable` instead of `Any`. [All comparisons](ledger.md)

**jmespath.py**: People have written types for this library too. The crew never saw them tonight (the model may have, in training). Both are definite in 117 places: 43 the same, 0 wider, 2 narrower, 72 different. The crew gave up on 13 places where the stubs are definite (`Any`). 59 open, 118 missing. [All comparisons](ledger.md)

**python-sortedcontainers**: People have written types for this library too. The crew never saw them tonight (the model may have, in training). Both are definite in 60 places: 43 the same, 14 wider, 0 narrower, 3 different. 80 open, 105 missing. [All comparisons](ledger.md)

**boltons**: People have written types for this library too. The crew never saw them tonight (the model may have, in training). Both are definite in 50 places: 40 the same, 7 wider, 0 narrower, 3 different. The crew gave up on 2 places where the stubs are definite (`Any`). 100 open, 66 missing. [All comparisons](ledger.md)

## Per library

Functions with hints before and after · Pull requests merged · Waiting for review · Functions left

| Library | Before | After | Merged | Waiting | Left |
| --- | --- | --- | --- | --- | --- |
| [sqlparse](ledger.md) | 38 | 138 | 48 | 4 | 36 |
| [toolz](ledger.md) | 0 | 46 | 20 | 3 | 95 |
| [cachetools](ledger.md) | 0 | 134 | 57 | 3 | 41 |
| [jmespath.py](ledger.md) | 0 | 127 | 50 | 2 | 52 |
| [python-sortedcontainers](ledger.md) | 0 | 116 | 45 | 0 | 11 |
| [boltons](ledger.md) | 3 | 101 | 36 | 3 | 797 |

[Pull request ledger](ledger.md) · [Raw log](../night-shift.log) · [Events](../events.jsonl)
