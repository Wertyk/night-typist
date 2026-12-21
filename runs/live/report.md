# 7 functions got type hints in 3 merged pull requests. 3 things need you.

11:12 to 11:24 Europe/Moscow · 12 min elapsed · Longest stretch alone: 5 min · Stopped 3 times · [Work limit reached](events.jsonl)

[Night at a glance](ledger.md#night-at-a-glance) · Timed pull requests: 3 merged, 1 waiting, 3 restarts.

In `boltons/debugutils.py` (#42), `pdb_on_signal` was merged without tests calling it. Only whether the hint describes the values correctly is open. Add a test that reaches `pdb_on_signal` and compares the actual values with the hint. That confirms the merged hint before anyone relies on it. — *Written by the Reporter*

## Needs you

**1 function was already too complex for SonarQube.** Accept the old issues and merge, or simplify the code first. `wrap_trace` ([complexity 66](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=28), [#28](https://github.com/Wertyk/boltons/pull/28), no new hint)

**This code reads annotations at run time.** Review the effect by hand or leave it unchanged. [boltons/funcutils.py](ledger.md) · [boltons/namedutils.py](ledger.md)

## What went wrong

`wrap_trace` was already too complex for SonarQube. It stopped [#28](https://github.com/Wertyk/boltons/pull/28) with a [complexity score of 66](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=28).

1 version rejected by the checks; 1 min on versions sent back; stopped and started again 3 times (39 s recorded downtime); 1 failed SonarQube check. Hints left out: 2 without a reason given. [Details](ledger.md)

## Catch of the night

mypy found a new type error in `trace_print_hook` (`boltons/debugutils.py`). The Witness refused it; the second try was clean and was merged. [Witness](certificates/e2da9e6b856fdf2cf23b7e6fc02eb620c6f91818.json) · [#42](https://github.com/Wertyk/boltons/pull/42)

## How far to trust this

Only annotations changed: proven for all 3 merged pull requests ([certificate](certificates/b192004864604dd9dd7778d4e408e8e2a8f7656a.json) · [all evidence](ledger.md)).

Real values passed through 5 of 7 newly hinted functions in tests. 1 of 19 new hints say `Any`, which checks nothing; for 1 the crew says why.

Not seen in tests (2): [pdb_on_signal](certificates/8036a17b71d9730234cba18095b3ac96a69b157b.json), [pdb_on_exception](certificates/8036a17b71d9730234cba18095b3ac96a69b157b.json). Only mypy and SonarQube checked these hints.

## Per library

Functions with hints before and after · Pull requests merged · Waiting for review · Functions left

| Library | Before | After | Merged | Waiting | Left |
| --- | --- | --- | --- | --- | --- |
| [boltons](ledger.md) | 101 | 108 | 3 | 3 | 790 |

[Pull request ledger](ledger.md) · [Raw log](night-shift.log) · [Events](events.jsonl)
