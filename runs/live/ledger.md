# Night shift ledger

[Morning report](report.md) · [Raw events](events.jsonl)

Hinted and seen count functions in merged pull requests. Any counts new signature places where available; older rows without a new hint count show the last whole-file count, excluded from the new-hint total. A dash means not counted.

| Library | Pull request | Status | File | Hinted | Seen | Any | Not seen | Proof | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| boltons | [#43](https://github.com/Wertyk/boltons/pull/43) | Merged | boltons/cacheutils.py | 3 | 3 | 1 | — | [b1920048](certificates/b192004864604dd9dd7778d4e408e8e2a8f7656a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=43) | Hints: LRI.pop, LRI.popitem, LRI.clear · New hints: 5 · Kept as Any on purpose: LRI.pop.return: The popped value comes from the untyped &#96;dict&#96; base (&#96;super().pop(key)&#96;), and the method has no value TypeVar parameter to bind it to; returning &#96;object&#96; is disallowed and a TypeVar would be vacuous/unsound, so &#96;Any&#96; is retained for the cached value (the &#96;default&#96; parameter remains &#96;_T&#96;). |
| boltons | [#42](https://github.com/Wertyk/boltons/pull/42) | Merged | boltons/debugutils.py | 3 | 1 | 0 | pdb_on_signal, pdb_on_exception | [8036a17b](certificates/8036a17b71d9730234cba18095b3ac96a69b157b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=42) | Hints: pdb_on_signal, pdb_on_exception, trace_print_hook · 2 tries · New hints: 12 · [Witness](certificates/e2da9e6b856fdf2cf23b7e6fc02eb620c6f91818.json): mypy at line 125: Incompatible types in assignment (expression has type &quot;tuple&#91;str, float, str, str, object, str&#93;&quot;, variable has type &quot;tuple&#91;str, float, str, str, object&#93;&quot;) &#91;assignment&#93; — widen or correct the hint in &#96;trace_print_hook&#96;; do not change the code. The Witness refused it; the second try was clean and was merged. |
| boltons | [#28](https://github.com/Wertyk/boltons/pull/28) | Needs review | boltons/debugutils.py | 0 | 0 | — | — | [938b88ea](certificates/938b88ea7d49a2ef1e6948c3e8eb95df8eefe332.json) · [SonarQube: failed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=28) | Quality gate failed on old debt only · Left out: wrap_trace: No hint in the certified change; no reason was supplied. · [SonarQube](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=28): python:S3776: Refactor this function to reduce its Cognitive Complexity from 66 to the 15 allowed. Left for review. |
| boltons | [#44](https://github.com/Wertyk/boltons/pull/44) | Merged | boltons/dictutils.py | 1 | 1 | 0 | — | [ef77f989](certificates/ef77f9890742ed3cf6d16430bf42e238add3a33b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=44) | Hints: OrderedMultiDict.__ior__ · Left out: OrderedMultiDict._clear_ll: No hint in the certified change; no reason was supplied.; OrderedMultiDict.keys: No hint in the certified change; no reason was supplied. · New hints: 2 |

## Decisions

- 1 function was already too complex for SonarQube. Accept the old issues and merge, or simplify the code first. [#28](https://github.com/Wertyk/boltons/pull/28) `wrap_trace`
- This code reads annotations at run time. Review the effect by hand or leave it unchanged. [boltons/funcutils.py](ledger.md) `inspect_formatargspec` `get_module_callables` `mro_items` `dir_dict` `copy_function` `partial_ordering` `InstancePartial._partialmethod` `InstancePartial.__partialmethod__` `InstancePartial.__get__` `CachedInstancePartial._partialmethod` `CachedInstancePartial.__partialmethod__` `CachedInstancePartial.__set_name__` `CachedInstancePartial.__get__` `format_invocation` `format_exp_repr` `format_nonexp_repr` `wraps` `update_wrapper` `_parse_wraps_expected` `FunctionBuilder._argspec_to_dict` `FunctionBuilder.__init__` `FunctionBuilder.get_sig_str` `FunctionBuilder.get_invocation_str` `FunctionBuilder.from_func` `FunctionBuilder.get_func` `FunctionBuilder.get_defaults_dict` `FunctionBuilder.get_arg_names` `FunctionBuilder.add_arg` `FunctionBuilder.remove_arg` `FunctionBuilder._compile` `_indent` `noop` `once`, [boltons/namedutils.py](ledger.md) `namedtuple` `namedlist`

## Without a pull request

- boltons · boltons/funcutils.py — Needs review. reads_annotations · Hints: inspect_formatargspec, get_module_callables, mro_items, dir_dict, copy_function, partial_ordering, InstancePartial._partialmethod, InstancePartial.__partialmethod__, InstancePartial.__get__, CachedInstancePartial._partialmethod, CachedInstancePartial.__partialmethod__, CachedInstancePartial.__set_name__, CachedInstancePartial.__get__, format_invocation, format_exp_repr, format_nonexp_repr, wraps, update_wrapper, &#95;parse_wraps_expected, FunctionBuilder._argspec_to_dict, FunctionBuilder.__init__, FunctionBuilder.get_sig_str, FunctionBuilder.get_invocation_str, FunctionBuilder.from_func, FunctionBuilder.get_func, FunctionBuilder.get_defaults_dict, FunctionBuilder.get_arg_names, FunctionBuilder.add_arg, FunctionBuilder.remove_arg, FunctionBuilder._compile, &#95;indent, noop, once
- boltons · boltons/namedutils.py — Needs review. reads_annotations · Hints: namedtuple, namedlist

## Shift record

- Merged: 3
- Parked (need a decision): 3
- Functions typed: 7
- Attempts: 5
- Tokens used: 188700
- Shift ended: max_batches
- The change to `trace_print_hook` took the most tries (2 tries before merging). [Source](ledger.md)
- In `boltons`, #42 took longest, 3 min from starting work to merge. [Source](events.jsonl)
- Of the functions holding up a merge, `wrap_trace` in #28 was already too complex and had the highest SonarQube complexity score (66). [Source](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=28)
- resumed
- resumed
- resumed

## boltons

- Hinted: 101 before, 7 added, 0 already done on the base, 108 after; 790 left.
- Merged: 3 · Waiting: 3
- Tokens used: 188700
- Input tokens: 2245890
- Cached input tokens: 2104410
- Output tokens: 47220

## Night at a glance

- 11:14 boltons #28 waiting for review
- 11:14 Restart
- 11:18 boltons #42 merged
- 11:20 boltons #43 merged
- 11:20 Restart
- 11:23 Restart
- 11:24 boltons #44 merged
