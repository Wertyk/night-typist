# Night shift ledger

[Morning report](report.md) · [Raw events](../events.jsonl)

Hinted and seen count functions in merged pull requests. Any counts new signature places where available; older rows without a new hint count show the last whole-file count, excluded from the new-hint total. A dash means not counted.

| Library | Pull request | Status | File | Hinted | Seen | Any | Not seen | Proof | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sqlparse | [#17](https://github.com/Wertyk/sqlparse/pull/17) | Merged | sqlparse/cli.py | 1 | 1 | 0 | — | [8fce6a30](../certificates/8fce6a308cfbf6d406ba67f394e6c3773d57d840.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=17) | Hints: main · New hints: 1 |
| sqlparse | [#15](https://github.com/Wertyk/sqlparse/pull/15) | Merged | sqlparse/engine/grouping.py | 0 | 0 | 0 | — | [64d89886](../certificates/64d898867a5762fba6092bbc887706434258f894.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=15) | Left out: &#95;group: No hint in the certified change; no reason was supplied. · New hints: 0 |
| sqlparse | [#18](https://github.com/Wertyk/sqlparse/pull/18) | Merged | sqlparse/engine/statement_splitter.py | 3 | 3 | 0 | — | [12db4b4c](../certificates/12db4b4cd0056fe74e4175cff80baa7071c6c354.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=18) | Hints: StatementSplitter.__init__, StatementSplitter._reset, StatementSplitter._handle_nested_block · New hints: 4 |
| sqlparse | [#12](https://github.com/Wertyk/sqlparse/pull/12) | Needs review | sqlparse/engine/statement_splitter.py | 0 | 0 | — | — | [d00ecdef](../certificates/d00ecdefdbe7e14dc682ccfb74d9429710ca7bbc.json) · [SonarQube: failed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=12) | Quality gate failed on old debt only · Hints: StatementSplitter._handle_closing_keyword, StatementSplitter._change_splitlevel, StatementSplitter.process · [SonarQube](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=12): python:S3776: Refactor this function to reduce its Cognitive Complexity from 23 to the 15 allowed.; python:S3776: Refactor this function to reduce its Cognitive Complexity from 31 to the 15 allowed.; python:S3776: Refactor this function to reduce its Cognitive Complexity from 18 to the 15 allowed. Left for review. |
| sqlparse | [#21](https://github.com/Wertyk/sqlparse/pull/21) | Merged | sqlparse/filters/aligned_indent.py | 3 | 3 | 0 | — | [a66ce582](../certificates/a66ce58255cdef9fa685a4698780a8b88768063b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=21) | Hints: AlignedIndentFilter.__init__, AlignedIndentFilter.nl, AlignedIndentFilter._process_statement · New hints: 7 |
| sqlparse | [#16](https://github.com/Wertyk/sqlparse/pull/16) | Merged | sqlparse/filters/aligned_indent.py | 3 | 3 | 0 | — | [c3086395](../certificates/c3086395daa432f0436ab2ad791ec03fc66ef40f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=16) | Hints: AlignedIndentFilter._process_parenthesis, AlignedIndentFilter._process_identifierlist, AlignedIndentFilter._process_case · New hints: 6 |
| sqlparse | [#24](https://github.com/Wertyk/sqlparse/pull/24) | Merged | sqlparse/filters/aligned_indent.py | 2 | 2 | 0 | — | [a3165f2d](../certificates/a3165f2d4ed36676b9242a867eab182c34024a1b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=24) | Hints: AlignedIndentFilter._split_kwds, AlignedIndentFilter._process_default · Left out: AlignedIndentFilter._next_token: return type would be &#96;tuple&#91;int &#124; None, sql.Token &#124; None&#93;&#96;, but mypy cannot relate &#96;token&#96; truthiness to non-&#96;None&#96; &#96;tidx&#96;, so typing the return makes &#96;tidx += 1&#96; in &#96;_split_kwds&#96; fail without changing code. · New hints: 6 |
| sqlparse | [#19](https://github.com/Wertyk/sqlparse/pull/19) | Merged | sqlparse/filters/aligned_indent.py | 2 | 2 | 0 | — | [094d6a3b](../certificates/094d6a3b94938474a578171a1151e84cbd02e14a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=19) | Hints: AlignedIndentFilter._process, AlignedIndentFilter.process · New hints: 4 |
| sqlparse | [#20](https://github.com/Wertyk/sqlparse/pull/20) | Needs review | sqlparse/filters/others.py | 0 | 0 | — | — | [af1884a2](../certificates/af1884a24b1459b2a3208cbb83065f34ed794a8e.json) · [SonarQube: failed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=20) | Quality gate failed on old debt only · Hints: StripCommentsFilter._process, StripCommentsFilter.process · [SonarQube](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=20): python:S3776: Refactor this function to reduce its Cognitive Complexity from 24 to the 15 allowed. Left for review. |
| sqlparse | [#23](https://github.com/Wertyk/sqlparse/pull/23) | Merged | sqlparse/filters/others.py | 3 | 3 | 0 | — | [c72ae06d](../certificates/c72ae06da3c72fd328b5ca7fc8306b2e55f25de6.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=23) | Hints: StripWhitespaceFilter._stripws, StripWhitespaceFilter._stripws_default, StripWhitespaceFilter._stripws_identifierlist · New hints: 6 |
| sqlparse | [#22](https://github.com/Wertyk/sqlparse/pull/22) | Merged | sqlparse/filters/others.py | 2 | 2 | 0 | — | [b2388188](../certificates/b23881883b68190319c3d49423c1058d8c68e850.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=22) | Hints: StripWhitespaceFilter._stripws_parenthesis, StripWhitespaceFilter.process · New hints: 5 |
| sqlparse | [#27](https://github.com/Wertyk/sqlparse/pull/27) | Merged | sqlparse/filters/others.py | 3 | 3 | 0 | — | [42613b91](../certificates/42613b9177ce3755a50162d24a2d11eb7cbb9175.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=27) | Hints: SpacesAroundOperatorsFilter._process, SpacesAroundOperatorsFilter.process, StripTrailingSemicolonFilter.process · New hints: 6 |
| sqlparse | [#33](https://github.com/Wertyk/sqlparse/pull/33) | Merged | sqlparse/filters/others.py | 1 | 1 | 0 | — | [4ba3c639](../certificates/4ba3c63959c00a996793ef0de68b07862a2e89fe.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=33) | Hints: SerializerUnicode.process · New hints: 2 |
| sqlparse | [#38](https://github.com/Wertyk/sqlparse/pull/38) | Merged | sqlparse/filters/output.py | 3 | 2 | 0 | OutputFilter._process | [5e3ebb21](../certificates/5e3ebb21446193dfbb888cd6ef2a53055261b757.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=38) | Hints: OutputFilter.__init__, OutputFilter._process, OutputFilter.process · New hints: 8 |
| sqlparse | [#25](https://github.com/Wertyk/sqlparse/pull/25) | Merged | sqlparse/filters/output.py | 2 | 2 | 0 | — | [ca0e6cff](../certificates/ca0e6cffb3aecda2a31b415b196a6716853ea0a4.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=25) | Hints: OutputPythonFilter._process, OutputPHPFilter._process · New hints: 8 |
| sqlparse | [#26](https://github.com/Wertyk/sqlparse/pull/26) | Merged | sqlparse/filters/reindent.py | 3 | 3 | 0 | — | [86af7dfa](../certificates/86af7dfa2fdc6a8570fb387c497ddc1151dfd7a7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=26) | Hints: ReindentFilter.__init__, ReindentFilter.leading_ws, ReindentFilter._current_line_len · New hints: 12 |
| sqlparse | [#29](https://github.com/Wertyk/sqlparse/pull/29) | Merged | sqlparse/filters/reindent.py | 2 | 2 | 0 | — | [f382a1ae](../certificates/f382a1ae026b2f68a26b641f1a985742a7530087.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=29) | Hints: ReindentFilter._get_offset, ReindentFilter.nl · Left out: ReindentFilter._next_token: No hint in the certified change; no reason was supplied. · New hints: 6 |
| sqlparse | [#28](https://github.com/Wertyk/sqlparse/pull/28) | Merged | sqlparse/filters/reindent.py | 3 | 3 | 0 | — | [d250eb1e](../certificates/d250eb1e81076e736a85d8a7291eb1d39f0eafea.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=28) | Hints: ReindentFilter._split_kwds, ReindentFilter._split_statements, ReindentFilter._process · New hints: 6 |
| sqlparse | [#31](https://github.com/Wertyk/sqlparse/pull/31) | Merged | sqlparse/filters/reindent.py | 3 | 3 | 0 | — | [86456cff](../certificates/86456cff1b46d1471e439db1fd6375b3f51c5d27.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=31) | Hints: ReindentFilter._process_where, ReindentFilter._process_parenthesis, ReindentFilter._process_function · New hints: 6 |
| sqlparse | [#30](https://github.com/Wertyk/sqlparse/pull/30) | Merged | sqlparse/filters/reindent.py | 3 | 3 | 0 | — | [6af495a8](../certificates/6af495a881ea88870f66f9cd87d08f3c190e6f75.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=30) | Hints: ReindentFilter._process_identifierlist, ReindentFilter._process_case, ReindentFilter._process_values · New hints: 6 |
| sqlparse | [#34](https://github.com/Wertyk/sqlparse/pull/34) | Merged | sqlparse/filters/reindent.py | 1 | 1 | 0 | — | [b10b2306](../certificates/b10b23066340988e0b98b9e4f6ad4d7b41ee9375.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=34) | Hints: ReindentFilter._process_default · Left out: ReindentFilter.process: No hint in the certified change; no reason was supplied. · New hints: 3 |
| sqlparse | [#32](https://github.com/Wertyk/sqlparse/pull/32) | Needs review | sqlparse/filters/right_margin.py | 0 | 0 | — | — | [95e591ea](../certificates/95e591eae927a487404a7e33232aad11bfa82da2.json) · [SonarQube: failed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=32) | Quality gate failed on old debt only · Hints: RightMarginFilter.__init__, RightMarginFilter._process, RightMarginFilter.process · [SonarQube](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=32): python:S3776: Refactor this function to reduce its Cognitive Complexity from 19 to the 15 allowed.; python:S1172: Remove the unused function parameter &quot;group&quot;. Left for review. |
| sqlparse | [#37](https://github.com/Wertyk/sqlparse/pull/37) | Merged | sqlparse/filters/tokens.py | 3 | 3 | 0 | — | [ab36d780](../certificates/ab36d780758516902c4191e5bc23bdf75963bc66.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=37) | Hints: &#95;CaseFilter.__init__, &#95;CaseFilter.process, IdentifierCaseFilter.process · New hints: 6 |
| sqlparse | [#50](https://github.com/Wertyk/sqlparse/pull/50) | Merged | sqlparse/filters/tokens.py | 2 | 2 | 0 | — | [fab7b5db](../certificates/fab7b5db5a0dd3a7e0368b90403b83d3b41d4ce0.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=50) | Hints: TruncateStringFilter.__init__, TruncateStringFilter.process · New hints: 5 |
| sqlparse | [#35](https://github.com/Wertyk/sqlparse/pull/35) | Needs review | sqlparse/formatter.py | 0 | 0 | — | — | [969db00e](../certificates/969db00e9420bc74b8d04bbdf2b01481a015db70.json) · [SonarQube: failed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=35) | Quality gate failed on old debt only · Hints: validate_options · Left out: build_filter_stack: No hint in the certified change; no reason was supplied. · [SonarQube](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=35): python:S3776: Refactor this function to reduce its Cognitive Complexity from 32 to the 15 allowed.; python:S3776: Refactor this function to reduce its Cognitive Complexity from 17 to the 15 allowed. Left for review. |
| sqlparse | [#36](https://github.com/Wertyk/sqlparse/pull/36) | Merged | sqlparse/keywords.py | 3 | 3 | 0 | — | [d560cab2](../certificates/d560cab261c5a5c905760169d25a6b80fce8fd37.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=36) | Hints: DelimitedSpans.__init__, DelimitedSpans.resolve, find_delimited_spans · New hints: 7 |
| sqlparse | [#44](https://github.com/Wertyk/sqlparse/pull/44) | Merged | sqlparse/lexer.py | 3 | 3 | 0 | — | [e7da33f2](../certificates/e7da33f2907da2e69b0214ee5f367b605b1114fe.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=44) | Hints: Lexer.get_default_instance, Lexer.default_initialization, Lexer.clear · New hints: 3 |
| sqlparse | [#40](https://github.com/Wertyk/sqlparse/pull/40) | Merged | sqlparse/lexer.py | 3 | 3 | 0 | — | [8ed0ef8f](../certificates/8ed0ef8f3eef0e7b67dfa100ed01483f57f8b003.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=40) | Hints: Lexer.set_SQL_REGEX, Lexer.add_keywords, Lexer.is_keyword · New hints: 6 |
| sqlparse | [#39](https://github.com/Wertyk/sqlparse/pull/39) | Merged | sqlparse/lexer.py | 1 | 1 | 0 | — | [9ef469f9](../certificates/9ef469f9312907e809fef48d9d59e8568d1c35cc.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=39) | Hints: tokenize · Left out: Lexer.get_tokens: No hint in the certified change; no reason was supplied. · New hints: 5 |
| sqlparse | [#41](https://github.com/Wertyk/sqlparse/pull/41) | Merged | sqlparse/sql.py | 1 | 1 | 0 | — | [1f4b8b17](../certificates/1f4b8b170af0526ce1eaa268954ff5cd3b11ba42.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=41) | Hints: NameAliasMixin.get_real_name · Left out: NameAliasMixin.get_alias: the method can fall through to an implicit &#96;None&#96;, and the project&#39;s mypy reports &#96;Missing return statement &#91;return&#93;&#96; for a &#96;str &#124; None&#96; return type; making the hint valid would require adding &#96;return None&#96; to the body, which changes code. · New hints: 1 |
| sqlparse | [#42](https://github.com/Wertyk/sqlparse/pull/42) | Merged | sqlparse/sql.py | 2 | 2 | 0 | — | [9350cb76](../certificates/9350cb76928a68699d67c149e43225c4a18cf359.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=42) | Hints: Token.__str__, Token.__repr__ · Left out: Token.__init__: No hint in the certified change; no reason was supplied. · New hints: 4 |
| sqlparse | [#49](https://github.com/Wertyk/sqlparse/pull/49) | Merged | sqlparse/sql.py | 3 | 3 | 0 | — | [137594d4](../certificates/137594d490e91bab5cafbc449a9e0bc15268e2fe.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=49) | Hints: Token._get_repr_name, Token._get_repr_value, Token.flatten · New hints: 3 |
| sqlparse | [#43](https://github.com/Wertyk/sqlparse/pull/43) | Merged | sqlparse/sql.py | 2 | 2 | 0 | — | [cb49e53d](../certificates/cb49e53d9bb1bf520d2d6432810842a26786afe6.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=43) | Hints: Token.within, Token.is_child_of · Left out: Token.match: No hint in the certified change; no reason was supplied. · New hints: 7 |
| sqlparse | [#46](https://github.com/Wertyk/sqlparse/pull/46) | Merged | sqlparse/sql.py | 1 | 1 | 0 | — | [c86538a9](../certificates/c86538a95d7f2e3631541ddc98b4f51decbcfc58.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=46) | Hints: Token.has_ancestor · New hints: 2 |
| sqlparse | [#45](https://github.com/Wertyk/sqlparse/pull/45) | Merged | sqlparse/sql.py | 1 | 1 | 0 | — | [9f01e74b](../certificates/9f01e74ba89004e948036cc1b6ba687e1989f7d7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=45) | Hints: TokenList.__str__ · Left out: TokenList.__init__: annotating &#96;tokens: Iterable&#91;Token&#93; &#124; None = None&#96; makes mypy infer &#96;self.tokens: Iterable&#91;Token&#93;&#96;, which breaks &#96;TokenList.__getitem__&#96; (&#96;self.tokens&#91;item&#93;&#96; is not indexable); fixing that would require changing &#96;__init__&#96; (e.g. materializing a list) or &#96;__getitem__&#96;, which is out of scope.; TokenList.__iter__: &#96;-&gt; Iterator&#91;Token&#93;&#96; makes &#96;list(tlist)&#96; in &#96;sqlparse/engine/grouping.py&#96; yield &#96;Token&#96;, and &#96;_group_matching(token, ...)&#96; at grouping.py:70 then fails (&#96;Token&#96; is not &#96;TokenList&#96;), because mypy does not narrow on the &#96;is_group&#96; attribute; fixing it would require changing &#96;grouping.py&#96; or &#96;sql.py&#96; c · New hints: 1 |
| sqlparse | [#57](https://github.com/Wertyk/sqlparse/pull/57) | Merged | sqlparse/sql.py | 2 | 2 | 0 | — | [16f614b2](../certificates/16f614b2a6bded1d7b7e297954bf4cda5471c8e8.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=57) | Hints: TokenList._get_repr_name, TokenList._pprint_tree · Left out: TokenList.__getitem__: No hint in the certified change; no reason was supplied. · New hints: 7 |
| sqlparse | [#47](https://github.com/Wertyk/sqlparse/pull/47) | Merged | sqlparse/sql.py | 2 | 2 | 0 | — | [3581bce7](../certificates/3581bce7da546313435d4a437260e15db73bf061.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=47) | Hints: TokenList.flatten, TokenList.get_sublists · Left out: TokenList.get_token_at_offset: mypy &#96;&#91;return&#93;&#96; (warn-no-return) rejects both &#96;-&gt; Token&#96; and &#96;-&gt; Token &#124; None&#96;: the method has no explicit &#96;return None&#96; fallback and the loop can exit without a return, so any return hint is wrong until code changes, which the task forbids. · New hints: 3 |
| sqlparse | [#48](https://github.com/Wertyk/sqlparse/pull/48) | Merged | sqlparse/sql.py | 2 | 2 | 0 | — | [2c6c6d83](../certificates/2c6c6d83fe0b26c574bf661c63e543b204874405.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=48) | Hints: TokenList._groupable_tokens, TokenList.token_first · Left out: TokenList._token_matching: return annotation omitted because the method has a bare &#96;return None&#96; and also &#96;return None, None&#96;, while &#96;token_first&#96; indexes its result with &#96;&#91;1&#93;&#96;; annotating the return as nullable would make the existing unmodified &#96;token_first&#96; body fail mypy. · New hints: 8 |
| sqlparse | [#52](https://github.com/Wertyk/sqlparse/pull/52) | Merged | sqlparse/sql.py | 1 | 1 | 0 | — | [fb34f6cb](../certificates/fb34f6cbae7966baba3a45d1a80a7b902473ea5a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=52) | Hints: TokenList.token_matching · Left out: TokenList.token_next_by: No hint in the certified change; no reason was supplied.; TokenList.token_not_matching: No hint in the certified change; no reason was supplied. · New hints: 9 |
| sqlparse | [#51](https://github.com/Wertyk/sqlparse/pull/51) | Merged | sqlparse/sql.py | 1 | 1 | 0 | — | [c8abaefb](../certificates/c8abaefbd5844863dd18b7b2adbb6a1ec6af9715.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=51) | Hints: TokenList.token_index · Left out: TokenList.token_prev: return type: the result is a correlated pair — on success &#96;(int, Token)&#96;, on no match &#96;(None, None)&#96; — but callers such as &#96;sqlparse/filters/reindent.py&#96; and &#96;TokenList.insert_after&#96; guard on the token and then index a list with the accompanying index. Typing it as &#96;tuple&#91;int &#124; None, Token &#124; None&#93;&#96; ; TokenList.token_next: return type: same correlated &#96;(index, token)&#96; pair, with the same mypy failures in unchanged callers (&#96;TokenList.insert_after&#96;, &#96;reindent.py&#96;) if the components are typed independently. · New hints: 10 |
| sqlparse | [#54](https://github.com/Wertyk/sqlparse/pull/54) | Merged | sqlparse/sql.py | 0 | 0 | 0 | — | [1614db41](../certificates/1614db41188aed96940964131a32e3adaba95a03.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=54) | Left out: TokenList.group_tokens: No hint in the certified change; no reason was supplied.; TokenList.insert_before: No hint in the certified change; no reason was supplied.; TokenList.insert_after: No hint in the certified change; no reason was supplied. · New hints: 8 |
| sqlparse | [#64](https://github.com/Wertyk/sqlparse/pull/64) | Merged | sqlparse/sql.py | 3 | 3 | 0 | — | [31346362](../certificates/31346362f754a5122a80d1614d32268d4796e258.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=64) | Hints: TokenList.has_alias, TokenList.get_alias, TokenList.get_name · New hints: 3 |
| sqlparse | [#53](https://github.com/Wertyk/sqlparse/pull/53) | Merged | sqlparse/sql.py | 2 | 1 | 0 | TokenList.get_real_name | [fdd9efb4](../certificates/fdd9efb419c3c15b7517e5632a7287cd98a71dfc.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=53) | Hints: TokenList.get_real_name, TokenList.get_parent_name · Left out: TokenList._get_first_name: No hint in the certified change; no reason was supplied. · New hints: 6 |
| sqlparse | [#56](https://github.com/Wertyk/sqlparse/pull/56) | Merged | sqlparse/sql.py | 1 | 1 | 0 | — | [6780b930](../certificates/6780b93060dd542e8b56cc90959bf37e3e652828.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=56) | Hints: Statement.get_type · New hints: 1 |
| sqlparse | [#55](https://github.com/Wertyk/sqlparse/pull/55) | Merged | sqlparse/sql.py | 3 | 3 | 0 | — | [828611bb](../certificates/828611bb2ab39a3b780c05bc07ce7abc859cc02f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=55) | Hints: Identifier.is_wildcard, Identifier.get_typecast, Identifier.get_ordering · New hints: 3 |
| sqlparse | [#59](https://github.com/Wertyk/sqlparse/pull/59) | Merged | sqlparse/sql.py | 3 | 3 | 0 | — | [827dc99c](../certificates/827dc99c695a47cc96832c6a48335f61540e0a55.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=59) | Hints: Identifier.get_array_indices, IdentifierList.get_identifiers, Parenthesis._groupable_tokens · New hints: 3 |
| sqlparse | [#65](https://github.com/Wertyk/sqlparse/pull/65) | Merged | sqlparse/sql.py | 3 | 2 | 0 | SquareBrackets._groupable_tokens | [f698e60a](../certificates/f698e60aea82c7e4d727ed165ca349b2b9246eab.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=65) | Hints: SquareBrackets._groupable_tokens, Comparison.left, Comparison.right |
| sqlparse | [#58](https://github.com/Wertyk/sqlparse/pull/58) | Merged | sqlparse/sql.py | 2 | 2 | 0 | — | [c5b2fec3](../certificates/c5b2fec31126fdcca9344cd2898608423f9445ff.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=58) | Hints: Function.get_parameters, Function.get_window · New hints: 2 |
| sqlparse | [#63](https://github.com/Wertyk/sqlparse/pull/63) | Merged | sqlparse/tokens.py | 1 | 1 | 0 | — | [2883509e](../certificates/2883509e4ca0afd1abc47753eda78a1618084413.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=63) | Hints: &#95;TokenType.__repr__ · Left out: &#95;TokenType.__contains__: No hint in the certified change; no reason was supplied.; &#95;TokenType.__getattr__: No hint in the certified change; no reason was supplied. · New hints: 3 |
| sqlparse | [#60](https://github.com/Wertyk/sqlparse/pull/60) | Merged | sqlparse/utils.py | 2 | 2 | 0 | — | [6a6d0f5e](../certificates/6a6d0f5e5365aa00c5584adb0428fe85051a5a07.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=60) | Hints: split_unquoted_newlines, recurse · Left out: remove_quotes: No hint in the certified change; no reason was supplied. · New hints: 9 |
| sqlparse | [#61](https://github.com/Wertyk/sqlparse/pull/61) | Merged | sqlparse/utils.py | 3 | 3 | 4 | — | [57781cb5](../certificates/57781cb5c031be87759da958bc70a15a1b2f2f80.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=61) | Hints: imt, consume, offset · 2 tries · New hints: 11 · Any without a reason: imt.token, imt.m, imt.t, offset.filter_ · [Witness](../certificates/1337ceeb691933ca55fbae6900d54b81626b6d24.json): Restore the removed or changed code; only edit annotations and their supporting imports or private TypeVars. The Witness refused it; the second try was clean and was merged. |
| sqlparse | [#62](https://github.com/Wertyk/sqlparse/pull/62) | Merged | sqlparse/utils.py | 1 | 1 | 1 | — | [5ec983ce](../certificates/5ec983ce88b54736e90e6894d8dd09448f2bda80.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_sqlparse&pullRequest=62) | Hints: indent · New hints: 3 · Any without a reason: indent.filter_ |
| toolz | [#22](https://github.com/Wertyk/toolz/pull/22) | Merged | toolz/__init__.py | 0 | 0 | 0 | — | [e19fd25c](../certificates/e19fd25c644dd8dabcf639c13e3ce99fa5b9aa26.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=22) | Left out: &#95;_getattr__: No hint in the certified change; no reason was supplied. |
| toolz | [#2](https://github.com/Wertyk/toolz/pull/2) | Merged | toolz/dicttoolz.py | 1 | 1 | 7 | — | [368c1a56](../certificates/368c1a56334545b0bc417151e9f4a3d6884dc78a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=2) | Hints: &#95;get_factory · Left out: merge: No hint in the certified change; no reason was supplied.; merge_with: No hint in the certified change; no reason was supplied. · New hints: 8 · Any without a reason: &#95;get_factory.f, &#95;get_factory.kwargs, &#95;get_factory.return, merge.kwargs, merge.return, merge_with.kwargs, merge_with.return |
| toolz | [#3](https://github.com/Wertyk/toolz/pull/3) | Merged | toolz/dicttoolz.py | 3 | 3 | 9 | — | [d3d1c298](../certificates/d3d1c298b7fe73beff8be7ead2944f9cc4774368.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=3) | Hints: valmap, keymap, itemmap · New hints: 12 · Any without a reason: valmap.d, valmap.factory, valmap.return, keymap.d, keymap.factory, keymap.return, itemmap.d, itemmap.factory, itemmap.return |
| toolz | [#4](https://github.com/Wertyk/toolz/pull/4) | Merged | toolz/dicttoolz.py | 3 | 3 | 9 | — | [d7ea0ad8](../certificates/d7ea0ad819e74778ef07a3a19cf11ec695983ecb.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=4) | Hints: valfilter, keyfilter, itemfilter · New hints: 12 · Any without a reason: valfilter.d, valfilter.factory, valfilter.return, keyfilter.d, keyfilter.factory, keyfilter.return, itemfilter.d, itemfilter.factory, itemfilter.return |
| toolz | [#5](https://github.com/Wertyk/toolz/pull/5) | Merged | toolz/dicttoolz.py | 3 | 3 | 3 | — | [a50eb72a](../certificates/a50eb72aa2d4ef2e711cf9bf2485c06cea4a7b22.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=5) | Hints: assoc, dissoc, assoc_in · New hints: 14 · Any without a reason: assoc.factory, dissoc.kwargs, assoc_in.factory |
| toolz | [#7](https://github.com/Wertyk/toolz/pull/7) | Merged | toolz/dicttoolz.py | 2 | 2 | 8 | — | [de5072a5](../certificates/de5072a56c634acae0dc3a49ede9433b5624995f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=7) | Hints: update_in, get_in · New hints: 11 · Any without a reason: update_in.d, update_in.func, update_in.default, update_in.factory, update_in.return, get_in.coll, get_in.default, get_in.return |
| toolz | [#9](https://github.com/Wertyk/toolz/pull/9) | Merged | toolz/itertoolz.py | 3 | 3 | 2 | — | [c479836f](../certificates/c479836f48624e06dc55ea19ab417dd0d44dbba9.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=9) | Hints: remove, accumulate, groupby · New hints: 10 · Any without a reason: accumulate.initial, groupby.key |
| toolz | [#6](https://github.com/Wertyk/toolz/pull/6) | Needs review | toolz/itertoolz.py | 0 | 0 | — | — | [364ceaa0](../certificates/364ceaa0f2713bf1f6c2ed8b1872b7016d808e38.json) · [SonarQube: failed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=6) | The attempt only reports “Quality gate failed” and the diff does not identify which check failed. What exact quality-gate command and error output did it produce (e.g., mypy, ruff/flake8, pytest, import-order, or Python-version compatibility), so I can give precise corrective feedback on the type-hint diff? · Hints: merge_sorted, &#95;merge_sorted_binary, &#95;merge_sorted_binary_key · [SonarQube](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=6): The quality check failed. Left for review. |
| toolz | [#8](https://github.com/Wertyk/toolz/pull/8) | Merged | toolz/itertoolz.py | 3 | 3 | 1 | — | [080d37d4](../certificates/080d37d432ab65975e91338856557a1300bec1bf.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=8) | Hints: interleave, unique, isiterable · New hints: 7 · Any without a reason: isiterable.x |
| toolz | [#10](https://github.com/Wertyk/toolz/pull/10) | Merged | toolz/itertoolz.py | 1 | 1 | 0 | — | [419209b6](../certificates/419209b63eb152ba284e76e07ea70d9dc720b83f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=10) | Hints: take · Left out: isdistinct: No hint in the certified change; no reason was supplied.; tail: No hint in the certified change; no reason was supplied. · New hints: 6 |
| toolz | [#12](https://github.com/Wertyk/toolz/pull/12) | Merged | toolz/itertoolz.py | 3 | 3 | 0 | — | [15d853bc](../certificates/15d853bccfca642730d7df870d95af6e08597746.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=12) | Hints: drop, take_nth, first · New hints: 8 |
| toolz | [#13](https://github.com/Wertyk/toolz/pull/13) | Merged | toolz/itertoolz.py | 3 | 3 | 0 | — | [8b95539f](../certificates/8b95539feebe13e538d3b660b269baf457151511.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=13) | Hints: second, nth, last · New hints: 7 |
| toolz | [#11](https://github.com/Wertyk/toolz/pull/11) | Merged | toolz/itertoolz.py | 3 | 3 | 8 | — | [93db58e2](../certificates/93db58e2cf351611eee3390e0bf34441297a86f7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=11) | Hints: &#95;get, get, concat · New hints: 10 · Any without a reason: &#95;get.ind, &#95;get.seq, &#95;get.default, &#95;get.return, get.ind, get.seq, get.default, get.return |
| toolz | [#14](https://github.com/Wertyk/toolz/pull/14) | Merged | toolz/itertoolz.py | 3 | 3 | 0 | — | [a1082e05](../certificates/a1082e05760fc8a710094c0fc389334c26edc425.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=14) | Hints: concatv, mapcat, cons · New hints: 8 |
| toolz | [#17](https://github.com/Wertyk/toolz/pull/17) | Merged | toolz/itertoolz.py | 3 | 3 | 2 | — | [b2876e4b](../certificates/b2876e4b2a7291570cbf9a4f3dcdd917f842e229.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=17) | Hints: interpose, frequencies, reduceby · New hints: 10 · Any without a reason: reduceby.key, reduceby.init |
| toolz | [#18](https://github.com/Wertyk/toolz/pull/18) | Merged | toolz/itertoolz.py | 3 | 3 | 2 | — | [fec5dbba](../certificates/fec5dbba7620037b02d8ab6ea5fa31419f363f31.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=18) | Hints: iterate, sliding_window, partition · New hints: 10 · Any without a reason: partition.pad, partition.return |
| toolz | [#15](https://github.com/Wertyk/toolz/pull/15) | Merged | toolz/itertoolz.py | 1 | 1 | 5 | — | [88c96996](../certificates/88c969969f111948a2ffb6a6bc8f7ae224e1afe8.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=15) | Hints: pluck · Left out: partition_all: No hint in the certified change; no reason was supplied.; count: No hint in the certified change; no reason was supplied. · New hints: 7 · Any without a reason: partition_all.return, pluck.ind, pluck.seqs, pluck.default, pluck.return |
| toolz | [#16](https://github.com/Wertyk/toolz/pull/16) | Merged | toolz/itertoolz.py | 2 | 2 | 9 | — | [13645395](../certificates/13645395f6bdea5655a05449c271efa2161b12ad.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=16) | Hints: join, diff · Left out: getter: No hint in the certified change; no reason was supplied. · New hints: 11 · Any without a reason: getter.index, join.leftkey, join.rightkey, join.left_default, join.right_default, join.return, diff.seqs, diff.kwargs, diff.return |
| toolz | [#19](https://github.com/Wertyk/toolz/pull/19) | Merged | toolz/itertoolz.py | 3 | 3 | 1 | — | [809f46aa](../certificates/809f46aa45746552230c94e2648fd58f19f523e7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=19) | Hints: topk, peek, peekn · New hints: 9 · Any without a reason: topk.key |
| toolz | [#20](https://github.com/Wertyk/toolz/pull/20) | Merged | toolz/recipes.py | 2 | 2 | 3 | — | [ffcfec87](../certificates/ffcfec874e6b8909455f23d211af42361584b070.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=20) | Hints: countby, partitionby · New hints: 6 · Any without a reason: countby.key, countby.return, partitionby.func |
| toolz | [#21](https://github.com/Wertyk/toolz/pull/21) | Merged | toolz/utils.py | 1 | 1 | 0 | — | [434cafbe](../certificates/434cafbe6c4ddcfdfccadabc7ecd2835efc75cdd.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_toolz&pullRequest=21) | Hints: raises · New hints: 3 |
| cachetools | [#2](https://github.com/Wertyk/cachetools/pull/2) | Merged | src/cachetools/__init__.py | 3 | 3 | 2 | — | [82fcff53](../certificates/82fcff53dfc95d79a6c42daa742462cf13d56ce6.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=2) | Hints: Cache.__init__, Cache.__repr__, Cache.__getitem__ · New hints: 6 · Any without a reason: Cache.__getitem__.key, Cache.__getitem__.return |
| cachetools | [#1](https://github.com/Wertyk/cachetools/pull/1) | Needs review | src/cachetools/__init__.py | 0 | 0 | — | — | [55e1d746](../certificates/55e1d74653d964a900dcba9771c9e002a607583b.json) · [SonarQube: failed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=1) | Quality gate failed on old debt only · Hints: Cache.__setitem__, Cache.__delitem__, Cache.__contains__ · [SonarQube](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=1): python:S3776: Refactor this function to reduce its Cognitive Complexity from 26 to the 15 allowed. Left for review. |
| cachetools | [#6](https://github.com/Wertyk/cachetools/pull/6) | Merged | src/cachetools/__init__.py | 3 | 2 | 3 | Cache.__missing__ | [bee7ebf6](../certificates/bee7ebf6ccc918c870e6b5ffe2847ee41795decd.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=6) | Hints: Cache.__missing__, Cache.__iter__, Cache.__len__ · New hints: 4 · Any without a reason: Cache.__missing__.key, Cache.__missing__.return, Cache.__iter__.return |
| cachetools | [#3](https://github.com/Wertyk/cachetools/pull/3) | Merged | src/cachetools/__init__.py | 3 | 3 | 0 | — | [7719e998](../certificates/7719e998997ba96f7e139c90ec67363be56d24ef.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=3) | Hints: Cache.__copy__, Cache.get, Cache.pop · New hints: 8 |
| cachetools | [#5](https://github.com/Wertyk/cachetools/pull/5) | Merged | src/cachetools/__init__.py | 3 | 3 | 0 | — | [3e43fa33](../certificates/3e43fa33ee7465ad37967a8c73ec3463c1260869.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=5) | Hints: Cache.setdefault, Cache.clear, Cache.maxsize · New hints: 5 |
| cachetools | [#15](https://github.com/Wertyk/cachetools/pull/15) | Merged | src/cachetools/__init__.py | 1 | 1 | 0 | — | [c2031851](../certificates/c203185180d4200608ba9af8301d3793f9afb934.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=15) | Hints: Cache.currsize · Left out: Cache.getsizeof: No hint in the certified change; no reason was supplied. · New hints: 1 |
| cachetools | [#4](https://github.com/Wertyk/cachetools/pull/4) | Merged | src/cachetools/__init__.py | 1 | 1 | 0 | — | [9d3cf599](../certificates/9d3cf5998f3697aba3bb2cc12990adf65f2429b1.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=4) | Hints: FIFOCache.__init__ · Left out: FIFOCache.__setitem__: No hint in the certified change; no reason was supplied.; FIFOCache.__delitem__: No hint in the certified change; no reason was supplied. · New hints: 8 |
| cachetools | [#7](https://github.com/Wertyk/cachetools/pull/7) | Merged | src/cachetools/__init__.py | 3 | 3 | 0 | — | [66499da8](../certificates/66499da8113f82479b06c66917a9ad9e2d61a22a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=7) | Hints: FIFOCache.__copy__, FIFOCache.popitem, FIFOCache.clear · New hints: 3 |
| cachetools | [#12](https://github.com/Wertyk/cachetools/pull/12) | Merged | src/cachetools/__init__.py | 2 | 2 | 1 | — | [3c5c7fd3](../certificates/3c5c7fd369065a5c4da02d61b39ee369d1e64a8b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=12) | Hints: LFUCache._Link.__init__, LFUCache._Link.__reduce__ · Left out: LFUCache._Link.insert: No hint in the certified change; no reason was supplied. · New hints: 4 · Any without a reason: LFUCache._Link.__reduce__.return |
| cachetools | [#18](https://github.com/Wertyk/cachetools/pull/18) | Merged | src/cachetools/__init__.py | 1 | 1 | 0 | — | [0ca55d37](../certificates/0ca55d374b2c037388a669cc10ef738eee8b1587.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=18) | Hints: LFUCache._Link.unlink · New hints: 1 |
| cachetools | [#8](https://github.com/Wertyk/cachetools/pull/8) | Merged | src/cachetools/__init__.py | 1 | 1 | 5 | — | [2e48ac78](../certificates/2e48ac784a28e7bce8e7e074decf2749694bbfbd.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=8) | Hints: LFUCache.__init__ · Left out: LFUCache.__getitem__: No hint in the certified change; no reason was supplied.; LFUCache.__setitem__: No hint in the certified change; no reason was supplied. · New hints: 8 · Any without a reason: LFUCache.__init__.getsizeof, LFUCache.__getitem__.key, LFUCache.__getitem__.return, LFUCache.__setitem__.key, LFUCache.__setitem__.value |
| cachetools | [#9](https://github.com/Wertyk/cachetools/pull/9) | Merged | src/cachetools/__init__.py | 2 | 2 | 1 | — | [79022f87](../certificates/79022f87db7d7041c80c99beed314d062bd09e99.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=9) | Hints: LFUCache.__copy__, LFUCache.__setstate__ · Left out: LFUCache.__delitem__: No hint in the certified change; no reason was supplied. · New hints: 6 · Any without a reason: LFUCache.__setstate__.state |
| cachetools | [#10](https://github.com/Wertyk/cachetools/pull/10) | Merged | src/cachetools/__init__.py | 3 | 3 | 2 | — | [e6ff2bef](../certificates/e6ff2befa85cd910e69efe8dee7258f97d9c3c6b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=10) | Hints: LFUCache.popitem, LFUCache.clear, LFUCache.__touch · New hints: 4 · Any without a reason: LFUCache.popitem.return, LFUCache.__touch.key |
| cachetools | [#11](https://github.com/Wertyk/cachetools/pull/11) | Merged | src/cachetools/__init__.py | 2 | 2 | 0 | — | [adbb3ae2](../certificates/adbb3ae27048218b191423aa976685f218b7edb9.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=11) | Hints: LRUCache.__init__, LRUCache.__getitem__ · Left out: LRUCache.__setitem__: No hint in the certified change; no reason was supplied. · New hints: 9 |
| cachetools | [#13](https://github.com/Wertyk/cachetools/pull/13) | Merged | src/cachetools/__init__.py | 2 | 2 | 0 | — | [220ea588](../certificates/220ea588de6442e068a79b00cc21fbc142802dab.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=13) | Hints: LRUCache.__copy__, LRUCache.popitem · Left out: LRUCache.__delitem__: No hint in the certified change; no reason was supplied. · New hints: 4 |
| cachetools | [#37](https://github.com/Wertyk/cachetools/pull/37) | Merged | src/cachetools/__init__.py | 1 | 1 | 0 | — | [6d52007b](../certificates/6d52007b2870799763033ce62e8eb39353dc40a9.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=37) | Hints: LRUCache.clear · New hints: 1 |
| cachetools | [#14](https://github.com/Wertyk/cachetools/pull/14) | Merged | src/cachetools/__init__.py | 3 | 3 | 2 | — | [cb331ad1](../certificates/cb331ad10c69b02ac07504b28b111de2ed7089b4.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=14) | Hints: RRCache.__init__, RRCache.__copy__, RRCache.choice · New hints: 7 · Any without a reason: RRCache.__init__.choice, RRCache.choice.return |
| cachetools | [#16](https://github.com/Wertyk/cachetools/pull/16) | Merged | src/cachetools/__init__.py | 1 | 1 | 0 | — | [e54cacd9](../certificates/e54cacd9867825d45e60e15a31a8e8507e8e0cf7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=16) | Hints: RRCache.popitem · Left out: RRCache.__setitem__: No hint in the certified change; no reason was supplied.; RRCache.__delitem__: No hint in the certified change; no reason was supplied. · New hints: 6 |
| cachetools | [#39](https://github.com/Wertyk/cachetools/pull/39) | Merged | src/cachetools/__init__.py | 1 | 1 | 0 | — | [52719390](../certificates/52719390ec689cc6e08ddd0ec0a4b8a638686396.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=39) | Hints: RRCache.clear · New hints: 1 |
| cachetools | [#17](https://github.com/Wertyk/cachetools/pull/17) | Merged | src/cachetools/__init__.py | 3 | 3 | 3 | — | [f070c279](../certificates/f070c279697dea19f03321b8afa7ab48aa53f34e.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=17) | Hints: &#95;TimedCache._Timer.__init__, &#95;TimedCache._Timer.__call__, &#95;TimedCache._Timer.__enter__ · New hints: 4 · Any without a reason: &#95;TimedCache._Timer.__init__.timer, &#95;TimedCache._Timer.__call__.return, &#95;TimedCache._Timer.__enter__.return |
| cachetools | [#19](https://github.com/Wertyk/cachetools/pull/19) | Merged | src/cachetools/__init__.py | 2 | 2 | 2 | — | [33e8746d](../certificates/33e8746d1938cabb0943c2aabb4fbddf8647dbb4.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=19) | Hints: &#95;TimedCache._Timer.__reduce__, &#95;TimedCache._Timer.__getattr__ · New hints: 3 · Any without a reason: &#95;TimedCache._Timer.__reduce__.return, &#95;TimedCache._Timer.__getattr__.return |
| cachetools | [#21](https://github.com/Wertyk/cachetools/pull/21) | Merged | src/cachetools/__init__.py | 2 | 2 | 0 | — | [6f486baf](../certificates/6f486baf56021c51b3a29b5afc45ae9d0dc9076f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=21) | Hints: &#95;TimedCache.currsize, &#95;TimedCache.timer · Left out: &#95;TimedCache.__len__: No hint in the certified change; no reason was supplied. · New hints: 3 |
| cachetools | [#20](https://github.com/Wertyk/cachetools/pull/20) | Merged | src/cachetools/__init__.py | 3 | 3 | 6 | — | [19d876cc](../certificates/19d876cc514dbb8d19ac07c69045be578b2ec7c7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=20) | Hints: &#95;TimedCache.get, &#95;TimedCache.pop, &#95;TimedCache.setdefault · New hints: 9 · Any without a reason: &#95;TimedCache.get.args, &#95;TimedCache.get.kwargs, &#95;TimedCache.pop.args, &#95;TimedCache.pop.kwargs, &#95;TimedCache.setdefault.args, &#95;TimedCache.setdefault.kwargs |
| cachetools | [#22](https://github.com/Wertyk/cachetools/pull/22) | Merged | src/cachetools/__init__.py | 1 | 1 | 0 | — | [0de1af87](../certificates/0de1af87a8ddbe7c47e9cdbf167cf07b992ddf40.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=22) | Hints: &#95;TimedCache.clear · Left out: &#95;TimedCache.expire: No hint in the certified change; no reason was supplied. · New hints: 2 |
| cachetools | [#23](https://github.com/Wertyk/cachetools/pull/23) | Merged | src/cachetools/__init__.py | 3 | 3 | 3 | — | [c0fce1ea](../certificates/c0fce1ea105ceecf8486d23b0a2f86b13a0c88a7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=23) | Hints: TTLCache._Link.__init__, TTLCache._Link.__reduce__, TTLCache._Link.unlink · New hints: 5 · Any without a reason: TTLCache._Link.__init__.key, TTLCache._Link.__init__.expires, TTLCache._Link.__reduce__.return |
| cachetools | [#24](https://github.com/Wertyk/cachetools/pull/24) | Merged | src/cachetools/__init__.py | 3 | 3 | 2 | — | [3574f539](../certificates/3574f5396046b6cc85d126799b328a6d4716852e.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=24) | Hints: TTLCache.__init__, TTLCache.__contains__, TTLCache.__getitem__ · New hints: 10 · Any without a reason: TTLCache.__init__.ttl, TTLCache.__init__.timer |
| cachetools | [#25](https://github.com/Wertyk/cachetools/pull/25) | Merged | src/cachetools/__init__.py | 3 | 3 | 0 | — | [543d81e9](../certificates/543d81e9118331f71647555ad9c1c30632d13b36.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=25) | Hints: TTLCache.__setitem__, TTLCache.__delitem__, TTLCache.__iter__ · New hints: 8 |
| cachetools | [#26](https://github.com/Wertyk/cachetools/pull/26) | Merged | src/cachetools/__init__.py | 3 | 3 | 2 | — | [ff040f46](../certificates/ff040f46844fb1834cb89a407d83497d04ec14bc.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=26) | Hints: TTLCache.__copy__, TTLCache.__setstate__, TTLCache.ttl · New hints: 5 · Any without a reason: TTLCache.__setstate__.state, TTLCache.ttl.return |
| cachetools | [#27](https://github.com/Wertyk/cachetools/pull/27) | Merged | src/cachetools/__init__.py | 2 | 2 | 1 | — | [30e2584b](../certificates/30e2584b4d7c118b66de8ba07ed617619fc57831.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=27) | Hints: TTLCache.popitem, TTLCache.clear · Left out: TTLCache.expire: return hint &#96;list&#91;tuple&#91;_KT, &#95;V&#93;&#93;&#96; would override &#96;_TimedCache.expire(...) -&gt; None&#96; incompatibly, and fixing that requires changing the base class signature. · New hints: 3 · Any without a reason: TTLCache.expire.time |
| cachetools | [#32](https://github.com/Wertyk/cachetools/pull/32) | Merged | src/cachetools/__init__.py | 2 | 2 | 2 | — | [4e0d9ec4](../certificates/4e0d9ec409ea12f1d238283b598c26e78f726b3e.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=32) | Hints: TLRUCache._Item.__init__, TLRUCache._Item.__lt__ · New hints: 5 · Any without a reason: TLRUCache._Item.__init__.key, TLRUCache._Item.__init__.expires |
| cachetools | [#28](https://github.com/Wertyk/cachetools/pull/28) | Merged | src/cachetools/__init__.py | 3 | 3 | 5 | — | [dc80d56d](../certificates/dc80d56dbd962aefdd6f9340e62019152aaf6fc3.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=28) | Hints: TLRUCache.__init__, TLRUCache.__contains__, TLRUCache.__getitem__ · New hints: 10 · Any without a reason: TLRUCache.__init__.ttu, TLRUCache.__init__.timer, TLRUCache.__init__.getsizeof, TLRUCache.__getitem__.cache_getitem, TLRUCache.__getitem__.return |
| cachetools | [#29](https://github.com/Wertyk/cachetools/pull/29) | Merged | src/cachetools/__init__.py | 3 | 3 | 0 | — | [ee054bc1](../certificates/ee054bc156eccb2e0462b7cfe9f6c0f9af39d9f1.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=29) | Hints: TLRUCache.__setitem__, TLRUCache.__delitem__, TLRUCache.__iter__ · New hints: 8 |
| cachetools | [#30](https://github.com/Wertyk/cachetools/pull/30) | Merged | src/cachetools/__init__.py | 2 | 2 | 2 | — | [0d009647](../certificates/0d0096476299ec696f3cbdde5871a183f205eb4c.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=30) | Hints: TLRUCache.__copy__, TLRUCache.ttu · Left out: TLRUCache.expire: No hint in the certified change; no reason was supplied. · New hints: 3 · Any without a reason: TLRUCache.ttu.return, TLRUCache.expire.time |
| cachetools | [#31](https://github.com/Wertyk/cachetools/pull/31) | Merged | src/cachetools/__init__.py | 2 | 2 | 2 | — | [4300e0b3](../certificates/4300e0b30db6d3b73ee19a49739e278be17d94e7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=31) | Hints: TLRUCache.popitem, TLRUCache.clear · Left out: TLRUCache.__delitem: No hint in the certified change; no reason was supplied. · New hints: 4 · Any without a reason: TLRUCache.popitem.return, TLRUCache.__delitem.key |
| cachetools | [#33](https://github.com/Wertyk/cachetools/pull/33) | Merged | src/cachetools/__init__.py | 3 | 3 | 6 | — | [e9133e89](../certificates/e9133e89ed6fde7b94e5eb36359ab4901e00baff.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=33) | Hints: CacheInfo._make_info, cached, cachedmethod · New hints: 17 · Any without a reason: cached.cache, cached.lock, cached.condition, cachedmethod.cache, cachedmethod.lock, cachedmethod.condition |
| cachetools | [#34](https://github.com/Wertyk/cachetools/pull/34) | Merged | src/cachetools/_cached.py | 2 | 2 | 5 | — | [97042550](../certificates/97042550668cd115dcd79074c7bae9a64863655b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=34) | Hints: &#95;WrapperBase.__init__, &#95;WrapperBase.__copy__ · Left out: &#95;WrapperBase.__get__: &#96;types.MethodType(self, obj)&#96; requires a &#96;Callable&#96;, but &#96;_WrapperBase&#96; defines no &#96;__call__&#96;; annotating &#96;self&#96; as &#96;Callable&#96; fails mypy, and using &#96;Any&#96; for &#96;self&#96; would not honestly type the wrapper object, so adding a valid hint requires changing code. · New hints: 7 · Any without a reason: &#95;WrapperBase.__init__.func, &#95;WrapperBase.__init__.cache, &#95;WrapperBase.__init__.key, &#95;WrapperBase.__init__.lock, &#95;WrapperBase.__init__.cond |
| cachetools | [#35](https://github.com/Wertyk/cachetools/pull/35) | Merged | src/cachetools/_cached.py | 3 | 3 | 1 | — | [27c0b1cd](../certificates/27c0b1cd4db7a922d689537e597d0319e0b78e8c.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=35) | Hints: &#95;WrapperBase.__deepcopy__, &#95;WrapperBase.__reduce__, &#95;WrapperBase.__repr__ · New hints: 4 · Any without a reason: &#95;WrapperBase.__deepcopy__.memo |
| cachetools | [#36](https://github.com/Wertyk/cachetools/pull/36) | Merged | src/cachetools/_cached.py | 3 | 3 | 12 | — | [da399719](../certificates/da399719747bccaf0873cdd113f6efc348b70e78.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=36) | Hints: &#95;BasicWrapper.__init__, &#95;LockedWrapper.__init__, &#95;ConditionWrapper.__init__ · New hints: 15 · Any without a reason: &#95;BasicWrapper.__init__.func, &#95;BasicWrapper.__init__.cache, &#95;BasicWrapper.__init__.key, &#95;LockedWrapper.__init__.func, &#95;LockedWrapper.__init__.cache, &#95;LockedWrapper.__init__.key, &#95;LockedWrapper.__init__.lock, &#95;ConditionWrapper.__init__.func, &#95;ConditionWrapper.__init__.cache, &#95;ConditionWrapper.__init__.key, &#95;ConditionWrapper.__init__.lock, &#95;ConditionWrapper.__init__.cond |
| cachetools | [#40](https://github.com/Wertyk/cachetools/pull/40) | Merged | src/cachetools/_cached.py | 3 | 3 | 15 | — | [01e6d8da](../certificates/01e6d8da4a47c22857bfe86224143339c1c09396.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=40) | Hints: &#95;InfoWrapper.__init__, &#95;LockedInfoWrapper.__init__, &#95;ConditionInfoWrapper.__init__ · New hints: 18 · Any without a reason: &#95;InfoWrapper.__init__.func, &#95;InfoWrapper.__init__.cache, &#95;InfoWrapper.__init__.key, &#95;InfoWrapper.__init__.info, &#95;LockedInfoWrapper.__init__.func, &#95;LockedInfoWrapper.__init__.cache, &#95;LockedInfoWrapper.__init__.key, &#95;LockedInfoWrapper.__init__.lock, &#95;LockedInfoWrapper.__init__.info, &#95;ConditionInfoWrapper.__init__.func, &#95;ConditionInfoWrapper.__init__.cache, &#95;ConditionInfoWrapper.__init__.key, &#95;ConditionInfoWrapper.__init__.lock, &#95;ConditionInfoWrapper.__init__.cond, &#95;ConditionInfoWrapper.__init__.info |
| cachetools | [#38](https://github.com/Wertyk/cachetools/pull/38) | Merged | src/cachetools/_cachedmethod.py | 3 | 3 | 7 | — | [b7b08947](../certificates/b7b08947a30c433ae7f812e78ddbc695502b675e.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=38) | Hints: &#95;WrapperBase.__init__, &#95;WrapperBase.__reduce__, &#95;WrapperBase.__repr__ · New hints: 10 · Any without a reason: &#95;WrapperBase.__init__.obj, &#95;WrapperBase.__init__.method, &#95;WrapperBase.__init__.cache, &#95;WrapperBase.__init__.key, &#95;WrapperBase.__init__.lock, &#95;WrapperBase.__init__.cond, &#95;WrapperBase.__reduce__.return |
| cachetools | [#42](https://github.com/Wertyk/cachetools/pull/42) | Merged | src/cachetools/_cachedmethod.py | 3 | 3 | 3 | — | [10b7ca56](../certificates/10b7ca5649e58ea7a95d11ea7e06483b5c0d2320.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=42) | Hints: &#95;WrapperBase.cache, &#95;WrapperBase.cache_lock, &#95;WrapperBase.cache_condition · New hints: 3 · Any without a reason: &#95;WrapperBase.cache.return, &#95;WrapperBase.cache_lock.return, &#95;WrapperBase.cache_condition.return |
| cachetools | [#48](https://github.com/Wertyk/cachetools/pull/48) | Merged | src/cachetools/_cachedmethod.py | 3 | 3 | 10 | — | [071364f6](../certificates/071364f6f47dc952f4c8bd5132f0f29af9ec7f25.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=48) | Hints: &#95;WrapperBase.__none, &#95;BasicWrapper.__init__, &#95;LockedWrapper.__init__ · New hints: 15 · Any without a reason: &#95;WrapperBase.__none._, &#95;BasicWrapper.__init__.obj, &#95;BasicWrapper.__init__.method, &#95;BasicWrapper.__init__.cache, &#95;BasicWrapper.__init__.key, &#95;LockedWrapper.__init__.obj, &#95;LockedWrapper.__init__.method, &#95;LockedWrapper.__init__.cache, &#95;LockedWrapper.__init__.key, &#95;LockedWrapper.__init__.lock |
| cachetools | [#56](https://github.com/Wertyk/cachetools/pull/56) | Merged | src/cachetools/_cachedmethod.py | 3 | 3 | 17 | — | [89b9ec24](../certificates/89b9ec241d9b2f900016eeb9f51a9ce0724f9381.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=56) | Hints: &#95;ConditionWrapper.__init__, &#95;InfoWrapper.__init__, &#95;LockedInfoWrapper.__init__ · New hints: 23 · Any without a reason: &#95;ConditionWrapper.__init__.obj, &#95;ConditionWrapper.__init__.method, &#95;ConditionWrapper.__init__.cache, &#95;ConditionWrapper.__init__.key, &#95;ConditionWrapper.__init__.lock, &#95;ConditionWrapper.__init__.cond, &#95;InfoWrapper.__init__.obj, &#95;InfoWrapper.__init__.method, &#95;InfoWrapper.__init__.cache, &#95;InfoWrapper.__init__.key, &#95;InfoWrapper.__init__.info, &#95;LockedInfoWrapper.__init__.obj, &#95;LockedInfoWrapper.__init__.method, &#95;LockedInfoWrapper.__init__.cache, &#95;LockedInfoWrapper.__init__.key, &#95;LockedInfoWrapper.__init__.lock, &#95;LockedInfoWrapper.__init__.info |
| cachetools | [#41](https://github.com/Wertyk/cachetools/pull/41) | Merged | src/cachetools/_cachedmethod.py | 2 | 2 | 14 | — | [f6bcfc16](../certificates/f6bcfc16ee54c1ca4c4cebfbf23d1c9275b80445.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=41) | Hints: &#95;ConditionInfoWrapper.__init__, &#95;wrapper · New hints: 16 · Any without a reason: &#95;ConditionInfoWrapper.__init__.obj, &#95;ConditionInfoWrapper.__init__.method, &#95;ConditionInfoWrapper.__init__.cache, &#95;ConditionInfoWrapper.__init__.key, &#95;ConditionInfoWrapper.__init__.lock, &#95;ConditionInfoWrapper.__init__.cond, &#95;ConditionInfoWrapper.__init__.info, &#95;wrapper.method, &#95;wrapper.cache, &#95;wrapper.key, &#95;wrapper.lock, &#95;wrapper.cond, &#95;wrapper.info, &#95;wrapper.return |
| cachetools | [#43](https://github.com/Wertyk/cachetools/pull/43) | Merged | src/cachetools/_decorator.py | 3 | 3 | 3 | — | [5089d1fe](../certificates/5089d1fe89a6f2144fed8fc50ef5320138290975.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=43) | Hints: &#95;BasicMixin.__init__, &#95;BasicMixin.__call__, &#95;BasicMixin.cache_clear · New hints: 6 · Any without a reason: &#95;BasicMixin.__call__.args, &#95;BasicMixin.__call__.kwargs, &#95;BasicMixin.__call__.return |
| cachetools | [#44](https://github.com/Wertyk/cachetools/pull/44) | Merged | src/cachetools/_decorator.py | 3 | 3 | 3 | — | [faa8b6e7](../certificates/faa8b6e7f3db59b9bd4473ee107c1c7d6e6a8ebe.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=44) | Hints: &#95;LockedMixin.__init__, &#95;LockedMixin.__call__, &#95;LockedMixin.cache_clear · New hints: 6 · Any without a reason: &#95;LockedMixin.__call__.args, &#95;LockedMixin.__call__.kwargs, &#95;LockedMixin.__call__.return |
| cachetools | [#45](https://github.com/Wertyk/cachetools/pull/45) | Merged | src/cachetools/_decorator.py | 3 | 3 | 3 | — | [7fdd5e71](../certificates/7fdd5e71d97d20743c1bd8cd5465d282db0e1cfc.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=45) | Hints: &#95;ConditionMixin.__init__, &#95;ConditionMixin.__call__, &#95;ConditionMixin.cache_clear · New hints: 6 · Any without a reason: &#95;ConditionMixin.__call__.args, &#95;ConditionMixin.__call__.kwargs, &#95;ConditionMixin.__call__.return |
| cachetools | [#46](https://github.com/Wertyk/cachetools/pull/46) | Merged | src/cachetools/_decorator.py | 3 | 3 | 4 | — | [268ca7dc](../certificates/268ca7dc4d4045d05d0e4f2d36fa49fd5c2b3497.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=46) | Hints: &#95;InfoMixin.__init__, &#95;InfoMixin.__call__, &#95;InfoMixin.cache_clear · New hints: 7 · Any without a reason: &#95;InfoMixin.__init__.info, &#95;InfoMixin.__call__.args, &#95;InfoMixin.__call__.kwargs, &#95;InfoMixin.__call__.return |
| cachetools | [#50](https://github.com/Wertyk/cachetools/pull/50) | Merged | src/cachetools/_decorator.py | 1 | 1 | 1 | — | [036043fc](../certificates/036043fc10bb97dfab00848f7f8baf73c04ac871.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=50) | Hints: &#95;InfoMixin.cache_info · New hints: 2 · Any without a reason: &#95;InfoMixin.cache_info.return |
| cachetools | [#47](https://github.com/Wertyk/cachetools/pull/47) | Merged | src/cachetools/_decorator.py | 3 | 3 | 4 | — | [b9cfc820](../certificates/b9cfc8203acf3826e440c0e0407843b1e96c9748.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=47) | Hints: &#95;LockedInfoMixin.__init__, &#95;LockedInfoMixin.__call__, &#95;LockedInfoMixin.cache_clear · New hints: 7 · Any without a reason: &#95;LockedInfoMixin.__init__.info, &#95;LockedInfoMixin.__call__.args, &#95;LockedInfoMixin.__call__.kwargs, &#95;LockedInfoMixin.__call__.return |
| cachetools | [#57](https://github.com/Wertyk/cachetools/pull/57) | Merged | src/cachetools/_decorator.py | 1 | 1 | 1 | — | [755a0786](../certificates/755a0786043e482ecaa8ae38624167db4f132357.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=57) | Hints: &#95;LockedInfoMixin.cache_info · New hints: 2 · Any without a reason: &#95;LockedInfoMixin.cache_info.return |
| cachetools | [#49](https://github.com/Wertyk/cachetools/pull/49) | Merged | src/cachetools/_decorator.py | 3 | 3 | 4 | — | [1f9b242b](../certificates/1f9b242b4deb535b9f021c86cc126aff6d2d5a80.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=49) | Hints: &#95;ConditionInfoMixin.__init__, &#95;ConditionInfoMixin.__call__, &#95;ConditionInfoMixin.cache_clear · New hints: 7 · Any without a reason: &#95;ConditionInfoMixin.__init__.info, &#95;ConditionInfoMixin.__call__.args, &#95;ConditionInfoMixin.__call__.kwargs, &#95;ConditionInfoMixin.__call__.return |
| cachetools | [#58](https://github.com/Wertyk/cachetools/pull/58) | Merged | src/cachetools/_decorator.py | 1 | 1 | 1 | — | [8a4a4fe0](../certificates/8a4a4fe01deebdb92815f0d86870c86c3ea73b1e.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=58) | Hints: &#95;ConditionInfoMixin.cache_info · New hints: 2 · Any without a reason: &#95;ConditionInfoMixin.cache_info.return |
| cachetools | [#51](https://github.com/Wertyk/cachetools/pull/51) | Merged | src/cachetools/func.py | 3 | 3 | 4 | — | [2bc822bb](../certificates/2bc822bba0c922503fd530351b7f984847dcf165.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=51) | Hints: &#95;UnboundTTLCache.__init__, &#95;UnboundTTLCache.maxsize, &#95;cache · New hints: 8 · Any without a reason: &#95;UnboundTTLCache.__init__.ttl, &#95;UnboundTTLCache.__init__.timer, &#95;cache.cache, &#95;cache.return |
| cachetools | [#52](https://github.com/Wertyk/cachetools/pull/52) | Merged | src/cachetools/func.py | 3 | 3 | 6 | — | [2d2ae023](../certificates/2d2ae02399295b567540a1709cd84caf55ccac27.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=52) | Hints: fifo_cache, lfu_cache, lru_cache · New hints: 9 · Any without a reason: fifo_cache.maxsize, fifo_cache.return, lfu_cache.maxsize, lfu_cache.return, lru_cache.maxsize, lru_cache.return |
| cachetools | [#53](https://github.com/Wertyk/cachetools/pull/53) | Merged | src/cachetools/func.py | 2 | 2 | 7 | — | [b847ef5a](../certificates/b847ef5affec85fcb0480db93a697823cd9ebdbd.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=53) | Hints: rr_cache, ttl_cache · New hints: 9 · Any without a reason: rr_cache.maxsize, rr_cache.choice, rr_cache.return, ttl_cache.maxsize, ttl_cache.ttl, ttl_cache.timer, ttl_cache.return |
| cachetools | [#54](https://github.com/Wertyk/cachetools/pull/54) | Merged | src/cachetools/keys.py | 3 | 3 | 10 | — | [505cc4f7](../certificates/505cc4f70c2d876a60e998fa8b6783f8c21cdb42.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=54) | Hints: hashkey, methodkey, typedkey · New hints: 10 · Any without a reason: hashkey.args, hashkey.kwargs, hashkey.return, methodkey.self, methodkey.args, methodkey.kwargs, methodkey.return, typedkey.args, typedkey.kwargs, typedkey.return |
| cachetools | [#55](https://github.com/Wertyk/cachetools/pull/55) | Merged | src/cachetools/keys.py | 1 | 1 | 4 | — | [f8e27b55](../certificates/f8e27b557dc12170e6cfcfd4b92755442d29a9c3.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_cachetools&pullRequest=55) | Hints: typedmethodkey · New hints: 4 · Any without a reason: typedmethodkey.self, typedmethodkey.args, typedmethodkey.kwargs, typedmethodkey.return |
| jmespath.py | [#1](https://github.com/Wertyk/jmespath.py/pull/1) | Merged | jmespath/__init__.py | 2 | 2 | 2 | — | [9229cf66](../certificates/9229cf6676ad98e6c26cea6242622d3a8a6e8e1d.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=1) | Hints: compile, search · New hints: 6 · Any without a reason: search.data, search.return |
| jmespath.py | [#2](https://github.com/Wertyk/jmespath.py/pull/2) | Merged | jmespath/ast.py | 3 | 3 | 6 | — | [a144fcd0](../certificates/a144fcd08340aa93391fed85f54d27310b7a0d0f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=2) | Hints: comparator, current_node, expref · New hints: 7 · Any without a reason: comparator.first, comparator.second, comparator.return, current_node.return, expref.expression, expref.return |
| jmespath.py | [#3](https://github.com/Wertyk/jmespath.py/pull/3) | Merged | jmespath/ast.py | 3 | 3 | 7 | — | [34198369](../certificates/34198369885e8f723f5a3510658948d80294a4a2.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=3) | Hints: function_expression, field, filter_projection · New hints: 9 · Any without a reason: function_expression.args, function_expression.return, field.return, filter_projection.left, filter_projection.right, filter_projection.comparator, filter_projection.return |
| jmespath.py | [#4](https://github.com/Wertyk/jmespath.py/pull/4) | Merged | jmespath/ast.py | 3 | 3 | 4 | — | [56ef0716](../certificates/56ef0716a4110670881a5884fb331a06f6eaa64d.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=4) | Hints: flatten, identity, index · New hints: 5 · Any without a reason: flatten.node, flatten.return, identity.return, index.return |
| jmespath.py | [#5](https://github.com/Wertyk/jmespath.py/pull/5) | Merged | jmespath/ast.py | 3 | 3 | 6 | — | [d0652a5f](../certificates/d0652a5f42434da0e58daa1a70fc18d1bfcdae7c.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=5) | Hints: index_expression, key_val_pair, literal · New hints: 7 · Any without a reason: index_expression.children, index_expression.return, key_val_pair.node, key_val_pair.return, literal.literal_value, literal.return |
| jmespath.py | [#8](https://github.com/Wertyk/jmespath.py/pull/8) | Merged | jmespath/ast.py | 3 | 3 | 7 | — | [15f19831](../certificates/15f19831df1a3a39ed6846342098a7b0925c5d72.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=8) | Hints: multi_select_dict, multi_select_list, or_expression · New hints: 7 · Any without a reason: multi_select_dict.nodes, multi_select_dict.return, multi_select_list.nodes, multi_select_list.return, or_expression.left, or_expression.right, or_expression.return |
| jmespath.py | [#10](https://github.com/Wertyk/jmespath.py/pull/10) | Merged | jmespath/ast.py | 3 | 3 | 8 | — | [493e81e9](../certificates/493e81e95bac2335acf57c9f8efa85701b5283ec.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=10) | Hints: and_expression, not_expression, pipe · New hints: 8 · Any without a reason: and_expression.left, and_expression.right, and_expression.return, not_expression.expr, not_expression.return, pipe.left, pipe.right, pipe.return |
| jmespath.py | [#6](https://github.com/Wertyk/jmespath.py/pull/6) | Merged | jmespath/ast.py | 0 | 0 | 3 | — | [b7773bc5](../certificates/b7773bc5a3aca638d3edb2b10cfa4808d6b10fce.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=6) | Left out: projection: No hint in the certified change; no reason was supplied.; subexpression: No hint in the certified change; no reason was supplied.; slice: No hint in the certified change; no reason was supplied. · New hints: 3 · Any without a reason: projection.return, subexpression.return, slice.return |
| jmespath.py | [#13](https://github.com/Wertyk/jmespath.py/pull/13) | Merged | jmespath/ast.py | 1 | 1 | 3 | — | [6af7281f](../certificates/6af7281f44e65a9a734ef18817bb4fa07f0e19da.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=13) | Hints: value_projection · New hints: 3 · Any without a reason: value_projection.left, value_projection.right, value_projection.return |
| jmespath.py | [#7](https://github.com/Wertyk/jmespath.py/pull/7) | Merged | jmespath/compat.py | 3 | 3 | 1 | — | [89c7e87b](../certificates/89c7e87bc1a399a26249c0deebfc5591989321a8.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=7) | Hints: with_str_method, with_repr_method, get_methods · New hints: 6 · Any without a reason: get_methods.return |
| jmespath.py | [#9](https://github.com/Wertyk/jmespath.py/pull/9) | Merged | jmespath/exceptions.py | 2 | 2 | 1 | — | [e1f6e147](../certificates/e1f6e1476346532414abc5ebb4ef922d2f1f4c03.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=9) | Hints: ParseError.__init__, ParseError.__str__ · New hints: 6 · Any without a reason: ParseError.__init__.token_value |
| jmespath.py | [#36](https://github.com/Wertyk/jmespath.py/pull/36) | Merged | jmespath/exceptions.py | 1 | 1 | 0 | — | [11f04a26](../certificates/11f04a2609f0fc76f1465cf7046744d2dce51c2a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=36) | Hints: IncompleteExpressionError.__str__ · Left out: IncompleteExpressionError.set_expression: annotating the &#96;expression&#96; parameter as &#96;str&#96; makes mypy reject &#96;self.expression = expression&#96; because &#96;ParseError.__init__&#96; assigns &#96;None&#96; to &#96;self.expression&#96;, inferring it as &#96;None&#96;; fixing that requires annotating the base class outside the requested methods (or a forbidden cast/ignore). Using · New hints: 2 |
| jmespath.py | [#40](https://github.com/Wertyk/jmespath.py/pull/40) | Merged | jmespath/exceptions.py | 2 | 2 | 1 | — | [d9da9904](../certificates/d9da9904c5aa4bc90fbeab0a9f76863e1783d6f1.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=40) | Hints: LexerError.__init__, LexerError.__str__ · New hints: 6 · Any without a reason: LexerError.__init__.expression |
| jmespath.py | [#11](https://github.com/Wertyk/jmespath.py/pull/11) | Merged | jmespath/exceptions.py | 3 | 3 | 0 | — | [6fb02120](../certificates/6fb02120405d727ef725e028a555d00e42262369.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=11) | Hints: ArityError.__init__, ArityError.__str__, ArityError._pluralize · New hints: 8 |
| jmespath.py | [#12](https://github.com/Wertyk/jmespath.py/pull/12) | Merged | jmespath/exceptions.py | 3 | 3 | 1 | — | [be3aa916](../certificates/be3aa916758e0fb33b23ace07169a223bcb78251.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=12) | Hints: VariadictArityError.__str__, JMESPathTypeError.__init__, JMESPathTypeError.__str__ · New hints: 7 · Any without a reason: JMESPathTypeError.__init__.current_value |
| jmespath.py | [#51](https://github.com/Wertyk/jmespath.py/pull/51) | Merged | jmespath/exceptions.py | 1 | 1 | 0 | — | [06cb6d7e](../certificates/06cb6d7e3a89ba59406a08ea53c6fbdf5ab78bbe.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=51) | Hints: EmptyExpressionError.__init__ · New hints: 1 |
| jmespath.py | [#14](https://github.com/Wertyk/jmespath.py/pull/14) | Needs review | jmespath/lexer.py | 0 | 0 | — | — | [9cf929ae](../certificates/9cf929aea8035e7ce3d8fc3804e3019d777385dd.json) · [SonarQube: failed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=14) | Quality gate failed on old debt only · Hints: Lexer._consume_number · Left out: Lexer.tokenize: No hint in the certified change; no reason was supplied.; Lexer._initialize_for_expression: No hint in the certified change; no reason was supplied. · [SonarQube](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=14): python:S3776: Refactor this function to reduce its Cognitive Complexity from 39 to the 15 allowed. Left for review. |
| jmespath.py | [#15](https://github.com/Wertyk/jmespath.py/pull/15) | Merged | jmespath/lexer.py | 3 | 3 | 1 | — | [7fdc44bc](../certificates/7fdc44bca9c366c8f4fd96d3f4d82c71d5eff037.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=15) | Hints: Lexer._next, Lexer._consume_until, Lexer._consume_literal · New hints: 4 · Any without a reason: Lexer._consume_literal.return |
| jmespath.py | [#16](https://github.com/Wertyk/jmespath.py/pull/16) | Merged | jmespath/lexer.py | 3 | 3 | 3 | — | [184caaa8](../certificates/184caaa8bc1dc698f75ca87729a4849949ddff2d.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=16) | Hints: Lexer._consume_quoted_identifier, Lexer._consume_raw_string_literal, Lexer._match_or_else · New hints: 6 · Any without a reason: Lexer._consume_quoted_identifier.return, Lexer._consume_raw_string_literal.return, Lexer._match_or_else.return |
| jmespath.py | [#17](https://github.com/Wertyk/jmespath.py/pull/17) | Merged | jmespath/parser.py | 2 | 2 | 0 | — | [f15b9d63](../certificates/f15b9d63bcfae08f46585864069ca42f83457d53.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=17) | Hints: Parser.__init__, Parser.parse · Left out: Parser._do_parse: No hint in the certified change; no reason was supplied. · New hints: 5 |
| jmespath.py | [#18](https://github.com/Wertyk/jmespath.py/pull/18) | Merged | jmespath/parser.py | 3 | 3 | 3 | — | [e017ab07](../certificates/e017ab070312c8cd9f865e021b11e426d8cc0694.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=18) | Hints: Parser._parse, Parser._expression, Parser._token_nud_literal · New hints: 6 · Any without a reason: Parser._expression.return, Parser._token_nud_literal.token, Parser._token_nud_literal.return |
| jmespath.py | [#19](https://github.com/Wertyk/jmespath.py/pull/19) | Merged | jmespath/parser.py | 3 | 3 | 6 | — | [4b87d6d8](../certificates/4b87d6d8596a126de40403395d054b83fff9fe31.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=19) | Hints: Parser._token_nud_unquoted_identifier, Parser._token_nud_quoted_identifier, Parser._token_nud_star · New hints: 6 · Any without a reason: Parser._token_nud_unquoted_identifier.token, Parser._token_nud_unquoted_identifier.return, Parser._token_nud_quoted_identifier.token, Parser._token_nud_quoted_identifier.return, Parser._token_nud_star.token, Parser._token_nud_star.return |
| jmespath.py | [#20](https://github.com/Wertyk/jmespath.py/pull/20) | Merged | jmespath/parser.py | 3 | 3 | 6 | — | [711460b0](../certificates/711460b065ca4f3953b12478619a093c8cac0c64.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=20) | Hints: Parser._token_nud_filter, Parser._token_nud_lbrace, Parser._token_nud_lparen · New hints: 6 · Any without a reason: Parser._token_nud_filter.token, Parser._token_nud_filter.return, Parser._token_nud_lbrace.token, Parser._token_nud_lbrace.return, Parser._token_nud_lparen.token, Parser._token_nud_lparen.return |
| jmespath.py | [#21](https://github.com/Wertyk/jmespath.py/pull/21) | Merged | jmespath/parser.py | 3 | 3 | 6 | — | [5b74a6fa](../certificates/5b74a6fa272b89325f8c03376210fe0a50f7a26b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=21) | Hints: Parser._token_nud_flatten, Parser._token_nud_not, Parser._token_nud_lbracket · New hints: 6 · Any without a reason: Parser._token_nud_flatten.token, Parser._token_nud_flatten.return, Parser._token_nud_not.token, Parser._token_nud_not.return, Parser._token_nud_lbracket.token, Parser._token_nud_lbracket.return |
| jmespath.py | [#22](https://github.com/Wertyk/jmespath.py/pull/22) | Merged | jmespath/parser.py | 3 | 3 | 4 | — | [700f9687](../certificates/700f96874949e61727405eb4e43d8ab9df333a82.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=22) | Hints: Parser._parse_index_expression, Parser._parse_slice_expression, Parser._token_nud_current · New hints: 4 · Any without a reason: Parser._parse_index_expression.return, Parser._parse_slice_expression.return, Parser._token_nud_current.token, Parser._token_nud_current.return |
| jmespath.py | [#23](https://github.com/Wertyk/jmespath.py/pull/23) | Merged | jmespath/parser.py | 3 | 3 | 6 | — | [d738c2cc](../certificates/d738c2cc2edaab91737d535e502e8261cfd29c73.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=23) | Hints: Parser._token_nud_expref, Parser._token_led_dot, Parser._token_led_pipe · New hints: 6 · Any without a reason: Parser._token_nud_expref.token, Parser._token_nud_expref.return, Parser._token_led_dot.left, Parser._token_led_dot.return, Parser._token_led_pipe.left, Parser._token_led_pipe.return |
| jmespath.py | [#24](https://github.com/Wertyk/jmespath.py/pull/24) | Merged | jmespath/parser.py | 3 | 3 | 6 | — | [f429e370](../certificates/f429e3709627cc874d23621aeda1ae0382fd5e14.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=24) | Hints: Parser._token_led_or, Parser._token_led_and, Parser._token_led_lparen · New hints: 6 · Any without a reason: Parser._token_led_or.left, Parser._token_led_or.return, Parser._token_led_and.left, Parser._token_led_and.return, Parser._token_led_lparen.left, Parser._token_led_lparen.return |
| jmespath.py | [#25](https://github.com/Wertyk/jmespath.py/pull/25) | Merged | jmespath/parser.py | 3 | 3 | 6 | — | [dfdffaa9](../certificates/dfdffaa92e1a621d23fe4aebc1de4640dc8ca71c.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=25) | Hints: Parser._token_led_filter, Parser._token_led_eq, Parser._token_led_ne · New hints: 6 · Any without a reason: Parser._token_led_filter.left, Parser._token_led_filter.return, Parser._token_led_eq.left, Parser._token_led_eq.return, Parser._token_led_ne.left, Parser._token_led_ne.return |
| jmespath.py | [#26](https://github.com/Wertyk/jmespath.py/pull/26) | Merged | jmespath/parser.py | 3 | 3 | 6 | — | [bb0fdd9f](../certificates/bb0fdd9fbeb296eaa728ba0ff334c9a8001e8e1f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=26) | Hints: Parser._token_led_gt, Parser._token_led_gte, Parser._token_led_lt · New hints: 6 · Any without a reason: Parser._token_led_gt.left, Parser._token_led_gt.return, Parser._token_led_gte.left, Parser._token_led_gte.return, Parser._token_led_lt.left, Parser._token_led_lt.return |
| jmespath.py | [#27](https://github.com/Wertyk/jmespath.py/pull/27) | Merged | jmespath/parser.py | 3 | 3 | 6 | — | [455fe26a](../certificates/455fe26a9b4dc29e3b7cb6bbd3ddb96d9ee6d72c.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=27) | Hints: Parser._token_led_lte, Parser._token_led_flatten, Parser._token_led_lbracket · New hints: 6 · Any without a reason: Parser._token_led_lte.left, Parser._token_led_lte.return, Parser._token_led_flatten.left, Parser._token_led_flatten.return, Parser._token_led_lbracket.left, Parser._token_led_lbracket.return |
| jmespath.py | [#28](https://github.com/Wertyk/jmespath.py/pull/28) | Merged | jmespath/parser.py | 3 | 3 | 6 | — | [ece9507b](../certificates/ece9507b5dd8d2f8e52692a75870993e5b73b4be.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=28) | Hints: Parser._project_if_slice, Parser._parse_comparator, Parser._parse_multi_select_list · New hints: 7 · Any without a reason: Parser._project_if_slice.left, Parser._project_if_slice.right, Parser._project_if_slice.return, Parser._parse_comparator.left, Parser._parse_comparator.return, Parser._parse_multi_select_list.return |
| jmespath.py | [#29](https://github.com/Wertyk/jmespath.py/pull/29) | Merged | jmespath/parser.py | 2 | 2 | 2 | — | [8e88eaeb](../certificates/8e88eaebf0020263a4c69eea8b7302476f841216.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=29) | Hints: Parser._parse_multi_select_hash, Parser._parse_projection_rhs · Left out: Parser._parse_dot_rhs: No hint in the certified change; no reason was supplied. · New hints: 4 · Any without a reason: Parser._parse_multi_select_hash.return, Parser._parse_projection_rhs.return |
| jmespath.py | [#30](https://github.com/Wertyk/jmespath.py/pull/30) | Merged | jmespath/parser.py | 1 | 1 | 2 | — | [3940c370](../certificates/3940c37097f8d5b4421c05db64030f4b179643c0.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=30) | Hints: Parser._match · Left out: Parser._error_nud_token: &#96;-&gt; NoReturn&#96; rejected by mypy with &quot;Implicit return in function which does not return&quot; because the unannotated &#96;_raise_parse_error_for_token&#96; call is not recognized as always raising without changing code.; Parser._error_led_token: same reason. · New hints: 4 · Any without a reason: Parser._error_nud_token.token, Parser._error_led_token.token |
| jmespath.py | [#31](https://github.com/Wertyk/jmespath.py/pull/31) | Merged | jmespath/parser.py | 3 | 3 | 0 | — | [a4c4c946](../certificates/a4c4c946a228b62dfe1ec8dfb7361585b67873ae.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=31) | Hints: Parser._match_multiple_tokens, Parser._advance, Parser._current_token · New hints: 4 |
| jmespath.py | [#32](https://github.com/Wertyk/jmespath.py/pull/32) | Merged | jmespath/parser.py | 3 | 2 | 2 | Parser._raise_parse_error_for_token | [6dd3c8f2](../certificates/6dd3c8f240b8fb98ede5c558d78c8f6368619f9e.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=32) | Hints: Parser._lookahead, Parser._lookahead_token, Parser._raise_parse_error_for_token · New hints: 7 · Any without a reason: Parser._lookahead_token.return, Parser._raise_parse_error_for_token.token |
| jmespath.py | [#33](https://github.com/Wertyk/jmespath.py/pull/33) | Merged | jmespath/parser.py | 2 | 1 | 1 | Parser._raise_parse_error_maybe_eof | [aa489f17](../certificates/aa489f17266e218e2a4cea35c3a971c42fe394bb.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=33) | Hints: Parser._raise_parse_error_maybe_eof, Parser.purge · New hints: 5 · Any without a reason: Parser._raise_parse_error_maybe_eof.token |
| jmespath.py | [#34](https://github.com/Wertyk/jmespath.py/pull/34) | Merged | jmespath/parser.py | 3 | 3 | 3 | — | [851af2a9](../certificates/851af2a9776be64c8d207924fd20e3d1e27f5cfc.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=34) | Hints: ParsedResult.__init__, ParsedResult.search, ParsedResult._render_dot_file · New hints: 7 · Any without a reason: ParsedResult.__init__.parsed, ParsedResult.search.value, ParsedResult.search.return |
| jmespath.py | [#35](https://github.com/Wertyk/jmespath.py/pull/35) | Merged | jmespath/parser.py | 1 | 0 | 0 | ParsedResult.__repr__ | [d28bda84](../certificates/d28bda849bc4c2e8ffaa88b78b4220b7b6cc50f4.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=35) | Hints: ParsedResult.__repr__ · New hints: 1 |
| jmespath.py | [#37](https://github.com/Wertyk/jmespath.py/pull/37) | Merged | jmespath/visitor.py | 2 | 2 | 1 | — | [0a8baa43](../certificates/0a8baa434185f549c0eb9123312b9e5a28b74107.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=37) | Hints: &#95;is_actual_number, Options.__init__ · New hints: 5 · Any without a reason: Options.__init__.dict_cls |
| jmespath.py | [#45](https://github.com/Wertyk/jmespath.py/pull/45) | Merged | jmespath/visitor.py | 2 | 2 | 5 | — | [e958a507](../certificates/e958a507fc6101a75d4055063009b4e5cc2e52da.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=45) | Hints: &#95;Expression.__init__, &#95;Expression.visit · New hints: 7 · Any without a reason: &#95;Expression.__init__.expression, &#95;Expression.visit.node, &#95;Expression.visit.args, &#95;Expression.visit.kwargs, &#95;Expression.visit.return |
| jmespath.py | [#38](https://github.com/Wertyk/jmespath.py/pull/38) | Merged | jmespath/visitor.py | 3 | 2 | 8 | Visitor.default_visit | [f3c56820](../certificates/f3c56820d65bde2e65cc2e0e7569a473ec323b21.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=38) | Hints: Visitor.__init__, Visitor.visit, Visitor.default_visit · New hints: 9 · Any without a reason: Visitor.visit.node, Visitor.visit.args, Visitor.visit.kwargs, Visitor.visit.return, Visitor.default_visit.node, Visitor.default_visit.args, Visitor.default_visit.kwargs, Visitor.default_visit.return |
| jmespath.py | [#39](https://github.com/Wertyk/jmespath.py/pull/39) | Merged | jmespath/visitor.py | 2 | 1 | 7 | TreeInterpreter.default_visit | [008ef613](../certificates/008ef613e2d3db517e5010c160304a92bf387c7f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=39) | Hints: TreeInterpreter.default_visit, TreeInterpreter.visit_subexpression · Left out: TreeInterpreter.__init__: No hint in the certified change; no reason was supplied. · New hints: 8 · Any without a reason: TreeInterpreter.default_visit.node, TreeInterpreter.default_visit.args, TreeInterpreter.default_visit.kwargs, TreeInterpreter.default_visit.return, TreeInterpreter.visit_subexpression.node, TreeInterpreter.visit_subexpression.value, TreeInterpreter.visit_subexpression.return |
| jmespath.py | [#41](https://github.com/Wertyk/jmespath.py/pull/41) | Merged | jmespath/visitor.py | 3 | 3 | 9 | — | [0042129a](../certificates/0042129afc0a7a5f6be36f9959f134d0e9241575.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=41) | Hints: TreeInterpreter.visit_field, TreeInterpreter.visit_comparator, TreeInterpreter.visit_current · New hints: 9 · Any without a reason: TreeInterpreter.visit_field.node, TreeInterpreter.visit_field.value, TreeInterpreter.visit_field.return, TreeInterpreter.visit_comparator.node, TreeInterpreter.visit_comparator.value, TreeInterpreter.visit_comparator.return, TreeInterpreter.visit_current.node, TreeInterpreter.visit_current.value, TreeInterpreter.visit_current.return |
| jmespath.py | [#42](https://github.com/Wertyk/jmespath.py/pull/42) | Merged | jmespath/visitor.py | 3 | 3 | 8 | — | [9e08b59d](../certificates/9e08b59da3570ad4d2433d07343532161bacb0e7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=42) | Hints: TreeInterpreter.visit_expref, TreeInterpreter.visit_function_expression, TreeInterpreter.visit_filter_projection · New hints: 9 · Any without a reason: TreeInterpreter.visit_expref.node, TreeInterpreter.visit_expref.value, TreeInterpreter.visit_function_expression.node, TreeInterpreter.visit_function_expression.value, TreeInterpreter.visit_function_expression.return, TreeInterpreter.visit_filter_projection.node, TreeInterpreter.visit_filter_projection.value, TreeInterpreter.visit_filter_projection.return |
| jmespath.py | [#43](https://github.com/Wertyk/jmespath.py/pull/43) | Merged | jmespath/visitor.py | 3 | 3 | 9 | — | [2921d26a](../certificates/2921d26afabb444047a480be61b5fad7a4d78d3d.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=43) | Hints: TreeInterpreter.visit_flatten, TreeInterpreter.visit_identity, TreeInterpreter.visit_index · New hints: 9 · Any without a reason: TreeInterpreter.visit_flatten.node, TreeInterpreter.visit_flatten.value, TreeInterpreter.visit_flatten.return, TreeInterpreter.visit_identity.node, TreeInterpreter.visit_identity.value, TreeInterpreter.visit_identity.return, TreeInterpreter.visit_index.node, TreeInterpreter.visit_index.value, TreeInterpreter.visit_index.return |
| jmespath.py | [#44](https://github.com/Wertyk/jmespath.py/pull/44) | Merged | jmespath/visitor.py | 3 | 3 | 9 | — | [0220651f](../certificates/0220651f9dfd9a1365dcc5284d7a252212dff75a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=44) | Hints: TreeInterpreter.visit_index_expression, TreeInterpreter.visit_slice, TreeInterpreter.visit_key_val_pair · New hints: 9 · Any without a reason: TreeInterpreter.visit_index_expression.node, TreeInterpreter.visit_index_expression.value, TreeInterpreter.visit_index_expression.return, TreeInterpreter.visit_slice.node, TreeInterpreter.visit_slice.value, TreeInterpreter.visit_slice.return, TreeInterpreter.visit_key_val_pair.node, TreeInterpreter.visit_key_val_pair.value, TreeInterpreter.visit_key_val_pair.return |
| jmespath.py | [#49](https://github.com/Wertyk/jmespath.py/pull/49) | Merged | jmespath/visitor.py | 3 | 3 | 9 | — | [3b651f06](../certificates/3b651f0642019e54b2eb45c0c66fe10a47ce1ddf.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=49) | Hints: TreeInterpreter.visit_literal, TreeInterpreter.visit_multi_select_dict, TreeInterpreter.visit_multi_select_list · New hints: 9 · Any without a reason: TreeInterpreter.visit_literal.node, TreeInterpreter.visit_literal.value, TreeInterpreter.visit_literal.return, TreeInterpreter.visit_multi_select_dict.node, TreeInterpreter.visit_multi_select_dict.value, TreeInterpreter.visit_multi_select_dict.return, TreeInterpreter.visit_multi_select_list.node, TreeInterpreter.visit_multi_select_list.value, TreeInterpreter.visit_multi_select_list.return |
| jmespath.py | [#46](https://github.com/Wertyk/jmespath.py/pull/46) | Merged | jmespath/visitor.py | 3 | 3 | 8 | — | [36af1900](../certificates/36af1900352839074176873501ce64ba4450c668.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=46) | Hints: TreeInterpreter.visit_or_expression, TreeInterpreter.visit_and_expression, TreeInterpreter.visit_not_expression · New hints: 9 · Any without a reason: TreeInterpreter.visit_or_expression.node, TreeInterpreter.visit_or_expression.value, TreeInterpreter.visit_or_expression.return, TreeInterpreter.visit_and_expression.node, TreeInterpreter.visit_and_expression.value, TreeInterpreter.visit_and_expression.return, TreeInterpreter.visit_not_expression.node, TreeInterpreter.visit_not_expression.value |
| jmespath.py | [#47](https://github.com/Wertyk/jmespath.py/pull/47) | Merged | jmespath/visitor.py | 3 | 3 | 9 | — | [5b2c47a0](../certificates/5b2c47a0fb53b2843fbf7df9d18a7009e236968e.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=47) | Hints: TreeInterpreter.visit_pipe, TreeInterpreter.visit_projection, TreeInterpreter.visit_value_projection · New hints: 9 · Any without a reason: TreeInterpreter.visit_pipe.node, TreeInterpreter.visit_pipe.value, TreeInterpreter.visit_pipe.return, TreeInterpreter.visit_projection.node, TreeInterpreter.visit_projection.value, TreeInterpreter.visit_projection.return, TreeInterpreter.visit_value_projection.node, TreeInterpreter.visit_value_projection.value, TreeInterpreter.visit_value_projection.return |
| jmespath.py | [#48](https://github.com/Wertyk/jmespath.py/pull/48) | Merged | jmespath/visitor.py | 2 | 2 | 2 | — | [901aa509](../certificates/901aa5099718f664dd6999d17f526805409ac1a5.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=48) | Hints: TreeInterpreter._is_false, TreeInterpreter._is_true · New hints: 4 · Any without a reason: TreeInterpreter._is_false.value, TreeInterpreter._is_true.value |
| jmespath.py | [#50](https://github.com/Wertyk/jmespath.py/pull/50) | Merged | jmespath/visitor.py | 3 | 3 | 4 | — | [0a49350d](../certificates/0a49350d3085557a3dab598ebe6baf837a8ddc07.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_jmespath.py&pullRequest=50) | Hints: GraphvizVisitor.__init__, GraphvizVisitor.visit, GraphvizVisitor._visit · New hints: 8 · Any without a reason: GraphvizVisitor.visit.node, GraphvizVisitor.visit.args, GraphvizVisitor.visit.kwargs, GraphvizVisitor._visit.node |
| python-sortedcontainers | [#1](https://github.com/Wertyk/python-sortedcontainers/pull/1) | Merged | src/sortedcontainers/sorteddict.py | 3 | 3 | 3 | — | [c29d3ca2](../certificates/c29d3ca243505caee3b4c997f75077a9bffed438.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=1) | Hints: SortedDict.__init__, SortedDict.key, SortedDict.iloc · New hints: 5 · Any without a reason: SortedDict.__init__.args, SortedDict.__init__.kwargs, SortedDict.key.return |
| python-sortedcontainers | [#3](https://github.com/Wertyk/python-sortedcontainers/pull/3) | Merged | src/sortedcontainers/sorteddict.py | 3 | 3 | 2 | — | [d6601a09](../certificates/d6601a09c04b972bcc6082b701f54c56ccbe54cf.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=3) | Hints: SortedDict.clear, SortedDict.__delitem__, SortedDict.__iter__ · New hints: 4 · Any without a reason: SortedDict.__delitem__.key, SortedDict.__iter__.return |
| python-sortedcontainers | [#2](https://github.com/Wertyk/python-sortedcontainers/pull/2) | Merged | src/sortedcontainers/sorteddict.py | 2 | 2 | 4 | — | [6c6581e7](../certificates/6c6581e7661626095968924e13d2ebe1d67e42e7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=2) | Hints: SortedDict.__reversed__, SortedDict.__setitem__ · Left out: SortedDict.__or__: its return can be either a new &#96;SortedDict&#96; or the &#96;NotImplemented&#96; singleton, and &#96;NotImplementedType&#96; is not available under the Python 3.9 name set, so no accurate return annotation is possible without changing code. (&#96;Any&#96; would incorrectly imply the return can be anything.) · New hints: 5 · Any without a reason: SortedDict.__reversed__.return, SortedDict.__setitem__.key, SortedDict.__setitem__.value, SortedDict.__or__.other |
| python-sortedcontainers | [#6](https://github.com/Wertyk/python-sortedcontainers/pull/6) | Merged | src/sortedcontainers/sorteddict.py | 3 | 3 | 2 | — | [12afd89c](../certificates/12afd89cd43db63d865616b71d58bc5bacae5cf1.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=6) | Hints: SortedDict.__ror__, SortedDict.__ior__, SortedDict.copy · New hints: 8 · Any without a reason: SortedDict.__ror__.return, SortedDict.__ior__.other |
| python-sortedcontainers | [#7](https://github.com/Wertyk/python-sortedcontainers/pull/7) | Merged | src/sortedcontainers/sorteddict.py | 1 | 1 | 0 | — | [7b7bab7a](../certificates/7b7bab7aa90c21200736c86b04df44a3b349521e.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=7) | Hints: SortedDict.fromkeys · Left out: SortedDict.keys: mypy rejects &#96;SortedKeysView&#96; as an override of &#96;dict.keys()&#96; returning &#96;dict_keys&#91;Any, Any&#93;&#96;; it cannot be made right without changing the class hierarchy or returning a false type (&#96;Any&#96;).; SortedDict.items: mypy rejects &#96;SortedItemsView&#96; as an override of &#96;dict.items()&#96; returning &#96;dict_items&#91;Any, Any&#93;&#96;; it cannot be made right without changing the class hierarchy or returning a false type (&#96;Any&#96;). · New hints: 4 |
| python-sortedcontainers | [#8](https://github.com/Wertyk/python-sortedcontainers/pull/8) | Merged | src/sortedcontainers/sorteddict.py | 1 | 1 | 0 | — | [1f5110f8](../certificates/1f5110f8d5bf8a4c99460e4657cd0b1cf1d0c348.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=8) | Hints: SortedDict._NotGiven.__repr__ · Left out: SortedDict.values: its return type &#96;SortedValuesView&#96; is incompatible with the inherited &#96;dict.values&#96; return type &#96;dict_values&#91;Any, Any&#93;&#96;, and fixing that would require changing code (mypy override error). · New hints: 1 |
| python-sortedcontainers | [#4](https://github.com/Wertyk/python-sortedcontainers/pull/4) | Merged | src/sortedcontainers/sorteddict.py | 3 | 3 | 5 | — | [35289ebe](../certificates/35289ebe972ae851990ca80eb282acd6e808a4c0.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=4) | Hints: SortedDict.pop, SortedDict.popitem, SortedDict.peekitem · New hints: 7 · Any without a reason: SortedDict.pop.key, SortedDict.pop.default, SortedDict.pop.return, SortedDict.popitem.return, SortedDict.peekitem.return |
| python-sortedcontainers | [#5](https://github.com/Wertyk/python-sortedcontainers/pull/5) | Merged | src/sortedcontainers/sorteddict.py | 3 | 3 | 6 | — | [9207af6b](../certificates/9207af6b2415219a0e139ffdec0c805537e2f6c8.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=5) | Hints: SortedDict.setdefault, SortedDict.update, SortedDict.__reduce__ · New hints: 7 · Any without a reason: SortedDict.setdefault.key, SortedDict.setdefault.default, SortedDict.setdefault.return, SortedDict.update.args, SortedDict.update.kwargs, SortedDict.__reduce__.return |
| python-sortedcontainers | [#19](https://github.com/Wertyk/python-sortedcontainers/pull/19) | Merged | src/sortedcontainers/sorteddict.py | 3 | 3 | 1 | — | [f7d8371b](../certificates/f7d8371b979949c4eb0fc35807575687e169b236.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=19) | Hints: SortedDict.__repr__, SortedDict._check, &#95;view_delitem · New hints: 5 · Any without a reason: &#95;view_delitem.self |
| python-sortedcontainers | [#24](https://github.com/Wertyk/python-sortedcontainers/pull/24) | Merged | src/sortedcontainers/sorteddict.py | 1 | 1 | 0 | — | [a44ffd21](../certificates/a44ffd2107ed1474c182407c5b12af30c21f0026.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=24) | Hints: SortedKeysView.__getitem__ · Left out: SortedKeysView._from_iterable: No hint in the certified change; no reason was supplied. · New hints: 3 |
| python-sortedcontainers | [#9](https://github.com/Wertyk/python-sortedcontainers/pull/9) | Merged | src/sortedcontainers/sorteddict.py | 2 | 2 | 1 | — | [c8cf8c24](../certificates/c8cf8c248f93ec6f02bc808b83c95097012e5a08.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=9) | Hints: SortedItemsView.__getitem__, SortedValuesView.__getitem__ · Left out: SortedItemsView._from_iterable: return annotation omitted because its actual &#96;SortedSet&#96; return type is incompatible with the inherited &#96;ItemsView._from_iterable&#96; return type &#96;set&#91;_S&#93;&#96;; fixing that requires changing code. · New hints: 5 · Any without a reason: SortedItemsView._from_iterable.it |
| python-sortedcontainers | [#10](https://github.com/Wertyk/python-sortedcontainers/pull/10) | Merged | src/sortedcontainers/sortedlist.py | 2 | 2 | 1 | — | [bb2f738e](../certificates/bb2f738e9c618af1de067b9e1d068d750be1732c.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=10) | Hints: SortedList.__init__, SortedList.key · Left out: SortedList.__new__: annotating it causes &#96;./.typist/check&#96; to fail its witness check on &#96;tests/test_coverage_sortedkeylist_modulo.py::test_new_error&#96; (recorder/plain test-result mismatch); every annotation form tried reproduced it, while leaving &#96;__new__&#96; unannotated certifies. · New hints: 4 · Any without a reason: SortedList.__init__.key |
| python-sortedcontainers | [#11](https://github.com/Wertyk/python-sortedcontainers/pull/11) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 1 | — | [d1883a24](../certificates/d1883a2483408eb1e14d9ad278c172f913aedaca.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=11) | Hints: SortedList._reset, SortedList.clear, SortedList.add · New hints: 5 · Any without a reason: SortedList.add.value |
| python-sortedcontainers | [#15](https://github.com/Wertyk/python-sortedcontainers/pull/15) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 0 | — | [ee112bf6](../certificates/ee112bf6400009c745860766315f01bb52e696b9.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=15) | Hints: SortedList._expand, SortedList.update, SortedList.__contains__ · New hints: 6 |
| python-sortedcontainers | [#12](https://github.com/Wertyk/python-sortedcontainers/pull/12) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 2 | — | [28af6e26](../certificates/28af6e261d1c5068e54991965602a124a8a19ae9.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=12) | Hints: SortedList.discard, SortedList.remove, SortedList._delete · New hints: 7 · Any without a reason: SortedList.discard.value, SortedList.remove.value |
| python-sortedcontainers | [#13](https://github.com/Wertyk/python-sortedcontainers/pull/13) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 0 | — | [5db262d4](../certificates/5db262d4f5fa85c59204f0ec79cf64e01d7a728a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=13) | Hints: SortedList._loc, SortedList._pos, SortedList._build_index · New hints: 6 |
| python-sortedcontainers | [#14](https://github.com/Wertyk/python-sortedcontainers/pull/14) | Merged | src/sortedcontainers/sortedlist.py | 2 | 1 | 0 | SortedList.__setitem__ | [2c0ab28e](../certificates/2c0ab28e141571fcb78623f519981b24d9cd64d3.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=14) | Hints: SortedList.__delitem__, SortedList.__setitem__ · Left out: SortedList.__getitem__: a single &#96;int &#124; slice -&gt; &#95;T &#124; List&#91;_T&#93;&#96; hint fails mypy because the existing &#96;_getitem = &#95;_getitem__&#96; alias loses overload precision at line 818; precise typing requires adding overload definitions or changing code, which the checker rejects as non-annotation changes. · New hints: 5 |
| python-sortedcontainers | [#18](https://github.com/Wertyk/python-sortedcontainers/pull/18) | Merged | src/sortedcontainers/sortedlist.py | 3 | 2 | 0 | SortedList.reverse | [c852e459](../certificates/c852e4595eaa13e0594fc1b555dab0c805aa6050.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=18) | Hints: SortedList.__iter__, SortedList.__reversed__, SortedList.reverse · New hints: 3 |
| python-sortedcontainers | [#16](https://github.com/Wertyk/python-sortedcontainers/pull/16) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 0 | — | [71b9c14b](../certificates/71b9c14bcd142397234bba4f45e0818fd9ffb71a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=16) | Hints: SortedList.islice, SortedList._islice, SortedList.irange · New hints: 15 |
| python-sortedcontainers | [#17](https://github.com/Wertyk/python-sortedcontainers/pull/17) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 2 | — | [5ddc8f16](../certificates/5ddc8f162ff72d5e3cd970525440d8288f0c519a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=17) | Hints: SortedList.__len__, SortedList.bisect_left, SortedList.bisect_right · New hints: 5 · Any without a reason: SortedList.bisect_left.value, SortedList.bisect_right.value |
| python-sortedcontainers | [#23](https://github.com/Wertyk/python-sortedcontainers/pull/23) | Merged | src/sortedcontainers/sortedlist.py | 3 | 2 | 2 | SortedList.append | [940d25e9](../certificates/940d25e9c61075983f3a1be74f95cbc63e64ac86.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=23) | Hints: SortedList.count, SortedList.copy, SortedList.append · New hints: 5 · Any without a reason: SortedList.count.value, SortedList.append.value |
| python-sortedcontainers | [#21](https://github.com/Wertyk/python-sortedcontainers/pull/21) | Merged | src/sortedcontainers/sortedlist.py | 2 | 0 | 0 | SortedList.extend, SortedList.insert | [5109de29](../certificates/5109de292bea58ecf2336615466a2f197cc57413.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=21) | Hints: SortedList.extend, SortedList.insert · Left out: SortedList.pop: No hint in the certified change; no reason was supplied. · New hints: 6 |
| python-sortedcontainers | [#20](https://github.com/Wertyk/python-sortedcontainers/pull/20) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 1 | — | [115aa55d](../certificates/115aa55d75816d81246ae62cee14213eaca2f142.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=20) | Hints: SortedList.index, SortedList.__add__, SortedList.__iadd__ · New hints: 8 · Any without a reason: SortedList.index.value |
| python-sortedcontainers | [#35](https://github.com/Wertyk/python-sortedcontainers/pull/35) | Merged | src/sortedcontainers/sortedlist.py | 2 | 2 | 0 | — | [6fb2708a](../certificates/6fb2708aa6f334c37eb5627c85e0bd872b4c4373.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=35) | Hints: SortedList.__mul__, SortedList.__imul__ · Left out: SortedList.__make_cmp: the method is defined in the class body without &#96;&#64;staticmethod&#96; (it is only wrapped later via &#96;staticmethod(__make_cmp)&#96;), so mypy rejects any hint on it with “&quot;self&quot; parameter missing for a non-static method”; fixing that would require changing the code by adding a decorator, which is out of scope. · New hints: 4 |
| python-sortedcontainers | [#22](https://github.com/Wertyk/python-sortedcontainers/pull/22) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 0 | — | [412bc3f6](../certificates/412bc3f642c16d98a47385e1764c888cca17b90a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=22) | Hints: SortedList.__reduce__, SortedList.__repr__, SortedList._check · New hints: 3 |
| python-sortedcontainers | [#32](https://github.com/Wertyk/python-sortedcontainers/pull/32) | Merged | src/sortedcontainers/sortedlist.py | 1 | 1 | 0 | — | [72e63874](../certificates/72e638743aef1d4fc2207563824cf48a85c6c0ec.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=32) | Hints: identity · New hints: 2 |
| python-sortedcontainers | [#29](https://github.com/Wertyk/python-sortedcontainers/pull/29) | Merged | src/sortedcontainers/sortedlist.py | 2 | 2 | 2 | — | [ddfcca09](../certificates/ddfcca09028f4414b61c2c47cb7b55ff3ae75722.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=29) | Hints: SortedKeyList.__init__, SortedKeyList.__new__ · Left out: SortedKeyList.key: &#96;SortedKeyList&#96; inherits &#96;SortedList.key&#96;, whose existing return hint is &#96;None&#96;; a callable return type is an incompatible override, and fixing that would require changing &#96;SortedList.key&#96;. · New hints: 7 · Any without a reason: SortedKeyList.__init__.key, SortedKeyList.__new__.key |
| python-sortedcontainers | [#25](https://github.com/Wertyk/python-sortedcontainers/pull/25) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 0 | — | [c9fe08ca](../certificates/c9fe08cae8a4e6c8489e8883dedf46fdce5cca66.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=25) | Hints: SortedKeyList.clear, SortedKeyList.add, SortedKeyList._expand · New hints: 5 |
| python-sortedcontainers | [#26](https://github.com/Wertyk/python-sortedcontainers/pull/26) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 0 | — | [9ddf7a1c](../certificates/9ddf7a1c62e22aaca36708c8cf8a53f452f21912.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=26) | Hints: SortedKeyList.update, SortedKeyList.__contains__, SortedKeyList.discard · New hints: 6 |
| python-sortedcontainers | [#27](https://github.com/Wertyk/python-sortedcontainers/pull/27) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 0 | — | [4a564ced](../certificates/4a564ced83193ba0bc033181911ffe84ccbae319.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=27) | Hints: SortedKeyList.remove, SortedKeyList._delete, SortedKeyList.irange · New hints: 10 |
| python-sortedcontainers | [#28](https://github.com/Wertyk/python-sortedcontainers/pull/28) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 2 | — | [dcdd4048](../certificates/dcdd4048eb4304b06460469ae3c8d25e1ee606f3.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=28) | Hints: SortedKeyList.irange_key, SortedKeyList.bisect_left, SortedKeyList.bisect_right · New hints: 9 · Any without a reason: SortedKeyList.irange_key.min_key, SortedKeyList.irange_key.max_key |
| python-sortedcontainers | [#31](https://github.com/Wertyk/python-sortedcontainers/pull/31) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 3 | — | [d1d8160c](../certificates/d1d8160c8d1e6db00c27f283a947c839f7fe517a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=31) | Hints: SortedKeyList.bisect_key_left, SortedKeyList.bisect_key_right, SortedKeyList.count · New hints: 6 · Any without a reason: SortedKeyList.bisect_key_left.key, SortedKeyList.bisect_key_right.key, SortedKeyList.count.value |
| python-sortedcontainers | [#30](https://github.com/Wertyk/python-sortedcontainers/pull/30) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 0 | — | [7a1dbd87](../certificates/7a1dbd874b2f6e283b1d14f881aff65c9453e29f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=30) | Hints: SortedKeyList.copy, SortedKeyList.index, SortedKeyList.__add__ · New hints: 7 |
| python-sortedcontainers | [#44](https://github.com/Wertyk/python-sortedcontainers/pull/44) | Merged | src/sortedcontainers/sortedlist.py | 3 | 3 | 0 | — | [9a864ede](../certificates/9a864ede4a274e803164e979e6d72bfb9f6d68eb.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=44) | Hints: SortedKeyList.__mul__, SortedKeyList.__reduce__, SortedKeyList.__repr__ · New hints: 4 |
| python-sortedcontainers | [#33](https://github.com/Wertyk/python-sortedcontainers/pull/33) | Merged | src/sortedcontainers/sortedlist.py | 1 | 1 | 0 | — | [b17c8395](../certificates/b17c839512dafa3686ad9ad645e3afa52aabb681.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=33) | Hints: SortedKeyList._check · New hints: 1 |
| python-sortedcontainers | [#34](https://github.com/Wertyk/python-sortedcontainers/pull/34) | Merged | src/sortedcontainers/sortedset.py | 3 | 3 | 3 | — | [50c1e5b2](../certificates/50c1e5b2181b1d73ffe9d02a71c9ff97326cdde4.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=34) | Hints: SortedSet.__init__, SortedSet._fromset, SortedSet.key · New hints: 8 · Any without a reason: SortedSet.__init__.key, SortedSet._fromset.key, SortedSet.key.return |
| python-sortedcontainers | [#37](https://github.com/Wertyk/python-sortedcontainers/pull/37) | Merged | src/sortedcontainers/sortedset.py | 3 | 3 | 1 | — | [8017ba08](../certificates/8017ba08ac9164ba0763ba63a3891e080eb265b0.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=37) | Hints: SortedSet.__contains__, SortedSet.__getitem__, SortedSet.__delitem__ · New hints: 6 · Any without a reason: SortedSet.__getitem__.return |
| python-sortedcontainers | [#36](https://github.com/Wertyk/python-sortedcontainers/pull/36) | Merged | src/sortedcontainers/sortedset.py | 3 | 3 | 2 | — | [cd3f287a](../certificates/cd3f287a2b1414122a5853b0a734d2ed002a0267.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=36) | Hints: SortedSet.__make_cmp, SortedSet.__len__, SortedSet.__iter__ · New hints: 6 · Any without a reason: SortedSet.__make_cmp.set_op, SortedSet.__make_cmp.return |
| python-sortedcontainers | [#38](https://github.com/Wertyk/python-sortedcontainers/pull/38) | Merged | src/sortedcontainers/sortedset.py | 3 | 3 | 0 | — | [f6641377](../certificates/f66413778ef82982a55bc91948aecf0929eeec47.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=38) | Hints: SortedSet.__reversed__, SortedSet.add, SortedSet.clear · New hints: 4 |
| python-sortedcontainers | [#39](https://github.com/Wertyk/python-sortedcontainers/pull/39) | Merged | src/sortedcontainers/sortedset.py | 3 | 3 | 2 | — | [16f58e09](../certificates/16f58e092ebca2d9716cd137096c3edfb1b324e3.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=39) | Hints: SortedSet.copy, SortedSet.count, SortedSet.discard · New hints: 5 · Any without a reason: SortedSet.count.value, SortedSet.discard.value |
| python-sortedcontainers | [#41](https://github.com/Wertyk/python-sortedcontainers/pull/41) | Merged | src/sortedcontainers/sortedset.py | 3 | 3 | 2 | — | [13a94d8c](../certificates/13a94d8cb7bd1b9a65c0f66efee8a5f5bad67e11.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=41) | Hints: SortedSet.pop, SortedSet.remove, SortedSet.difference · New hints: 6 · Any without a reason: SortedSet.pop.return, SortedSet.remove.value |
| python-sortedcontainers | [#40](https://github.com/Wertyk/python-sortedcontainers/pull/40) | Merged | src/sortedcontainers/sortedset.py | 3 | 3 | 0 | — | [ed9885ef](../certificates/ed9885ef911bfb80dcac63f1bdaf17e1f70ab3fa.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=40) | Hints: SortedSet.difference_update, SortedSet.intersection, SortedSet.intersection_update · New hints: 6 |
| python-sortedcontainers | [#43](https://github.com/Wertyk/python-sortedcontainers/pull/43) | Merged | src/sortedcontainers/sortedset.py | 3 | 3 | 2 | — | [fc00e852](../certificates/fc00e8525ed0c5b4998847654a3f5f1478581a80.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=43) | Hints: SortedSet.symmetric_difference, SortedSet.symmetric_difference_update, SortedSet.union · New hints: 6 · Any without a reason: SortedSet.symmetric_difference.other, SortedSet.union.iterables |
| python-sortedcontainers | [#42](https://github.com/Wertyk/python-sortedcontainers/pull/42) | Merged | src/sortedcontainers/sortedset.py | 3 | 3 | 1 | — | [e5f24e22](../certificates/e5f24e2298fb56707ab5f74cfdc4b8d84c64d17b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=42) | Hints: SortedSet.update, SortedSet.__reduce__, SortedSet.__repr__ · New hints: 4 · Any without a reason: SortedSet.__reduce__.return |
| python-sortedcontainers | [#45](https://github.com/Wertyk/python-sortedcontainers/pull/45) | Merged | src/sortedcontainers/sortedset.py | 1 | 1 | 0 | — | [42262cef](../certificates/42262cef6c9f4359e923495204a64a09afa516c2.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_python-sortedcontainers&pullRequest=45) | Hints: SortedSet._check · New hints: 1 |
| boltons | [#6](https://github.com/Wertyk/boltons/pull/6) | Merged | boltons/cacheutils.py | 2 | 0 | 0 | RLock.__enter__, RLock.__exit__ | [ed421b93](../certificates/ed421b937ac83f9bec373ea067d64a05b3f255a1.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=6) | Hints: RLock.__enter__, RLock.__exit__ · New hints: 5 |
| boltons | [#5](https://github.com/Wertyk/boltons/pull/5) | Merged | boltons/cacheutils.py | 3 | 2 | 2 | LRI._print_ll | [5ec79eb9](../certificates/5ec79eb95d5629fe3b24255faad0dc7bf472f50b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=5) | Hints: LRI.__init__, LRI._init_ll, LRI._print_ll · New hints: 6 · Any without a reason: LRI.__init__.values, LRI.__init__.on_miss |
| boltons | [#9](https://github.com/Wertyk/boltons/pull/9) | Merged | boltons/cacheutils.py | 3 | 3 | 5 | — | [cfedd2eb](../certificates/cfedd2ebf8e193ed36566681deca4158e00ca67b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=9) | Hints: LRI._get_flattened_ll, LRI._get_link_and_move_to_front_of_ll, LRI._set_key_and_add_to_front_of_ll · New hints: 6 · Any without a reason: LRI._get_flattened_ll.return, LRI._get_link_and_move_to_front_of_ll.key, LRI._get_link_and_move_to_front_of_ll.return, LRI._set_key_and_add_to_front_of_ll.key, LRI._set_key_and_add_to_front_of_ll.value |
| boltons | [#7](https://github.com/Wertyk/boltons/pull/7) | Merged | boltons/cacheutils.py | 3 | 3 | 6 | — | [d7eec312](../certificates/d7eec312c8a5f12cd58dca69f85bb3457bbd870a.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=7) | Hints: LRI._set_key_and_evict_last_in_ll, LRI._remove_from_ll, LRI.__setitem__ · New hints: 8 · Any without a reason: LRI._set_key_and_evict_last_in_ll.key, LRI._set_key_and_evict_last_in_ll.value, LRI._set_key_and_evict_last_in_ll.return, LRI._remove_from_ll.key, LRI.__setitem__.key, LRI.__setitem__.value |
| boltons | [#8](https://github.com/Wertyk/boltons/pull/8) | Merged | boltons/cacheutils.py | 3 | 3 | 5 | — | [86f53bcd](../certificates/86f53bcd071ef4ee3f53c28c323c61ad72a22f09.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=8) | Hints: LRI.__getitem__, LRI.get, LRI.__delitem__ · New hints: 7 · Any without a reason: LRI.__getitem__.key, LRI.__getitem__.return, LRI.get.key, LRI.get.return, LRI.__delitem__.key |
| boltons | [#10](https://github.com/Wertyk/boltons/pull/10) | Merged | boltons/cacheutils.py | 3 | 3 | 5 | — | [b882bec5](../certificates/b882bec58799f0314f3406288351ef5c3345d0e2.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=10) | Hints: LRI.copy, LRI.setdefault, LRI.update · New hints: 7 · Any without a reason: LRI.setdefault.key, LRI.setdefault.default, LRI.setdefault.return, LRI.update.E, LRI.update.F |
| boltons | [#19](https://github.com/Wertyk/boltons/pull/19) | Merged | boltons/cacheutils.py | 3 | 3 | 0 | — | [ff6c3b62](../certificates/ff6c3b6252eb59b87bebab58e8874dcf9e2f4350.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=19) | Hints: LRI.__ior__, LRI.__eq__, LRI.__repr__ · New hints: 5 |
| boltons | [#11](https://github.com/Wertyk/boltons/pull/11) | Merged | boltons/cacheutils.py | 1 | 1 | 1 | — | [27c6a8ce](../certificates/27c6a8cebecb5a2050a34019ac2799fc85750fe3.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=11) | Hints: LRU.__getitem__ · New hints: 2 · Any without a reason: LRU.__getitem__.return |
| boltons | [#20](https://github.com/Wertyk/boltons/pull/20) | Merged | boltons/cacheutils.py | 3 | 2 | 1 | &#95;HashedKey.__repr__ | [9c098354](../certificates/9c0983548f9f59849cf98ab428371646171f8823.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=20) | Hints: &#95;HashedKey.__init__, &#95;HashedKey.__hash__, &#95;HashedKey.__repr__ · New hints: 4 · Any without a reason: &#95;HashedKey.__init__.key |
| boltons | [#12](https://github.com/Wertyk/boltons/pull/12) | Merged | boltons/cacheutils.py | 1 | 1 | 3 | — | [377d914f](../certificates/377d914fe764b29bcc45d5183888513ef92479fb.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=12) | Hints: make_cache_key · New hints: 6 · Any without a reason: make_cache_key.args, make_cache_key.kwargs, make_cache_key.return |
| boltons | [#13](https://github.com/Wertyk/boltons/pull/13) | Merged | boltons/cacheutils.py | 3 | 3 | 6 | — | [1a6421eb](../certificates/1a6421eb6e8708e32ef23a185e26ba271b2d2fd1.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=13) | Hints: CachedFunction.__init__, CachedFunction.__call__, CachedFunction.__repr__ · New hints: 10 · Any without a reason: CachedFunction.__init__.func, CachedFunction.__init__.cache, CachedFunction.__init__.key, CachedFunction.__call__.args, CachedFunction.__call__.kwargs, CachedFunction.__call__.return |
| boltons | [#14](https://github.com/Wertyk/boltons/pull/14) | Merged | boltons/cacheutils.py | 3 | 3 | 10 | — | [3b818023](../certificates/3b818023bd6871df5db2111fdbde742b465c9e81.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=14) | Hints: CachedMethod.__init__, CachedMethod.__get__, CachedMethod.__call__ · New hints: 14 · Any without a reason: CachedMethod.__init__.func, CachedMethod.__init__.cache, CachedMethod.__init__.key, CachedMethod.__init__.&lt;locals&gt;._get_cache.obj, CachedMethod.__init__.&lt;locals&gt;._get_cache.return, CachedMethod.__get__.obj, CachedMethod.__get__.objtype, CachedMethod.__call__.args, CachedMethod.__call__.kwargs, CachedMethod.__call__.return |
| boltons | [#15](https://github.com/Wertyk/boltons/pull/15) | Merged | boltons/cacheutils.py | 3 | 3 | 4 | — | [dd7af798](../certificates/dd7af79883c99a2a56ccd11b858647b4e1bc0eea.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=15) | Hints: CachedMethod.__repr__, cached, cachedmethod · New hints: 11 · Any without a reason: cached.cache, cached.key, cachedmethod.cache, cachedmethod.key |
| boltons | [#16](https://github.com/Wertyk/boltons/pull/16) | Merged | boltons/cacheutils.py | 3 | 3 | 4 | — | [59cf5b08](../certificates/59cf5b08c455a37c46decef691bfad101106cf31.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=16) | Hints: cachedproperty.__init__, cachedproperty.__get__, cachedproperty.__repr__ · New hints: 6 · Any without a reason: cachedproperty.__init__.func, cachedproperty.__get__.obj, cachedproperty.__get__.objtype, cachedproperty.__get__.return |
| boltons | [#17](https://github.com/Wertyk/boltons/pull/17) | Merged | boltons/cacheutils.py | 3 | 3 | 0 | — | [62b6d06f](../certificates/62b6d06fa7d49c0f65c4704782d653d61b26ed53.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=17) | Hints: ThresholdCounter.__init__, ThresholdCounter.threshold, ThresholdCounter.add · New hints: 5 |
| boltons | [#18](https://github.com/Wertyk/boltons/pull/18) | Merged | boltons/cacheutils.py | 3 | 3 | 0 | — | [4e25b386](../certificates/4e25b3861b5ef38265eda26caf40a2a4fbda4f99.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=18) | Hints: ThresholdCounter.elements, ThresholdCounter.most_common, ThresholdCounter.get_common_count · New hints: 4 |
| boltons | [#24](https://github.com/Wertyk/boltons/pull/24) | Merged | boltons/cacheutils.py | 3 | 3 | 0 | — | [3ba8f5c6](../certificates/3ba8f5c6a7a5eb78934f71e44cf517879f382031.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=24) | Hints: ThresholdCounter.__len__, ThresholdCounter.__contains__, ThresholdCounter.iterkeys · New hints: 4 |
| boltons | [#25](https://github.com/Wertyk/boltons/pull/25) | Merged | boltons/cacheutils.py | 3 | 3 | 0 | — | [be530ac9](../certificates/be530ac987bbc1fbd2d29edaecb54d57c6c56abd.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=25) | Hints: ThresholdCounter.keys, ThresholdCounter.itervalues, ThresholdCounter.values · New hints: 3 |
| boltons | [#21](https://github.com/Wertyk/boltons/pull/21) | Merged | boltons/cacheutils.py | 3 | 3 | 0 | — | [529c1d9a](../certificates/529c1d9a2504a5109784eb6ea05c04f6e400b78c.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=21) | Hints: ThresholdCounter.iteritems, ThresholdCounter.items, ThresholdCounter.get · New hints: 5 |
| boltons | [#22](https://github.com/Wertyk/boltons/pull/22) | Merged | boltons/cacheutils.py | 1 | 1 | 1 | — | [15ece074](../certificates/15ece074f57fdeda3ce6a5d4be0377128afd7d0b.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=22) | Hints: ThresholdCounter.update · New hints: 3 · Any without a reason: ThresholdCounter.update.iterable |
| boltons | [#23](https://github.com/Wertyk/boltons/pull/23) | Merged | boltons/cacheutils.py | 3 | 3 | 0 | — | [b27e4d7d](../certificates/b27e4d7d983c707fd0d4452e11c3d910dea0e940.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=23) | Hints: MinIDMap.__init__, MinIDMap.get, MinIDMap.drop · New hints: 5 |
| boltons | [#26](https://github.com/Wertyk/boltons/pull/26) | Merged | boltons/cacheutils.py | 3 | 2 | 0 | MinIDMap.__contains__ | [d5bdf865](../certificates/d5bdf865c7ae38375b38a4a4a73d3d66ca760ea4.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=26) | Hints: MinIDMap._clean, MinIDMap.__contains__, MinIDMap.__iter__ · New hints: 5 |
| boltons | [#27](https://github.com/Wertyk/boltons/pull/27) | Merged | boltons/cacheutils.py | 2 | 2 | 0 | — | [58fa64b8](../certificates/58fa64b88e62e269da644c4eb9dd1319eef1bc96.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=27) | Hints: MinIDMap.__len__, MinIDMap.iteritems · New hints: 2 |
| boltons | [#28](https://github.com/Wertyk/boltons/pull/28) | Needs review | boltons/debugutils.py | 0 | 0 | — | — | [3492b8cd](../certificates/3492b8cd34bdc579f7bc4375d33182dca8b2abb9.json) · [SonarQube: failed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=28) | Quality gate failed on old debt only · Left out: wrap_trace: No hint in the certified change; no reason was supplied. · [SonarQube](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=28): python:S3776: Refactor this function to reduce its Cognitive Complexity from 66 to the 15 allowed. Left for review. |
| boltons | [#29](https://github.com/Wertyk/boltons/pull/29) | Merged | boltons/dictutils.py | 3 | 3 | 5 | — | [f6e4cedc](../certificates/f6e4cedca491cee5a696cf17cda8039916ec8c2f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=29) | Hints: OrderedMultiDict.__new__, OrderedMultiDict.__init__, OrderedMultiDict.__getstate__ · New hints: 7 · Any without a reason: OrderedMultiDict.__new__.a, OrderedMultiDict.__new__.kw, OrderedMultiDict.__init__.args, OrderedMultiDict.__init__.kwargs, OrderedMultiDict.__getstate__.return |
| boltons | [#30](https://github.com/Wertyk/boltons/pull/30) | Merged | boltons/dictutils.py | 2 | 2 | 2 | — | [58ac6045](../certificates/58ac60457f9be9d83b367699d06856f76639ef58.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=30) | Hints: OrderedMultiDict.__setstate__, OrderedMultiDict.__reduce__ · Left out: OrderedMultiDict._clear_ll: annotating it makes mypy require an annotation for the chained local/attribute assignment &#96;_map = self._map = {}&#96;, which cannot be annotated without changing code. · New hints: 3 · Any without a reason: OrderedMultiDict.__setstate__.state, OrderedMultiDict.__reduce__.return |
| boltons | [#31](https://github.com/Wertyk/boltons/pull/31) | Merged | boltons/dictutils.py | 3 | 3 | 6 | — | [9cb78473](../certificates/9cb784730c0ff9c58a180d8afddecaaec9769e52.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=31) | Hints: OrderedMultiDict._insert, OrderedMultiDict.add, OrderedMultiDict.addlist · New hints: 9 · Any without a reason: OrderedMultiDict._insert.k, OrderedMultiDict._insert.v, OrderedMultiDict.add.k, OrderedMultiDict.add.v, OrderedMultiDict.addlist.k, OrderedMultiDict.addlist.v |
| boltons | [#32](https://github.com/Wertyk/boltons/pull/32) | Merged | boltons/dictutils.py | 3 | 3 | 6 | — | [aee0ea2b](../certificates/aee0ea2b962872463385647671cdbbffc1d92699.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=32) | Hints: OrderedMultiDict.get, OrderedMultiDict.getlist, OrderedMultiDict.clear · New hints: 7 · Any without a reason: OrderedMultiDict.get.k, OrderedMultiDict.get.default, OrderedMultiDict.get.return, OrderedMultiDict.getlist.k, OrderedMultiDict.getlist.default, OrderedMultiDict.getlist.return |
| boltons | [#33](https://github.com/Wertyk/boltons/pull/33) | Merged | boltons/dictutils.py | 3 | 2 | 5 | OrderedMultiDict.fromkeys | [7df42bd6](../certificates/7df42bd63fd1fbbf7a262d747bb29fbb777d852f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=33) | Hints: OrderedMultiDict.setdefault, OrderedMultiDict.copy, OrderedMultiDict.fromkeys · New hints: 8 · Any without a reason: OrderedMultiDict.setdefault.k, OrderedMultiDict.setdefault.default, OrderedMultiDict.setdefault.return, OrderedMultiDict.fromkeys.keys, OrderedMultiDict.fromkeys.default |
| boltons | [#34](https://github.com/Wertyk/boltons/pull/34) | Merged | boltons/dictutils.py | 3 | 3 | 6 | — | [b6be3f65](../certificates/b6be3f65b0d950203a53131c1036f7efcc626268.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=34) | Hints: OrderedMultiDict.update, OrderedMultiDict.update_extend, OrderedMultiDict.__setitem__ · New hints: 9 · Any without a reason: OrderedMultiDict.update.E, OrderedMultiDict.update.F, OrderedMultiDict.update_extend.E, OrderedMultiDict.update_extend.F, OrderedMultiDict.__setitem__.k, OrderedMultiDict.__setitem__.v |
| boltons | [#35](https://github.com/Wertyk/boltons/pull/35) | Merged | boltons/dictutils.py | 3 | 3 | 4 | — | [6ccc2fa8](../certificates/6ccc2fa82840b7b8f9d25b76e22b310a85a758da.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=35) | Hints: OrderedMultiDict.__getitem__, OrderedMultiDict.__delitem__, OrderedMultiDict.__eq__ · New hints: 6 · Any without a reason: OrderedMultiDict.__getitem__.k, OrderedMultiDict.__getitem__.return, OrderedMultiDict.__delitem__.k, OrderedMultiDict.__eq__.other |
| boltons | [#38](https://github.com/Wertyk/boltons/pull/38) | Merged | boltons/dictutils.py | 2 | 2 | 3 | — | [769aaacd](../certificates/769aaacd6cf0a0203dd1d2582df86fe3d7b656d7.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=38) | Hints: OrderedMultiDict.__ne__, OrderedMultiDict.pop · Left out: OrderedMultiDict.__ior__: No hint in the certified change; no reason was supplied. · New hints: 7 · Any without a reason: OrderedMultiDict.pop.k, OrderedMultiDict.pop.default, OrderedMultiDict.pop.return |
| boltons | [#36](https://github.com/Wertyk/boltons/pull/36) | Merged | boltons/dictutils.py | 3 | 3 | 7 | — | [ec49b8fb](../certificates/ec49b8fb7f53bf4542f2090d96e69bcb6a2f40a5.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=36) | Hints: OrderedMultiDict.popall, OrderedMultiDict.poplast, OrderedMultiDict._remove · New hints: 8 · Any without a reason: OrderedMultiDict.popall.k, OrderedMultiDict.popall.default, OrderedMultiDict.popall.return, OrderedMultiDict.poplast.k, OrderedMultiDict.poplast.default, OrderedMultiDict.poplast.return, OrderedMultiDict._remove.k |
| boltons | [#37](https://github.com/Wertyk/boltons/pull/37) | Merged | boltons/dictutils.py | 3 | 3 | 3 | — | [5a79577e](../certificates/5a79577ee051250f5623316c48afb29974c37bd9.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=37) | Hints: OrderedMultiDict._remove_all, OrderedMultiDict.iteritems, OrderedMultiDict.iterkeys · New hints: 6 · Any without a reason: OrderedMultiDict._remove_all.k, OrderedMultiDict.iteritems.return, OrderedMultiDict.iterkeys.return |
| boltons | [#39](https://github.com/Wertyk/boltons/pull/39) | Merged | boltons/dictutils.py | 3 | 3 | 3 | — | [a54c1432](../certificates/a54c1432bbc85ba5f51ab818d19052fad43af4dd.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=39) | Hints: OrderedMultiDict.itervalues, OrderedMultiDict.todict, OrderedMultiDict.sorted · New hints: 7 · Any without a reason: OrderedMultiDict.itervalues.return, OrderedMultiDict.todict.return, OrderedMultiDict.sorted.key |
| boltons | [#40](https://github.com/Wertyk/boltons/pull/40) | Merged | boltons/dictutils.py | 3 | 2 | 1 | OrderedMultiDict.counts | [449192e9](../certificates/449192e9efcce2c770cc035658881336363d906f.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=40) | Hints: OrderedMultiDict.sortedvalues, OrderedMultiDict.inverted, OrderedMultiDict.counts · New hints: 5 · Any without a reason: OrderedMultiDict.sortedvalues.key |
| boltons | [#41](https://github.com/Wertyk/boltons/pull/41) | Merged | boltons/dictutils.py | 3 | 3 | 2 | — | [71b872ad](../certificates/71b872ad827ce9d6fbbd80395e0021d8cdd1aa8d.json) · [SonarQube: passed](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=41) | Hints: OrderedMultiDict.__iter__, OrderedMultiDict.__reversed__, OrderedMultiDict.__repr__ · New hints: 3 · Any without a reason: OrderedMultiDict.__iter__.return, OrderedMultiDict.__reversed__.return |

## Decisions

- 10 functions were already too complex for SonarQube. Accept the old issues and merge, or fix the old issues first. [#12](https://github.com/Wertyk/sqlparse/pull/12) `StatementSplitter._handle_closing_keyword` `StatementSplitter._change_splitlevel` `StatementSplitter.process`, [#20](https://github.com/Wertyk/sqlparse/pull/20) `StripCommentsFilter._process`, [#32](https://github.com/Wertyk/sqlparse/pull/32) `RightMarginFilter._process`, [#35](https://github.com/Wertyk/sqlparse/pull/35) `validate_options` `build_filter_stack`, [#1](https://github.com/Wertyk/cachetools/pull/1) `Cache.__setitem__`, [#14](https://github.com/Wertyk/jmespath.py/pull/14) `Lexer.tokenize`, [#28](https://github.com/Wertyk/boltons/pull/28) `wrap_trace`
- This code reads annotations at run time. Review the effect by hand or leave it unchanged. [toolz/_signatures.py](ledger.md) `num_pos_args` `get_exclude_keywords` `signature_or_spec` `expand_sig` `create_signature_registry` `check_valid` `_is_valid_args` `check_partial` `_is_partial_args` `check_arity` `_is_arity` `check_varargs` `_has_varargs` `check_keywords` `_has_keywords` `check_required_args` `_num_required_args`, [toolz/functoolz.py](ledger.md) `identity` `apply` `thread_first` `thread_last` `instanceproperty` `InstanceProperty.__init__` `InstanceProperty.__get__` `InstanceProperty.__reduce__` `curry.__init__` `curry.func` `curry.__signature__` `curry.args` `curry.keywords` `curry.func_name` `curry.__str__` `curry.__repr__` `curry.__hash__` `curry.__eq__` `curry.__ne__` `curry.__call__` `curry._should_curry` `curry.bind` `curry.call` `curry.__get__` `curry.__reduce__` `_restore_curry` `memoize` `_InstanceAnnotations.__init__` `_InstanceAnnotations.__get__` `Compose.__init__` `Compose.__call__` `Compose.__getstate__` `Compose.__setstate__` `Compose.__doc__` `Compose.__name__` `Compose.__repr__` `Compose.__eq__` `Compose.__ne__` `Compose.__hash__` `Compose.__get__` `Compose.__signature__` `Compose._combined_annotations` `Compose._get_annotate` `compose` `compose_left` `pipe` `complement` `juxt.__init__` `juxt.__call__` `juxt.__getstate__` `juxt.__setstate__` `do` `flip` `return_none` `excepts.__init__` `excepts.__call__` `excepts.__doc__` `excepts.__name__` `_check_sigspec` `num_required_args` `has_varargs` `has_keywords` `is_valid_args` `is_partial_args` `is_arity`, [src/cachetools/_descriptor.py](ledger.md) `_MethodDescriptor.__init__` `_MethodDescriptor.__set_name__` `_MethodDescriptor.__get__` `_MethodDescriptor.__reduce__` `_MethodDescriptor._lookup` `_MethodDescriptor.__call__` `_MethodDescriptor.__get_unbound` `_MethodDescriptor.__instance_dict_error` `_Unbound.__init__` `_Unbound.__reduce__` `_Unbound.__repr__` `_Unbound.__get__` `_Unbound.__call__` `_Unbound.__pop_receiver`, [jmespath/functions.py](ledger.md) `signature` `FunctionRegistry.__init__` `FunctionRegistry._populate_function_table` `Functions.call_function` `Functions._validate_arguments` `Functions._type_check` `Functions._type_check_single` `Functions._get_allowed_pytypes` `Functions._subtype_check` `Functions._func_abs` `Functions._func_avg` `Functions._func_not_null` `Functions._func_to_array` `Functions._func_to_string` `Functions._func_to_number` `Functions._func_contains` `Functions._func_length` `Functions._func_ends_with` `Functions._func_starts_with` `Functions._func_reverse` `Functions._func_ceil` `Functions._func_floor` `Functions._func_join` `Functions._func_map` `Functions._func_max` `Functions._func_merge` `Functions._func_min` `Functions._func_sort` `Functions._func_sum` `Functions._func_keys` `Functions._func_values` `Functions._func_type` `Functions._func_sort_by` `Functions._func_min_by` `Functions._func_max_by` `Functions._create_key_func` `Functions._convert_to_jmespath_type`, [boltons/funcutils.py](ledger.md) `inspect_formatargspec` `get_module_callables` `mro_items` `dir_dict` `copy_function` `partial_ordering` `InstancePartial._partialmethod` `InstancePartial.__partialmethod__` `InstancePartial.__get__` `CachedInstancePartial._partialmethod` `CachedInstancePartial.__partialmethod__` `CachedInstancePartial.__set_name__` `CachedInstancePartial.__get__` `format_invocation` `format_exp_repr` `format_nonexp_repr` `wraps` `update_wrapper` `_parse_wraps_expected` `FunctionBuilder._argspec_to_dict` `FunctionBuilder.__init__` `FunctionBuilder.get_sig_str` `FunctionBuilder.get_invocation_str` `FunctionBuilder.from_func` `FunctionBuilder.get_func` `FunctionBuilder.get_defaults_dict` `FunctionBuilder.get_arg_names` `FunctionBuilder.add_arg` `FunctionBuilder.remove_arg` `FunctionBuilder._compile` `_indent` `noop` `once`, [boltons/namedutils.py](ledger.md) `namedtuple` `namedlist`
- SonarQube did not clear the change. Check the analysis and retry, or close the pull request. [#6](https://github.com/Wertyk/toolz/pull/6) `merge_sorted` `_merge_sorted_binary` `_merge_sorted_binary_key`
- The checks could not approve the hints. Correct them and rerun the checks, or leave them out. [src/cachetools/__init__.py](ledger.md) `_TimedCache._Timer.__exit__` `_TimedCache._Timer.__copy__` `_TimedCache._Timer.__deepcopy__`

## Without a pull request

- sqlparse · sqlparse/sql.py — Crew error. ENOTEMPTY, Directory not empty: &#39;&#91;home&#93;/Projects/night-typist/.local/night-1/sqlparse/home-KgqANM&#39; · Hints: Comment.is_multiline, Case.get_cases · 2 tries · [Witness](../certificates/c7b193673e398ce88749bafefde8259e688e072d.json): TokenList.flatten: mypy at line 241: Value of type &quot;list&#91;Token&#93; &#124; None&quot; is not indexable &#91;index&#93; — if hints alone cannot fix this, leave out the hint that causes it. Not merged.
- toolz · toolz/itertoolz.py — Crew error. ENOTEMPTY, Directory not empty: &#39;&#91;home&#93;/Projects/night-typist/.local/night-1/toolz/home-hTJkVY&#39; · Hints: random_sample
- toolz · toolz/_signatures.py — Needs review. reads_annotations · Hints: num_pos_args, get_exclude_keywords, signature_or_spec, expand_sig, create_signature_registry, check_valid, &#95;is_valid_args, check_partial, &#95;is_partial_args, check_arity, &#95;is_arity, check_varargs, &#95;has_varargs, check_keywords, &#95;has_keywords, check_required_args, &#95;num_required_args
- toolz · toolz/functoolz.py — Needs review. reads_annotations · Hints: identity, apply, thread_first, thread_last, instanceproperty, InstanceProperty.__init__, InstanceProperty.__get__, InstanceProperty.__reduce__, curry.__init__, curry.func, curry.__signature__, curry.args, curry.keywords, curry.func_name, curry.__str__, curry.__repr__, curry.__hash__, curry.__eq__, curry.__ne__, curry.__call__, curry._should_curry, curry.bind, curry.call, curry.__get__, curry.__reduce__, &#95;restore_curry, memoize, &#95;InstanceAnnotations.__init__, &#95;InstanceAnnotations.__get__, Compose.__init__, Compose.__call__, Compose.__getstate__, Compose.__setstate__, Compose.__doc__, Compose.__name__, Compose.__repr__, Compose.__eq__, Compose.__ne__, Compose.__hash__, Compose.__get__, Compose.__signature__, Compose._combined_annotations, Compose._get_annotate, compose, compose_left, pipe, complement, juxt.__init__, juxt.__call__, juxt.__getstate__, juxt.__setstate__, do, flip, return_none, excepts.__init__, excepts.__call__, excepts.__doc__, excepts.__name__, &#95;check_sigspec, &#95;check_sigspec, num_required_args, has_varargs, has_keywords, is_valid_args, is_partial_args, is_arity
- cachetools · src/cachetools/__init__.py — Needs review. witness_error · Hints: &#95;TimedCache._Timer.__exit__, &#95;TimedCache._Timer.__copy__, &#95;TimedCache._Timer.__deepcopy__
- cachetools · src/cachetools/__init__.py — Crew error. ENOTEMPTY, Directory not empty: &#39;&#91;home&#93;/Projects/night-typist/.local/night-1/cachetools/home-MTzc9t&#39; · Hints: &#95;TimedCache.__init__, &#95;TimedCache.__copy__, &#95;TimedCache.__repr__
- cachetools · src/cachetools/_cached.py — Crew error. ENOTEMPTY, Directory not empty: &#39;&#91;home&#93;/Projects/night-typist/.local/night-1/cachetools/home-OwMUdT&#39; · Hints: &#95;wrapper
- cachetools · src/cachetools/_descriptor.py — Needs review. reads_annotations · Hints: &#95;MethodDescriptor.__init__, &#95;MethodDescriptor.__set_name__, &#95;MethodDescriptor.__get__, &#95;MethodDescriptor.__reduce__, &#95;MethodDescriptor._lookup, &#95;MethodDescriptor.__call__, &#95;MethodDescriptor.__get_unbound, &#95;MethodDescriptor.__instance_dict_error, &#95;Unbound.__init__, &#95;Unbound.__reduce__, &#95;Unbound.__repr__, &#95;Unbound.__get__, &#95;Unbound.__call__, &#95;Unbound.__pop_receiver
- jmespath.py · jmespath/visitor.py — Crew error. ENOTEMPTY, Directory not empty: &#39;&#91;home&#93;/Projects/night-typist/.local/night-1/jmespath.py/home-3K84SY&#39; · Hints: &#95;equals, &#95;is_special_number_case, &#95;is_comparable
- jmespath.py · jmespath/functions.py — Needs review. reads_annotations · Hints: signature, FunctionRegistry.__init__, FunctionRegistry._populate_function_table, Functions.call_function, Functions._validate_arguments, Functions._type_check, Functions._type_check_single, Functions._get_allowed_pytypes, Functions._subtype_check, Functions._func_abs, Functions._func_avg, Functions._func_not_null, Functions._func_to_array, Functions._func_to_string, Functions._func_to_number, Functions._func_contains, Functions._func_length, Functions._func_ends_with, Functions._func_starts_with, Functions._func_reverse, Functions._func_ceil, Functions._func_floor, Functions._func_join, Functions._func_map, Functions._func_max, Functions._func_merge, Functions._func_min, Functions._func_sort, Functions._func_sum, Functions._func_keys, Functions._func_values, Functions._func_type, Functions._func_sort_by, Functions._func_min_by, Functions._func_max_by, Functions._create_key_func, Functions._convert_to_jmespath_type
- boltons · boltons/cacheutils.py — Crew error. ENOTEMPTY, Directory not empty: &#39;&#91;home&#93;/Projects/night-typist/.local/night-1/boltons/home-DfAQXC&#39; · Hints: LRI.pop, LRI.popitem, LRI.clear
- boltons · boltons/cacheutils.py — Crew error. ENOTEMPTY, Directory not empty: &#39;&#91;home&#93;/Projects/night-typist/.local/night-1/boltons/home-JAxSsv&#39; · Hints: ThresholdCounter.get_uncommon_count, ThresholdCounter.get_commonality, ThresholdCounter.__getitem__
- boltons · boltons/funcutils.py — Needs review. reads_annotations · Hints: inspect_formatargspec, get_module_callables, mro_items, dir_dict, copy_function, partial_ordering, InstancePartial._partialmethod, InstancePartial.__partialmethod__, InstancePartial.__get__, CachedInstancePartial._partialmethod, CachedInstancePartial.__partialmethod__, CachedInstancePartial.__set_name__, CachedInstancePartial.__get__, format_invocation, format_exp_repr, format_nonexp_repr, wraps, update_wrapper, &#95;parse_wraps_expected, FunctionBuilder._argspec_to_dict, FunctionBuilder.__init__, FunctionBuilder.get_sig_str, FunctionBuilder.get_invocation_str, FunctionBuilder.from_func, FunctionBuilder.get_func, FunctionBuilder.get_defaults_dict, FunctionBuilder.get_arg_names, FunctionBuilder.add_arg, FunctionBuilder.remove_arg, FunctionBuilder._compile, &#95;indent, noop, once
- boltons · boltons/namedutils.py — Needs review. reads_annotations · Hints: namedtuple, namedlist

## Shift record

- Merged: 256
- Parked (need a decision): 15
- Parked (crew error): 7
- Functions typed: 621
- Attempts: 274
- Tokens used: 6587034
- Shift ended: shift_end
- `sqlparse/engine/statement_splitter.py` in `sqlparse` has the most functions waiting for review (3 functions, #12): `StatementSplitter._handle_closing_keyword`, `StatementSplitter._change_splitlevel`, `StatementSplitter.process`. [Source](ledger.md#decisions)
- The change to `TokenList.flatten` took the most tries (2 tries without merging). [Source](ledger.md)
- In `toolz`, #4 took longest, 8 min from starting work to merge. [Source](../events.jsonl)
- The quietest full hour was 19:00 to 20:00 Europe/Moscow, with 16 pull requests merged or handed over for review. [Source](../events.jsonl)
- Of the functions holding up a merge, `wrap_trace` in #28 was already too complex and had the highest SonarQube complexity score (66). [Source](https://sonarcloud.io/dashboard?id=Wertyk_boltons&pullRequest=28)
- sqlparse: ENOTEMPTY, Directory not empty: &#39;&#91;repo&#93;/.local/night-1/sqlparse/home-KgqANM&#39;
- toolz: ENOTEMPTY, Directory not empty: &#39;&#91;repo&#93;/.local/night-1/toolz/home-hTJkVY&#39;
- cachetools: ENOTEMPTY, Directory not empty: &#39;&#91;repo&#93;/.local/night-1/cachetools/home-MTzc9t&#39;
- cachetools: ENOTEMPTY, Directory not empty: &#39;&#91;repo&#93;/.local/night-1/cachetools/home-OwMUdT&#39;
- jmespath.py: ENOTEMPTY, Directory not empty: &#39;&#91;repo&#93;/.local/night-1/jmespath.py/home-3K84SY&#39;
- boltons: ENOTEMPTY, Directory not empty: &#39;&#91;repo&#93;/.local/night-1/boltons/home-DfAQXC&#39;
- boltons: ENOTEMPTY, Directory not empty: &#39;&#91;repo&#93;/.local/night-1/boltons/home-JAxSsv&#39;
- No events 19:04 to 19:14 Europe/Moscow (10 min)
- No events 20:47 to 20:57 Europe/Moscow (10 min)

## sqlparse

- Hinted: 38 before, 100 added, 0 already done on the base, 138 after; 36 left.
- Merged: 48 · Waiting: 4
- Tokens used: 1482959
- Opening survey [computed later](survey-sqlparse.json) by the Witness at 727a6df5 (first claim).
- Input tokens: 14795389
- Cached input tokens: 13644928
- Output tokens: 332498

## toolz

- Hinted: 0 before, 46 added, 0 already done on the base, 46 after; 95 left.
- Merged: 20 · Waiting: 3
- Tokens used: 729970
- Opening survey [computed later](survey-toolz.json) by the Witness at 187a92e5 (first claim).
- Input tokens: 6541933
- Cached input tokens: 6007680
- Output tokens: 195717

## cachetools

- Hinted: 0 before, 134 added, 0 already done on the base, 134 after; 41 left.
- Merged: 57 · Waiting: 3
- Tokens used: 1600815
- Opening survey [computed later](survey-cachetools.json) by the Witness at 19a3a05d (first claim).
- Input tokens: 13468946
- Cached input tokens: 12164608
- Output tokens: 296477

### A second opinion: [types-cachetools 7.0.0.20260713](second-opinion/cachetools.json)
| File | Function | Place | Ours | Theirs | Verdict |
| --- | --- | --- | --- | --- | --- |
| src/cachetools/__init__.py:48 | `Cache.__init__` | `maxsize` | `float` | `float` | same |
| src/cachetools/__init__.py:48 | `Cache.__init__` | `getsizeof` | collections.abc.Callable&#91;&#91;_V&#93;, float&#93; &#124; None | Callable&#91;&#91;_VT&#93;, float&#93; &#124; None | open |
| src/cachetools/__init__.py:48 | `Cache.__init__` | `return` | `None` | `None` | same |
| src/cachetools/__init__.py:63 | `Cache.__repr__` | `return` | `str` | `—` | missing |
| src/cachetools/__init__.py:71 | `Cache.__getitem__` | `key` | `Any` | `_KT` | open |
| src/cachetools/__init__.py:71 | `Cache.__getitem__` | `return` | `Any` | `_VT` | open |
| src/cachetools/__init__.py:124 | `Cache.__missing__` | `key` | `Any` | `_KT` | open |
| src/cachetools/__init__.py:124 | `Cache.__missing__` | `return` | `Any` | `_VT` | open |
| src/cachetools/__init__.py:127 | `Cache.__iter__` | `return` | `collections.abc.Iterator[Any]` | `Iterator[_KT]` | open |
| src/cachetools/__init__.py:130 | `Cache.__len__` | `return` | `int` | `int` | same |
| src/cachetools/__init__.py:137 | `Cache.__copy__` | `self` | `_C` | `—` | missing |
| src/cachetools/__init__.py:137 | `Cache.__copy__` | `return` | `_C` | `—` | missing |
| src/cachetools/__init__.py:152 | `Cache.get` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:152 | `Cache.get` | `default` | &#95;T &#124; None | `—` | missing |
| src/cachetools/__init__.py:152 | `Cache.get` | `return` | &#95;V &#124; &#95;T &#124; None | `—` | missing |
| src/cachetools/__init__.py:158 | `Cache.pop` | `key` | `_KT` | `—` | open |
| src/cachetools/__init__.py:158 | `Cache.pop` | `default` | &#95;T &#124; object | `—` | open |
| src/cachetools/__init__.py:158 | `Cache.pop` | `return` | &#95;V &#124; &#95;T &#124; object | `—` | open |
| src/cachetools/__init__.py:168 | `Cache.setdefault` | `key` | `_KT` | `_KT` | open |
| src/cachetools/__init__.py:168 | `Cache.setdefault` | `default` | &#95;T &#124; None | &#95;VT &#124; None | open |
| src/cachetools/__init__.py:168 | `Cache.setdefault` | `return` | &#95;V &#124; &#95;T &#124; None | `_VT` | open |
| src/cachetools/__init__.py:181 | `Cache.clear` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:189 | `Cache.maxsize` | `return` | `float` | `float` | same |
| src/cachetools/__init__.py:194 | `Cache.currsize` | `return` | `float` | `float` | same |
| src/cachetools/__init__.py:207 | `FIFOCache.__init__` | `maxsize` | `float` | `—` | missing |
| src/cachetools/__init__.py:207 | `FIFOCache.__init__` | `getsizeof` | collections.abc.Callable&#91;&#91;_V&#93;, float&#93; &#124; None | `—` | missing |
| src/cachetools/__init__.py:207 | `FIFOCache.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:215 | `FIFOCache.__setitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:215 | `FIFOCache.__setitem__` | `value` | `_V` | `—` | missing |
| src/cachetools/__init__.py:215 | `FIFOCache.__setitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:224 | `FIFOCache.__delitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:224 | `FIFOCache.__delitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:230 | `FIFOCache.__copy__` | `return` | `FIFOCache` | `—` | missing |
| src/cachetools/__init__.py:235 | `FIFOCache.popitem` | `return` | `tuple[_KT, _V]` | `—` | missing |
| src/cachetools/__init__.py:246 | `FIFOCache.clear` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:257 | `LFUCache._Link.__init__` | `count` | `int` | `—` | missing |
| src/cachetools/__init__.py:257 | `LFUCache._Link.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:261 | `LFUCache._Link.__reduce__` | `return` | `tuple[type[LFUCache._Link], tuple[int], tuple[None, dict[str, collections.OrderedDict[Any, None]]]]` | `—` | missing |
| src/cachetools/__init__.py:264 | `LFUCache._Link.insert` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:269 | `LFUCache._Link.unlink` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:275 | `LFUCache.__init__` | `maxsize` | `float` | `—` | missing |
| src/cachetools/__init__.py:275 | `LFUCache.__init__` | `getsizeof` | collections.abc.Callable&#91;&#91;Any&#93;, float&#93; &#124; None | `—` | missing |
| src/cachetools/__init__.py:275 | `LFUCache.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:285 | `LFUCache.__getitem__` | `key` | `Any` | `—` | missing |
| src/cachetools/__init__.py:285 | `LFUCache.__getitem__` | `return` | `Any` | `—` | missing |
| src/cachetools/__init__.py:291 | `LFUCache.__setitem__` | `key` | `Any` | `—` | missing |
| src/cachetools/__init__.py:291 | `LFUCache.__setitem__` | `value` | `Any` | `—` | missing |
| src/cachetools/__init__.py:291 | `LFUCache.__setitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:306 | `LFUCache.__delitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:306 | `LFUCache.__delitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:315 | `LFUCache.__copy__` | `self` | `_LFU` | `—` | missing |
| src/cachetools/__init__.py:315 | `LFUCache.__copy__` | `return` | `_LFU` | `—` | missing |
| src/cachetools/__init__.py:329 | `LFUCache.__setstate__` | `state` | `dict[str, Any]` | `—` | missing |
| src/cachetools/__init__.py:329 | `LFUCache.__setstate__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:337 | `LFUCache.popitem` | `return` | `tuple[Any, Any]` | `—` | missing |
| src/cachetools/__init__.py:348 | `LFUCache.clear` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:354 | `LFUCache.__touch` | `key` | `Any` | `—` | missing |
| src/cachetools/__init__.py:354 | `LFUCache.__touch` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:376 | `LRUCache.__init__` | `maxsize` | `float` | `—` | missing |
| src/cachetools/__init__.py:376 | `LRUCache.__init__` | `getsizeof` | collections.abc.Callable&#91;&#91;_V&#93;, float&#93; &#124; None | `—` | missing |
| src/cachetools/__init__.py:376 | `LRUCache.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:384 | `LRUCache.__getitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:384 | `LRUCache.__getitem__` | `cache_getitem` | `collections.abc.Callable[..., _V]` | `—` | missing |
| src/cachetools/__init__.py:384 | `LRUCache.__getitem__` | `return` | `_V` | `—` | missing |
| src/cachetools/__init__.py:396 | `LRUCache.__setitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:396 | `LRUCache.__setitem__` | `value` | `_V` | `—` | missing |
| src/cachetools/__init__.py:396 | `LRUCache.__setitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:406 | `LRUCache.__delitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:406 | `LRUCache.__delitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:410 | `LRUCache.__copy__` | `return` | `LRUCache` | `—` | missing |
| src/cachetools/__init__.py:415 | `LRUCache.popitem` | `return` | `tuple[_KT, _V]` | `—` | missing |
| src/cachetools/__init__.py:426 | `LRUCache.clear` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:434 | `RRCache.__init__` | `maxsize` | `float` | `float` | same |
| src/cachetools/__init__.py:434 | `RRCache.__init__` | `choice` | `collections.abc.Callable[[collections.abc.Sequence[Any]], Any]` | `Callable[[Sequence[_KT]], _KT]` | open |
| src/cachetools/__init__.py:434 | `RRCache.__init__` | `getsizeof` | collections.abc.Callable&#91;&#91;_V&#93;, float&#93; &#124; None | Callable&#91;&#91;_VT&#93;, float&#93; &#124; None | open |
| src/cachetools/__init__.py:434 | `RRCache.__init__` | `return` | `None` | `None` | same |
| src/cachetools/__init__.py:447 | `RRCache.__copy__` | `self` | `_RR` | `—` | missing |
| src/cachetools/__init__.py:447 | `RRCache.__copy__` | `return` | `_RR` | `—` | missing |
| src/cachetools/__init__.py:454 | `RRCache.choice` | `return` | `collections.abc.Callable[[collections.abc.Sequence[Any]], Any]` | `Callable[[Sequence[_KT]], _KT]` | open |
| src/cachetools/__init__.py:460 | `RRCache.__setitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:460 | `RRCache.__setitem__` | `value` | `_V` | `—` | missing |
| src/cachetools/__init__.py:460 | `RRCache.__setitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:468 | `RRCache.__delitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:468 | `RRCache.__delitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:477 | `RRCache.popitem` | `return` | `tuple[_KT, _V]` | `—` | missing |
| src/cachetools/__init__.py:487 | `RRCache.clear` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:497 | `_TimedCache._Timer.__init__` | `timer` | `collections.abc.Callable[[], Any]` | `Callable[[], _T]` | open |
| src/cachetools/__init__.py:497 | `_TimedCache._Timer.__init__` | `return` | `None` | `None` | same |
| src/cachetools/__init__.py:501 | `_TimedCache._Timer.__call__` | `return` | `Any` | `_T` | open |
| src/cachetools/__init__.py:507 | `_TimedCache._Timer.__enter__` | `return` | `Any` | `_T` | open |
| src/cachetools/__init__.py:527 | `_TimedCache._Timer.__reduce__` | `return` | `tuple[Any, tuple[Any, ...]]` | `—` | missing |
| src/cachetools/__init__.py:530 | `_TimedCache._Timer.__getattr__` | `name` | `str` | `str` | same |
| src/cachetools/__init__.py:530 | `_TimedCache._Timer.__getattr__` | `return` | `Any` | `Any` | open |
| src/cachetools/__init__.py:547 | `_TimedCache.__len__` | `return` | `int` | `—` | missing |
| src/cachetools/__init__.py:553 | `_TimedCache.currsize` | `return` | `float` | `—` | missing |
| src/cachetools/__init__.py:559 | `_TimedCache.timer` | `return` | `_TimedCache._Timer` | `_Timer[_TT]` | open |
| src/cachetools/__init__.py:563 | `_TimedCache.get` | `args` | `Any` | `—` | missing |
| src/cachetools/__init__.py:563 | `_TimedCache.get` | `kwargs` | `Any` | `—` | missing |
| src/cachetools/__init__.py:563 | `_TimedCache.get` | `return` | &#95;V &#124; &#95;T &#124; None | `—` | missing |
| src/cachetools/__init__.py:567 | `_TimedCache.pop` | `args` | `Any` | `—` | missing |
| src/cachetools/__init__.py:567 | `_TimedCache.pop` | `kwargs` | `Any` | `—` | missing |
| src/cachetools/__init__.py:567 | `_TimedCache.pop` | `return` | &#95;V &#124; &#95;T &#124; object | `—` | missing |
| src/cachetools/__init__.py:571 | `_TimedCache.setdefault` | `args` | `Any` | `—` | missing |
| src/cachetools/__init__.py:571 | `_TimedCache.setdefault` | `kwargs` | `Any` | `—` | missing |
| src/cachetools/__init__.py:571 | `_TimedCache.setdefault` | `return` | &#95;V &#124; &#95;T &#124; None | `—` | missing |
| src/cachetools/__init__.py:575 | `_TimedCache.clear` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:581 | `_TimedCache.expire` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:591 | `TTLCache._Link.__init__` | `key` | `Any` | `—` | missing |
| src/cachetools/__init__.py:591 | `TTLCache._Link.__init__` | `expires` | `Any` | `—` | missing |
| src/cachetools/__init__.py:591 | `TTLCache._Link.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:595 | `TTLCache._Link.__reduce__` | `return` | `tuple[type[TTLCache._Link], tuple[Any, Any]]` | `—` | missing |
| src/cachetools/__init__.py:598 | `TTLCache._Link.unlink` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:604 | `TTLCache.__init__` | `maxsize` | `float` | `—` | open |
| src/cachetools/__init__.py:604 | `TTLCache.__init__` | `ttl` | `Any` | `—` | open |
| src/cachetools/__init__.py:604 | `TTLCache.__init__` | `timer` | `collections.abc.Callable[[], Any]` | `—` | open |
| src/cachetools/__init__.py:604 | `TTLCache.__init__` | `getsizeof` | collections.abc.Callable&#91;&#91;_V&#93;, float&#93; &#124; None | `—` | open |
| src/cachetools/__init__.py:604 | `TTLCache.__init__` | `return` | `None` | `—` | open |
| src/cachetools/__init__.py:619 | `TTLCache.__contains__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:619 | `TTLCache.__contains__` | `return` | `bool` | `—` | missing |
| src/cachetools/__init__.py:627 | `TTLCache.__getitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:627 | `TTLCache.__getitem__` | `cache_getitem` | `collections.abc.Callable[..., _V]` | `—` | missing |
| src/cachetools/__init__.py:627 | `TTLCache.__getitem__` | `return` | `_V` | `—` | missing |
| src/cachetools/__init__.py:643 | `TTLCache.__setitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:643 | `TTLCache.__setitem__` | `value` | `_V` | `—` | missing |
| src/cachetools/__init__.py:643 | `TTLCache.__setitem__` | `cache_setitem` | `collections.abc.Callable[..., None]` | `—` | missing |
| src/cachetools/__init__.py:643 | `TTLCache.__setitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:673 | `TTLCache.__delitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:673 | `TTLCache.__delitem__` | `cache_delitem` | `collections.abc.Callable[..., None]` | `—` | missing |
| src/cachetools/__init__.py:673 | `TTLCache.__delitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:684 | `TTLCache.__iter__` | `return` | `collections.abc.Iterator[_KT]` | `—` | missing |
| src/cachetools/__init__.py:695 | `TTLCache.__copy__` | `self` | `_TTC` | `—` | missing |
| src/cachetools/__init__.py:695 | `TTLCache.__copy__` | `return` | `_TTC` | `—` | missing |
| src/cachetools/__init__.py:714 | `TTLCache.__setstate__` | `state` | `dict[str, Any]` | `—` | missing |
| src/cachetools/__init__.py:714 | `TTLCache.__setstate__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:727 | `TTLCache.ttl` | `return` | `Any` | `Any` | open |
| src/cachetools/__init__.py:731 | `TTLCache.expire` | `time` | `Any` | &#95;TT &#124; None | open |
| src/cachetools/__init__.py:755 | `TTLCache.popitem` | `return` | `tuple[_KT, _V]` | `—` | missing |
| src/cachetools/__init__.py:771 | `TTLCache.clear` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:787 | `TLRUCache._Item.__init__` | `key` | `Any` | `—` | missing |
| src/cachetools/__init__.py:787 | `TLRUCache._Item.__init__` | `expires` | `Any` | `—` | missing |
| src/cachetools/__init__.py:787 | `TLRUCache._Item.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:792 | `TLRUCache._Item.__lt__` | `other` | `'TLRUCache._Item'` | `—` | missing |
| src/cachetools/__init__.py:792 | `TLRUCache._Item.__lt__` | `return` | `bool` | `—` | missing |
| src/cachetools/__init__.py:795 | `TLRUCache.__init__` | `maxsize` | `float` | `—` | open |
| src/cachetools/__init__.py:795 | `TLRUCache.__init__` | `ttu` | `collections.abc.Callable[[Any, Any, Any], Any]` | `—` | open |
| src/cachetools/__init__.py:795 | `TLRUCache.__init__` | `timer` | `collections.abc.Callable[[], Any]` | `—` | open |
| src/cachetools/__init__.py:795 | `TLRUCache.__init__` | `getsizeof` | collections.abc.Callable&#91;&#91;Any&#93;, float&#93; &#124; None | `—` | open |
| src/cachetools/__init__.py:795 | `TLRUCache.__init__` | `return` | `None` | `—` | open |
| src/cachetools/__init__.py:809 | `TLRUCache.__contains__` | `key` | `collections.abc.Hashable` | `—` | missing |
| src/cachetools/__init__.py:809 | `TLRUCache.__contains__` | `return` | `bool` | `—` | missing |
| src/cachetools/__init__.py:817 | `TLRUCache.__getitem__` | `key` | `collections.abc.Hashable` | `—` | missing |
| src/cachetools/__init__.py:817 | `TLRUCache.__getitem__` | `cache_getitem` | `collections.abc.Callable[..., Any]` | `—` | missing |
| src/cachetools/__init__.py:817 | `TLRUCache.__getitem__` | `return` | `Any` | `—` | missing |
| src/cachetools/__init__.py:833 | `TLRUCache.__setitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:833 | `TLRUCache.__setitem__` | `value` | `_V` | `—` | missing |
| src/cachetools/__init__.py:833 | `TLRUCache.__setitem__` | `cache_setitem` | `collections.abc.Callable[..., None]` | `—` | missing |
| src/cachetools/__init__.py:833 | `TLRUCache.__setitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:857 | `TLRUCache.__delitem__` | `key` | `_KT` | `—` | missing |
| src/cachetools/__init__.py:857 | `TLRUCache.__delitem__` | `cache_delitem` | `collections.abc.Callable[..., None]` | `—` | missing |
| src/cachetools/__init__.py:857 | `TLRUCache.__delitem__` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:870 | `TLRUCache.__iter__` | `return` | `collections.abc.Iterator[_KT]` | `—` | missing |
| src/cachetools/__init__.py:881 | `TLRUCache.__copy__` | `return` | `TLRUCache` | `—` | missing |
| src/cachetools/__init__.py:894 | `TLRUCache.ttu` | `return` | `collections.abc.Callable[[Any, Any, Any], Any]` | `Callable[[_KT, _VT, _TT], _TT]` | open |
| src/cachetools/__init__.py:898 | `TLRUCache.expire` | `time` | `Any` | &#95;TT &#124; None | open |
| src/cachetools/__init__.py:924 | `TLRUCache.popitem` | `return` | `tuple[Any, Any]` | `—` | missing |
| src/cachetools/__init__.py:940 | `TLRUCache.clear` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:945 | `TLRUCache.__delitem` | `key` | `Any` | `—` | missing |
| src/cachetools/__init__.py:945 | `TLRUCache.__delitem` | `return` | `None` | `—` | missing |
| src/cachetools/__init__.py:960 | `CacheInfo._make_info` | `cls` | `type[CacheInfo]` | `—` | missing |
| src/cachetools/__init__.py:960 | `CacheInfo._make_info` | `cache` | `collections.abc.Sized` | `—` | missing |
| src/cachetools/__init__.py:960 | `CacheInfo._make_info` | `hits` | `int` | `—` | missing |
| src/cachetools/__init__.py:960 | `CacheInfo._make_info` | `misses` | `int` | `—` | missing |
| src/cachetools/__init__.py:960 | `CacheInfo._make_info` | `return` | `CacheInfo` | `—` | missing |
| src/cachetools/__init__.py:972 | `cached` | `cache` | `Any` | `—` | open |
| src/cachetools/__init__.py:972 | `cached` | `key` | `collections.abc.Callable[..., collections.abc.Hashable]` | `—` | open |
| src/cachetools/__init__.py:972 | `cached` | `lock` | &#95;ContextManager&#91;Any&#93; &#124; None | `—` | open |
| src/cachetools/__init__.py:972 | `cached` | `condition` | &#95;ContextManager&#91;Any&#93; &#124; None | `—` | open |
| src/cachetools/__init__.py:972 | `cached` | `info` | `bool` | `—` | open |
| src/cachetools/__init__.py:972 | `cached` | `return` | `collections.abc.Callable[[_F], _F]` | `—` | open |
| src/cachetools/__init__.py:995 | `cachedmethod` | `cache` | collections.abc.Callable&#91;&#91;Any&#93;, collections.abc.MutableMapping&#91;Any, Any&#93;&#93; &#124; None | `—` | open |
| src/cachetools/__init__.py:995 | `cachedmethod` | `key` | collections.abc.Callable&#91;..., collections.abc.Hashable&#93; &#124; None | `—` | open |
| src/cachetools/__init__.py:995 | `cachedmethod` | `lock` | collections.abc.Callable&#91;&#91;Any&#93;, &#95;ContextManager&#91;Any&#93;&#93; &#124; None | `—` | open |
| src/cachetools/__init__.py:995 | `cachedmethod` | `condition` | collections.abc.Callable&#91;&#91;Any&#93;, &#95;ContextManager&#91;Any&#93;&#93; &#124; None | `—` | open |
| src/cachetools/__init__.py:995 | `cachedmethod` | `info` | `bool` | `—` | open |
| src/cachetools/__init__.py:995 | `cachedmethod` | `return` | `collections.abc.Callable[[_F], _F]` | `—` | open |
| src/cachetools/_cached.py:33 | `_WrapperBase.__init__` | `func` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:33 | `_WrapperBase.__init__` | `cache` | `Any` | `—` | missing |
| src/cachetools/_cached.py:33 | `_WrapperBase.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:33 | `_WrapperBase.__init__` | `lock` | ContextManager&#91;Any&#93; &#124; None | `—` | missing |
| src/cachetools/_cached.py:33 | `_WrapperBase.__init__` | `cond` | ContextManager&#91;Any&#93; &#124; None | `—` | missing |
| src/cachetools/_cached.py:33 | `_WrapperBase.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cached.py:53 | `_WrapperBase.__copy__` | `return` | `_WrapperBase` | `—` | missing |
| src/cachetools/_cached.py:56 | `_WrapperBase.__deepcopy__` | `memo` | `Any` | `—` | missing |
| src/cachetools/_cached.py:56 | `_WrapperBase.__deepcopy__` | `return` | `_WrapperBase` | `—` | missing |
| src/cachetools/_cached.py:59 | `_WrapperBase.__reduce__` | `return` | `str` | `—` | missing |
| src/cachetools/_cached.py:62 | `_WrapperBase.__repr__` | `return` | `str` | `—` | missing |
| src/cachetools/_cached.py:67 | `_BasicWrapper.__init__` | `func` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:67 | `_BasicWrapper.__init__` | `cache` | `Any` | `—` | missing |
| src/cachetools/_cached.py:67 | `_BasicWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:67 | `_BasicWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cached.py:75 | `_LockedWrapper.__init__` | `func` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:75 | `_LockedWrapper.__init__` | `cache` | `Any` | `—` | missing |
| src/cachetools/_cached.py:75 | `_LockedWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:75 | `_LockedWrapper.__init__` | `lock` | `ContextManager[Any]` | `—` | missing |
| src/cachetools/_cached.py:75 | `_LockedWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cached.py:87 | `_ConditionWrapper.__init__` | `func` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:87 | `_ConditionWrapper.__init__` | `cache` | `Any` | `—` | missing |
| src/cachetools/_cached.py:87 | `_ConditionWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:87 | `_ConditionWrapper.__init__` | `lock` | `ContextManager[Any]` | `—` | missing |
| src/cachetools/_cached.py:87 | `_ConditionWrapper.__init__` | `cond` | `ContextManager[Any]` | `—` | missing |
| src/cachetools/_cached.py:87 | `_ConditionWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cached.py:100 | `_InfoWrapper.__init__` | `func` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:100 | `_InfoWrapper.__init__` | `cache` | `Any` | `—` | missing |
| src/cachetools/_cached.py:100 | `_InfoWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:100 | `_InfoWrapper.__init__` | `info` | `Callable[[Any, int, int], Any]` | `—` | missing |
| src/cachetools/_cached.py:100 | `_InfoWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cached.py:112 | `_LockedInfoWrapper.__init__` | `func` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:112 | `_LockedInfoWrapper.__init__` | `cache` | `Any` | `—` | missing |
| src/cachetools/_cached.py:112 | `_LockedInfoWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:112 | `_LockedInfoWrapper.__init__` | `lock` | `ContextManager[Any]` | `—` | missing |
| src/cachetools/_cached.py:112 | `_LockedInfoWrapper.__init__` | `info` | `Callable[[Any, int, int], Any]` | `—` | missing |
| src/cachetools/_cached.py:112 | `_LockedInfoWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cached.py:125 | `_ConditionInfoWrapper.__init__` | `func` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:125 | `_ConditionInfoWrapper.__init__` | `cache` | `Any` | `—` | missing |
| src/cachetools/_cached.py:125 | `_ConditionInfoWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cached.py:125 | `_ConditionInfoWrapper.__init__` | `lock` | `ContextManager[Any]` | `—` | missing |
| src/cachetools/_cached.py:125 | `_ConditionInfoWrapper.__init__` | `cond` | `ContextManager[Any]` | `—` | missing |
| src/cachetools/_cached.py:125 | `_ConditionInfoWrapper.__init__` | `info` | `Callable[[Any, int, int], Any]` | `—` | missing |
| src/cachetools/_cached.py:125 | `_ConditionInfoWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cachedmethod.py:34 | `_WrapperBase.__init__` | `obj` | `Any` | `—` | missing |
| src/cachetools/_cachedmethod.py:34 | `_WrapperBase.__init__` | `descriptor` | `_MethodDescriptor` | `—` | missing |
| src/cachetools/_cachedmethod.py:34 | `_WrapperBase.__init__` | `method` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:34 | `_WrapperBase.__init__` | `cache` | `Callable[[Any], MutableMapping[Any, Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:34 | `_WrapperBase.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:34 | `_WrapperBase.__init__` | `lock` | Callable&#91;&#91;Any&#93;, ContextManager&#91;Any&#93;&#93; &#124; None | `—` | missing |
| src/cachetools/_cachedmethod.py:34 | `_WrapperBase.__init__` | `cond` | Callable&#91;&#91;Any&#93;, ContextManager&#91;Any&#93;&#93; &#124; None | `—` | missing |
| src/cachetools/_cachedmethod.py:34 | `_WrapperBase.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cachedmethod.py:52 | `_WrapperBase.__reduce__` | `return` | `tuple[Callable[..., Any], tuple[Any, ...]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:59 | `_WrapperBase.__repr__` | `return` | `str` | `—` | missing |
| src/cachetools/_cachedmethod.py:64 | `_WrapperBase.cache` | `return` | MutableMapping&#91;Any, Any&#93; &#124; None | `—` | missing |
| src/cachetools/_cachedmethod.py:68 | `_WrapperBase.cache_lock` | `return` | ContextManager&#91;Any&#93; &#124; None | `—` | missing |
| src/cachetools/_cachedmethod.py:72 | `_WrapperBase.cache_condition` | `return` | ContextManager&#91;Any&#93; &#124; None | `—` | missing |
| src/cachetools/_cachedmethod.py:76 | `_WrapperBase.__none` | `_` | `Any` | `—` | missing |
| src/cachetools/_cachedmethod.py:76 | `_WrapperBase.__none` | `return` | `None` | `—` | missing |
| src/cachetools/_cachedmethod.py:81 | `_BasicWrapper.__init__` | `obj` | `Any` | `—` | missing |
| src/cachetools/_cachedmethod.py:81 | `_BasicWrapper.__init__` | `descriptor` | `_MethodDescriptor` | `—` | missing |
| src/cachetools/_cachedmethod.py:81 | `_BasicWrapper.__init__` | `method` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:81 | `_BasicWrapper.__init__` | `cache` | `Callable[[Any], MutableMapping[Any, Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:81 | `_BasicWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:81 | `_BasicWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cachedmethod.py:94 | `_LockedWrapper.__init__` | `obj` | `Any` | `—` | missing |
| src/cachetools/_cachedmethod.py:94 | `_LockedWrapper.__init__` | `descriptor` | `_MethodDescriptor` | `—` | missing |
| src/cachetools/_cachedmethod.py:94 | `_LockedWrapper.__init__` | `method` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:94 | `_LockedWrapper.__init__` | `cache` | `Callable[[Any], MutableMapping[Any, Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:94 | `_LockedWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:94 | `_LockedWrapper.__init__` | `lock` | `Callable[[Any], ContextManager[Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:94 | `_LockedWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cachedmethod.py:108 | `_ConditionWrapper.__init__` | `obj` | `Any` | `—` | missing |
| src/cachetools/_cachedmethod.py:108 | `_ConditionWrapper.__init__` | `descriptor` | `_MethodDescriptor` | `—` | missing |
| src/cachetools/_cachedmethod.py:108 | `_ConditionWrapper.__init__` | `method` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:108 | `_ConditionWrapper.__init__` | `cache` | `Callable[[Any], MutableMapping[Any, Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:108 | `_ConditionWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:108 | `_ConditionWrapper.__init__` | `lock` | `Callable[[Any], ContextManager[Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:108 | `_ConditionWrapper.__init__` | `cond` | `Callable[[Any], ContextManager[Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:108 | `_ConditionWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cachedmethod.py:123 | `_InfoWrapper.__init__` | `obj` | `Any` | `—` | missing |
| src/cachetools/_cachedmethod.py:123 | `_InfoWrapper.__init__` | `descriptor` | `_MethodDescriptor` | `—` | missing |
| src/cachetools/_cachedmethod.py:123 | `_InfoWrapper.__init__` | `method` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:123 | `_InfoWrapper.__init__` | `cache` | `Callable[[Any], MutableMapping[Any, Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:123 | `_InfoWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:123 | `_InfoWrapper.__init__` | `info` | `Callable[[Any, int, int], Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:123 | `_InfoWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cachedmethod.py:137 | `_LockedInfoWrapper.__init__` | `obj` | `Any` | `—` | missing |
| src/cachetools/_cachedmethod.py:137 | `_LockedInfoWrapper.__init__` | `descriptor` | `_MethodDescriptor` | `—` | missing |
| src/cachetools/_cachedmethod.py:137 | `_LockedInfoWrapper.__init__` | `method` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:137 | `_LockedInfoWrapper.__init__` | `cache` | `Callable[[Any], MutableMapping[Any, Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:137 | `_LockedInfoWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:137 | `_LockedInfoWrapper.__init__` | `lock` | `Callable[[Any], ContextManager[Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:137 | `_LockedInfoWrapper.__init__` | `info` | `Callable[[Any, int, int], Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:137 | `_LockedInfoWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cachedmethod.py:152 | `_ConditionInfoWrapper.__init__` | `obj` | `Any` | `—` | missing |
| src/cachetools/_cachedmethod.py:152 | `_ConditionInfoWrapper.__init__` | `descriptor` | `_MethodDescriptor` | `—` | missing |
| src/cachetools/_cachedmethod.py:152 | `_ConditionInfoWrapper.__init__` | `method` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:152 | `_ConditionInfoWrapper.__init__` | `cache` | `Callable[[Any], MutableMapping[Any, Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:152 | `_ConditionInfoWrapper.__init__` | `key` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:152 | `_ConditionInfoWrapper.__init__` | `lock` | `Callable[[Any], ContextManager[Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:152 | `_ConditionInfoWrapper.__init__` | `cond` | `Callable[[Any], ContextManager[Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:152 | `_ConditionInfoWrapper.__init__` | `info` | `Callable[[Any, int, int], Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:152 | `_ConditionInfoWrapper.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_cachedmethod.py:167 | `_wrapper` | `method` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_cachedmethod.py:167 | `_wrapper` | `cache` | `Callable[[Any], MutableMapping[Any, Any]]` | `—` | missing |
| src/cachetools/_cachedmethod.py:167 | `_wrapper` | `key` | `Any` | `—` | missing |
| src/cachetools/_cachedmethod.py:167 | `_wrapper` | `lock` | Callable&#91;&#91;Any&#93;, ContextManager&#91;Any&#93;&#93; &#124; None | `—` | missing |
| src/cachetools/_cachedmethod.py:167 | `_wrapper` | `cond` | Callable&#91;&#91;Any&#93;, ContextManager&#91;Any&#93;&#93; &#124; None | `—` | missing |
| src/cachetools/_cachedmethod.py:167 | `_wrapper` | `info` | Callable&#91;&#91;Any, int, int&#93;, Any&#93; &#124; None | `—` | missing |
| src/cachetools/_cachedmethod.py:167 | `_wrapper` | `return` | `Callable[..., Any]` | `—` | missing |
| src/cachetools/_decorator.py:23 | `_BasicMixin.__init__` | `func` | `Callable[..., _R]` | `—` | missing |
| src/cachetools/_decorator.py:23 | `_BasicMixin.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:26 | `_BasicMixin.__call__` | `args` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:26 | `_BasicMixin.__call__` | `kwargs` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:26 | `_BasicMixin.__call__` | `return` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:41 | `_BasicMixin.cache_clear` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:46 | `_LockedMixin.__init__` | `func` | `Callable[..., _R]` | `—` | missing |
| src/cachetools/_decorator.py:46 | `_LockedMixin.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:49 | `_LockedMixin.__call__` | `args` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:49 | `_LockedMixin.__call__` | `kwargs` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:49 | `_LockedMixin.__call__` | `return` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:69 | `_LockedMixin.cache_clear` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:75 | `_ConditionMixin.__init__` | `func` | `Callable[..., _R]` | `—` | missing |
| src/cachetools/_decorator.py:75 | `_ConditionMixin.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:82 | `_ConditionMixin.__call__` | `args` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:82 | `_ConditionMixin.__call__` | `kwargs` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:82 | `_ConditionMixin.__call__` | `return` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:117 | `_ConditionMixin.cache_clear` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:123 | `_InfoMixin.__init__` | `func` | `Callable[..., _R]` | `—` | missing |
| src/cachetools/_decorator.py:123 | `_InfoMixin.__init__` | `info` | `Callable[[Any, int, int], Any]` | `—` | missing |
| src/cachetools/_decorator.py:123 | `_InfoMixin.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:130 | `_InfoMixin.__call__` | `args` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:130 | `_InfoMixin.__call__` | `kwargs` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:130 | `_InfoMixin.__call__` | `return` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:147 | `_InfoMixin.cache_clear` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:151 | `_InfoMixin.cache_info` | `self` | `_InfoMixin` | `—` | missing |
| src/cachetools/_decorator.py:151 | `_InfoMixin.cache_info` | `return` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:156 | `_LockedInfoMixin.__init__` | `func` | `Callable[..., _R]` | `—` | missing |
| src/cachetools/_decorator.py:156 | `_LockedInfoMixin.__init__` | `info` | `Callable[[Any, int, int], Any]` | `—` | missing |
| src/cachetools/_decorator.py:156 | `_LockedInfoMixin.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:163 | `_LockedInfoMixin.__call__` | `args` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:163 | `_LockedInfoMixin.__call__` | `kwargs` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:163 | `_LockedInfoMixin.__call__` | `return` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:185 | `_LockedInfoMixin.cache_clear` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:190 | `_LockedInfoMixin.cache_info` | `self` | `_LockedInfoMixin` | `—` | missing |
| src/cachetools/_decorator.py:190 | `_LockedInfoMixin.cache_info` | `return` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:196 | `_ConditionInfoMixin.__init__` | `func` | `Callable[..., _R]` | `—` | missing |
| src/cachetools/_decorator.py:196 | `_ConditionInfoMixin.__init__` | `info` | `Callable[[Any, int, int], Any]` | `—` | missing |
| src/cachetools/_decorator.py:196 | `_ConditionInfoMixin.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:207 | `_ConditionInfoMixin.__call__` | `args` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:207 | `_ConditionInfoMixin.__call__` | `kwargs` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:207 | `_ConditionInfoMixin.__call__` | `return` | `Any` | `—` | missing |
| src/cachetools/_decorator.py:246 | `_ConditionInfoMixin.cache_clear` | `return` | `None` | `—` | missing |
| src/cachetools/_decorator.py:251 | `_ConditionInfoMixin.cache_info` | `self` | `_ConditionInfoMixin` | `—` | missing |
| src/cachetools/_decorator.py:251 | `_ConditionInfoMixin.cache_info` | `return` | `Any` | `—` | missing |
| src/cachetools/func.py:18 | `_UnboundTTLCache.__init__` | `ttl` | `Any` | `—` | missing |
| src/cachetools/func.py:18 | `_UnboundTTLCache.__init__` | `timer` | `Callable[[], Any]` | `—` | missing |
| src/cachetools/func.py:18 | `_UnboundTTLCache.__init__` | `return` | `None` | `—` | missing |
| src/cachetools/func.py:22 | `_UnboundTTLCache.maxsize` | `return` | `None` | `—` | missing |
| src/cachetools/func.py:26 | `_cache` | `cache` | `MutableMapping[Any, Any]` | `—` | missing |
| src/cachetools/func.py:26 | `_cache` | `maxsize` | int &#124; None | `—` | missing |
| src/cachetools/func.py:26 | `_cache` | `typed` | `bool` | `—` | missing |
| src/cachetools/func.py:26 | `_cache` | `return` | `Callable[[Callable[..., Any]], Callable[..., Any]]` | `—` | missing |
| src/cachetools/func.py:47 | `fifo_cache` | `maxsize` | int &#124; None &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/func.py:47 | `fifo_cache` | `typed` | `bool` | `—` | open |
| src/cachetools/func.py:47 | `fifo_cache` | `return` | Callable&#91;&#91;Callable&#91;..., Any&#93;&#93;, Callable&#91;..., Any&#93;&#93; &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/func.py:61 | `lfu_cache` | `maxsize` | int &#124; None &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/func.py:61 | `lfu_cache` | `typed` | `bool` | `—` | open |
| src/cachetools/func.py:61 | `lfu_cache` | `return` | Callable&#91;&#91;Callable&#91;..., Any&#93;&#93;, Callable&#91;..., Any&#93;&#93; &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/func.py:75 | `lru_cache` | `maxsize` | int &#124; None &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/func.py:75 | `lru_cache` | `typed` | `bool` | `—` | open |
| src/cachetools/func.py:75 | `lru_cache` | `return` | Callable&#91;&#91;Callable&#91;..., Any&#93;&#93;, Callable&#91;..., Any&#93;&#93; &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/func.py:89 | `rr_cache` | `maxsize` | int &#124; None &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/func.py:89 | `rr_cache` | `choice` | `Callable[..., Any]` | `—` | open |
| src/cachetools/func.py:89 | `rr_cache` | `typed` | `bool` | `—` | open |
| src/cachetools/func.py:89 | `rr_cache` | `return` | Callable&#91;&#91;Callable&#91;..., Any&#93;&#93;, Callable&#91;..., Any&#93;&#93; &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/func.py:103 | `ttl_cache` | `maxsize` | int &#124; None &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/func.py:103 | `ttl_cache` | `ttl` | `Any` | `—` | open |
| src/cachetools/func.py:103 | `ttl_cache` | `timer` | `Callable[[], Any]` | `—` | open |
| src/cachetools/func.py:103 | `ttl_cache` | `typed` | `bool` | `—` | open |
| src/cachetools/func.py:103 | `ttl_cache` | `return` | Callable&#91;&#91;Callable&#91;..., Any&#93;&#93;, Callable&#91;..., Any&#93;&#93; &#124; Callable&#91;..., Any&#93; | `—` | open |
| src/cachetools/keys.py:26 | `hashkey` | `args` | `Any` | `Hashable` | gave_up |
| src/cachetools/keys.py:26 | `hashkey` | `kwargs` | `Any` | `Hashable` | gave_up |
| src/cachetools/keys.py:26 | `hashkey` | `return` | `tuple[Any, ...]` | `tuple[Hashable, ...]` | gave_up |
| src/cachetools/keys.py:35 | `methodkey` | `self` | `Any` | `Unused` | gave_up |
| src/cachetools/keys.py:35 | `methodkey` | `args` | `Any` | `Hashable` | gave_up |
| src/cachetools/keys.py:35 | `methodkey` | `kwargs` | `Any` | `Hashable` | gave_up |
| src/cachetools/keys.py:35 | `methodkey` | `return` | `tuple[Any, ...]` | `tuple[Hashable, ...]` | gave_up |
| src/cachetools/keys.py:44 | `typedkey` | `args` | `Any` | `Hashable` | gave_up |
| src/cachetools/keys.py:44 | `typedkey` | `kwargs` | `Any` | `Hashable` | gave_up |
| src/cachetools/keys.py:44 | `typedkey` | `return` | `tuple[Any, ...]` | `tuple[Hashable, ...]` | gave_up |
| src/cachetools/keys.py:56 | `typedmethodkey` | `self` | `Any` | `Unused` | gave_up |
| src/cachetools/keys.py:56 | `typedmethodkey` | `args` | `Any` | `Hashable` | gave_up |
| src/cachetools/keys.py:56 | `typedmethodkey` | `kwargs` | `Any` | `Hashable` | gave_up |
| src/cachetools/keys.py:56 | `typedmethodkey` | `return` | `tuple[Any, ...]` | `tuple[Hashable, ...]` | gave_up |

## jmespath.py

- Hinted: 0 before, 127 added, 0 already done on the base, 127 after; 52 left.
- Merged: 50 · Waiting: 2
- Tokens used: 920410
- Opening survey [computed later](survey-jmespath.py.json) by the Witness at 850ec1f4 (first claim).
- Input tokens: 6638178
- Cached input tokens: 5859968
- Output tokens: 142200

### A second opinion: [types-jmespath 1.1.0.20260724](second-opinion/jmespath.py.json)
| File | Function | Place | Ours | Theirs | Verdict |
| --- | --- | --- | --- | --- | --- |
| jmespath/__init__.py:11 | `compile` | `expression` | `str` | `str` | same |
| jmespath/__init__.py:11 | `compile` | `return` | `parser.ParsedResult` | `parser.ParsedResult` | same |
| jmespath/__init__.py:15 | `search` | `expression` | `str` | `str` | same |
| jmespath/__init__.py:15 | `search` | `data` | `Any` | `Any` | open |
| jmespath/__init__.py:15 | `search` | `options` | `Optional[Options]` | Options &#124; None | same |
| jmespath/__init__.py:15 | `search` | `return` | `Any` | `Any` | open |
| jmespath/ast.py:9 | `comparator` | `name` | `str` | `str` | same |
| jmespath/ast.py:9 | `comparator` | `first` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:9 | `comparator` | `second` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:9 | `comparator` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:13 | `current_node` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:17 | `expref` | `expression` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:17 | `expref` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:21 | `function_expression` | `name` | `str` | `str` | same |
| jmespath/ast.py:21 | `function_expression` | `args` | `list[Dict[str, Any]]` | `list[_ASTNode]` | different |
| jmespath/ast.py:21 | `function_expression` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:25 | `field` | `name` | `str` | `str` | same |
| jmespath/ast.py:25 | `field` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:29 | `filter_projection` | `left` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:29 | `filter_projection` | `right` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:29 | `filter_projection` | `comparator` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:29 | `filter_projection` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:33 | `flatten` | `node` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:33 | `flatten` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:37 | `identity` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:41 | `index` | `index` | `int` | `str` | different |
| jmespath/ast.py:41 | `index` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:45 | `index_expression` | `children` | `list[Dict[str, Any]]` | `list[_ASTNode]` | different |
| jmespath/ast.py:45 | `index_expression` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:49 | `key_val_pair` | `key_name` | `str` | `str` | same |
| jmespath/ast.py:49 | `key_val_pair` | `node` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:49 | `key_val_pair` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:53 | `literal` | `literal_value` | `Any` | `str` | gave_up |
| jmespath/ast.py:53 | `literal` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:57 | `multi_select_dict` | `nodes` | `list[Dict[str, Any]]` | `list[_ASTNode]` | different |
| jmespath/ast.py:57 | `multi_select_dict` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:61 | `multi_select_list` | `nodes` | `list[Dict[str, Any]]` | `list[_ASTNode]` | different |
| jmespath/ast.py:61 | `multi_select_list` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:65 | `or_expression` | `left` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:65 | `or_expression` | `right` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:65 | `or_expression` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:69 | `and_expression` | `left` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:69 | `and_expression` | `right` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:69 | `and_expression` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:73 | `not_expression` | `expr` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:73 | `not_expression` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:77 | `pipe` | `left` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:77 | `pipe` | `right` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:77 | `pipe` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:81 | `projection` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:85 | `subexpression` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:89 | `slice` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/ast.py:93 | `value_projection` | `left` | `Any` | `_ASTNode` | different |
| jmespath/ast.py:93 | `value_projection` | `right` | `Any` | `_ASTNode` | different |
| jmespath/ast.py:93 | `value_projection` | `return` | `Dict[str, Any]` | `_ASTNode` | different |
| jmespath/compat.py:15 | `with_str_method` | `cls` | `_C` | `_T` | open |
| jmespath/compat.py:15 | `with_str_method` | `return` | `_C` | `_T` | open |
| jmespath/compat.py:19 | `with_repr_method` | `cls` | `_C` | `_T` | open |
| jmespath/compat.py:19 | `with_repr_method` | `return` | `_C` | `_T` | open |
| jmespath/compat.py:22 | `get_methods` | `cls` | `type` | `object` | narrower |
| jmespath/compat.py:22 | `get_methods` | `return` | `Iterator[Tuple[str, Callable[..., Any]]]` | `Generator[tuple[str, FunctionType]]` | gave_up |
| jmespath/exceptions.py:15 | `ParseError.__init__` | `lex_position` | `int` | `int` | same |
| jmespath/exceptions.py:15 | `ParseError.__init__` | `token_value` | `Any` | `str` | gave_up |
| jmespath/exceptions.py:15 | `ParseError.__init__` | `token_type` | `str` | `str` | same |
| jmespath/exceptions.py:15 | `ParseError.__init__` | `msg` | `str` | `str` | same |
| jmespath/exceptions.py:15 | `ParseError.__init__` | `return` | `None` | `None` | same |
| jmespath/exceptions.py:25 | `ParseError.__str__` | `return` | `str` | `—` | missing |
| jmespath/exceptions.py:37 | `IncompleteExpressionError.set_expression` | `return` | `None` | `None` | same |
| jmespath/exceptions.py:43 | `IncompleteExpressionError.__str__` | `return` | `str` | `—` | missing |
| jmespath/exceptions.py:53 | `LexerError.__init__` | `lexer_position` | `int` | `int` | same |
| jmespath/exceptions.py:53 | `LexerError.__init__` | `lexer_value` | `str` | `str` | same |
| jmespath/exceptions.py:53 | `LexerError.__init__` | `message` | `str` | `str` | same |
| jmespath/exceptions.py:53 | `LexerError.__init__` | `expression` | `Any` | str &#124; None | gave_up |
| jmespath/exceptions.py:53 | `LexerError.__init__` | `return` | `None` | `None` | same |
| jmespath/exceptions.py:64 | `LexerError.__str__` | `return` | `str` | `—` | missing |
| jmespath/exceptions.py:72 | `ArityError.__init__` | `expected` | `int` | `int` | same |
| jmespath/exceptions.py:72 | `ArityError.__init__` | `actual` | `int` | `int` | same |
| jmespath/exceptions.py:72 | `ArityError.__init__` | `name` | `str` | `str` | same |
| jmespath/exceptions.py:72 | `ArityError.__init__` | `return` | `None` | `None` | same |
| jmespath/exceptions.py:78 | `ArityError.__str__` | `return` | `str` | `—` | missing |
| jmespath/exceptions.py:86 | `ArityError._pluralize` | `word` | `str` | `—` | missing |
| jmespath/exceptions.py:86 | `ArityError._pluralize` | `count` | `int` | `—` | missing |
| jmespath/exceptions.py:86 | `ArityError._pluralize` | `return` | `str` | `—` | missing |
| jmespath/exceptions.py:95 | `VariadictArityError.__str__` | `return` | `str` | `—` | missing |
| jmespath/exceptions.py:106 | `JMESPathTypeError.__init__` | `function_name` | `str` | `str` | same |
| jmespath/exceptions.py:106 | `JMESPathTypeError.__init__` | `current_value` | `Any` | `Any` | open |
| jmespath/exceptions.py:106 | `JMESPathTypeError.__init__` | `actual_type` | `str` | `str` | same |
| jmespath/exceptions.py:106 | `JMESPathTypeError.__init__` | `expected_types` | `list[str]` | `Sequence[str]` | narrower |
| jmespath/exceptions.py:106 | `JMESPathTypeError.__init__` | `return` | `None` | `None` | same |
| jmespath/exceptions.py:113 | `JMESPathTypeError.__str__` | `return` | `str` | `—` | missing |
| jmespath/exceptions.py:121 | `EmptyExpressionError.__init__` | `return` | `None` | `None` | same |
| jmespath/lexer.py:132 | `Lexer._next` | `return` | `Optional[str]` | `—` | missing |
| jmespath/lexer.py:140 | `Lexer._consume_until` | `delimiter` | `str` | `—` | missing |
| jmespath/lexer.py:140 | `Lexer._consume_until` | `return` | `str` | `—` | missing |
| jmespath/lexer.py:161 | `Lexer._consume_literal` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/lexer.py:182 | `Lexer._consume_quoted_identifier` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/lexer.py:195 | `Lexer._consume_raw_string_literal` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/lexer.py:202 | `Lexer._match_or_else` | `expected` | `str` | `—` | missing |
| jmespath/lexer.py:202 | `Lexer._match_or_else` | `match_type` | `str` | `—` | missing |
| jmespath/lexer.py:202 | `Lexer._match_or_else` | `else_type` | `str` | `—` | missing |
| jmespath/lexer.py:202 | `Lexer._match_or_else` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:80 | `Parser.__init__` | `lookahead` | `int` | `int` | same |
| jmespath/parser.py:80 | `Parser.__init__` | `return` | `None` | `None` | same |
| jmespath/parser.py:86 | `Parser.parse` | `expression` | `str` | `str` | same |
| jmespath/parser.py:86 | `Parser.parse` | `return` | `ParsedResult` | `ParsedResult` | same |
| jmespath/parser.py:109 | `Parser._do_parse` | `return` | `ParsedResult` | `—` | missing |
| jmespath/parser.py:122 | `Parser._parse` | `expression` | `str` | `—` | missing |
| jmespath/parser.py:122 | `Parser._parse` | `return` | `ParsedResult` | `—` | missing |
| jmespath/parser.py:133 | `Parser._expression` | `binding_power` | `int` | `—` | missing |
| jmespath/parser.py:133 | `Parser._expression` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:152 | `Parser._token_nud_literal` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:152 | `Parser._token_nud_literal` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:155 | `Parser._token_nud_unquoted_identifier` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:155 | `Parser._token_nud_unquoted_identifier` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:158 | `Parser._token_nud_quoted_identifier` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:158 | `Parser._token_nud_quoted_identifier` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:169 | `Parser._token_nud_star` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:169 | `Parser._token_nud_star` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:177 | `Parser._token_nud_filter` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:177 | `Parser._token_nud_filter` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:180 | `Parser._token_nud_lbrace` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:180 | `Parser._token_nud_lbrace` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:183 | `Parser._token_nud_lparen` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:183 | `Parser._token_nud_lparen` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:188 | `Parser._token_nud_flatten` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:188 | `Parser._token_nud_flatten` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:194 | `Parser._token_nud_not` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:194 | `Parser._token_nud_not` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:198 | `Parser._token_nud_lbracket` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:198 | `Parser._token_nud_lbracket` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:215 | `Parser._parse_index_expression` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:230 | `Parser._parse_slice_expression` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:254 | `Parser._token_nud_current` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:254 | `Parser._token_nud_current` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:257 | `Parser._token_nud_expref` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:257 | `Parser._token_nud_expref` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:261 | `Parser._token_led_dot` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:261 | `Parser._token_led_dot` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:276 | `Parser._token_led_pipe` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:276 | `Parser._token_led_pipe` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:280 | `Parser._token_led_or` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:280 | `Parser._token_led_or` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:284 | `Parser._token_led_and` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:284 | `Parser._token_led_and` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:288 | `Parser._token_led_lparen` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:288 | `Parser._token_led_lparen` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:308 | `Parser._token_led_filter` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:308 | `Parser._token_led_filter` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:318 | `Parser._token_led_eq` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:318 | `Parser._token_led_eq` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:321 | `Parser._token_led_ne` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:321 | `Parser._token_led_ne` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:324 | `Parser._token_led_gt` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:324 | `Parser._token_led_gt` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:327 | `Parser._token_led_gte` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:327 | `Parser._token_led_gte` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:330 | `Parser._token_led_lt` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:330 | `Parser._token_led_lt` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:333 | `Parser._token_led_lte` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:333 | `Parser._token_led_lte` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:336 | `Parser._token_led_flatten` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:336 | `Parser._token_led_flatten` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:342 | `Parser._token_led_lbracket` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:342 | `Parser._token_led_lbracket` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:361 | `Parser._project_if_slice` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:361 | `Parser._project_if_slice` | `right` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:361 | `Parser._project_if_slice` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:370 | `Parser._parse_comparator` | `left` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:370 | `Parser._parse_comparator` | `comparator` | `str` | `—` | missing |
| jmespath/parser.py:370 | `Parser._parse_comparator` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:374 | `Parser._parse_multi_select_list` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:386 | `Parser._parse_multi_select_hash` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:406 | `Parser._parse_projection_rhs` | `binding_power` | `int` | `—` | missing |
| jmespath/parser.py:406 | `Parser._parse_projection_rhs` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:423 | `Parser._parse_dot_rhs` | `binding_power` | `int` | `—` | missing |
| jmespath/parser.py:451 | `Parser._error_nud_token` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:457 | `Parser._error_led_token` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:460 | `Parser._match` | `token_type` | `Optional[str]` | `—` | missing |
| jmespath/parser.py:460 | `Parser._match` | `return` | `None` | `—` | missing |
| jmespath/parser.py:469 | `Parser._match_multiple_tokens` | `token_types` | `List[str]` | `—` | missing |
| jmespath/parser.py:469 | `Parser._match_multiple_tokens` | `return` | `None` | `—` | missing |
| jmespath/parser.py:475 | `Parser._advance` | `return` | `None` | `—` | missing |
| jmespath/parser.py:478 | `Parser._current_token` | `return` | `str` | `—` | missing |
| jmespath/parser.py:481 | `Parser._lookahead` | `number` | `int` | `—` | missing |
| jmespath/parser.py:481 | `Parser._lookahead` | `return` | `str` | `—` | missing |
| jmespath/parser.py:484 | `Parser._lookahead_token` | `number` | `int` | `—` | missing |
| jmespath/parser.py:484 | `Parser._lookahead_token` | `return` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:487 | `Parser._raise_parse_error_for_token` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:487 | `Parser._raise_parse_error_for_token` | `reason` | `str` | `—` | missing |
| jmespath/parser.py:487 | `Parser._raise_parse_error_for_token` | `return` | `None` | `—` | missing |
| jmespath/parser.py:494 | `Parser._raise_parse_error_maybe_eof` | `expected_type` | `Optional[Union[str, List[str]]]` | `—` | missing |
| jmespath/parser.py:494 | `Parser._raise_parse_error_maybe_eof` | `token` | `Dict[str, Any]` | `—` | missing |
| jmespath/parser.py:494 | `Parser._raise_parse_error_maybe_eof` | `return` | `NoReturn` | `—` | missing |
| jmespath/parser.py:507 | `Parser.purge` | `cls` | `type[Parser]` | `—` | open |
| jmespath/parser.py:507 | `Parser.purge` | `return` | `None` | `None` | same |
| jmespath/parser.py:514 | `ParsedResult.__init__` | `expression` | `str` | `str` | same |
| jmespath/parser.py:514 | `ParsedResult.__init__` | `parsed` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/parser.py:514 | `ParsedResult.__init__` | `return` | `None` | `None` | same |
| jmespath/parser.py:518 | `ParsedResult.search` | `value` | `Any` | `Any` | open |
| jmespath/parser.py:518 | `ParsedResult.search` | `options` | `Optional[visitor.Options]` | Options &#124; None | same |
| jmespath/parser.py:518 | `ParsedResult.search` | `return` | `Any` | `Any` | open |
| jmespath/parser.py:523 | `ParsedResult._render_dot_file` | `return` | `str` | `—` | missing |
| jmespath/parser.py:537 | `ParsedResult.__repr__` | `return` | `str` | `—` | missing |
| jmespath/visitor.py:49 | `_is_actual_number` | `x` | `object` | `—` | missing |
| jmespath/visitor.py:49 | `_is_actual_number` | `return` | `bool` | `—` | missing |
| jmespath/visitor.py:64 | `Options.__init__` | `dict_cls` | `Optional[Type[Dict[Any, Any]]]` | Callable&#91;&#91;&#93;, MutableMapping&#91;Any, Any&#93;&#93; &#124; None | open |
| jmespath/visitor.py:64 | `Options.__init__` | `custom_functions` | `Optional[functions.Functions]` | Functions &#124; None | same |
| jmespath/visitor.py:64 | `Options.__init__` | `return` | `None` | `None` | same |
| jmespath/visitor.py:82 | `_Expression.__init__` | `expression` | `Dict[str, Any]` | `str` | gave_up |
| jmespath/visitor.py:82 | `_Expression.__init__` | `interpreter` | `Visitor` | `Visitor` | same |
| jmespath/visitor.py:82 | `_Expression.__init__` | `return` | `None` | `None` | same |
| jmespath/visitor.py:88 | `_Expression.visit` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:88 | `_Expression.visit` | `args` | `Any` | `Any` | open |
| jmespath/visitor.py:88 | `_Expression.visit` | `kwargs` | `Any` | `Any` | open |
| jmespath/visitor.py:88 | `_Expression.visit` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:95 | `Visitor.__init__` | `return` | `None` | `None` | same |
| jmespath/visitor.py:98 | `Visitor.visit` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:98 | `Visitor.visit` | `args` | `Any` | `Any` | open |
| jmespath/visitor.py:98 | `Visitor.visit` | `kwargs` | `Any` | `Any` | open |
| jmespath/visitor.py:98 | `Visitor.visit` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:109 | `Visitor.default_visit` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:109 | `Visitor.default_visit` | `args` | `Any` | `Unused` | gave_up |
| jmespath/visitor.py:109 | `Visitor.default_visit` | `kwargs` | `Any` | `Unused` | gave_up |
| jmespath/visitor.py:109 | `Visitor.default_visit` | `return` | `Any` | `Never` | gave_up |
| jmespath/visitor.py:127 | `TreeInterpreter.__init__` | `return` | `None` | `None` | same |
| jmespath/visitor.py:140 | `TreeInterpreter.default_visit` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:140 | `TreeInterpreter.default_visit` | `args` | `Any` | `Unused` | gave_up |
| jmespath/visitor.py:140 | `TreeInterpreter.default_visit` | `kwargs` | `Any` | `Unused` | gave_up |
| jmespath/visitor.py:140 | `TreeInterpreter.default_visit` | `return` | `Any` | `Never` | gave_up |
| jmespath/visitor.py:145 | `TreeInterpreter.visit_subexpression` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:145 | `TreeInterpreter.visit_subexpression` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:145 | `TreeInterpreter.visit_subexpression` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:153 | `TreeInterpreter.visit_field` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:153 | `TreeInterpreter.visit_field` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:153 | `TreeInterpreter.visit_field` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:159 | `TreeInterpreter.visit_comparator` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:159 | `TreeInterpreter.visit_comparator` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:159 | `TreeInterpreter.visit_comparator` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:179 | `TreeInterpreter.visit_current` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:179 | `TreeInterpreter.visit_current` | `value` | `Any` | `_T` | open |
| jmespath/visitor.py:179 | `TreeInterpreter.visit_current` | `return` | `Any` | `_T` | open |
| jmespath/visitor.py:182 | `TreeInterpreter.visit_expref` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:182 | `TreeInterpreter.visit_expref` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:182 | `TreeInterpreter.visit_expref` | `return` | `_Expression` | `_Expression` | same |
| jmespath/visitor.py:187 | `TreeInterpreter.visit_function_expression` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:187 | `TreeInterpreter.visit_function_expression` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:187 | `TreeInterpreter.visit_function_expression` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:196 | `TreeInterpreter.visit_filter_projection` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:196 | `TreeInterpreter.visit_filter_projection` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:196 | `TreeInterpreter.visit_filter_projection` | `return` | `Optional[list[Any]]` | list&#91;Any&#93; &#124; None | open |
| jmespath/visitor.py:211 | `TreeInterpreter.visit_flatten` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:211 | `TreeInterpreter.visit_flatten` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:211 | `TreeInterpreter.visit_flatten` | `return` | `Optional[list[Any]]` | `Any` | open |
| jmespath/visitor.py:226 | `TreeInterpreter.visit_identity` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:226 | `TreeInterpreter.visit_identity` | `value` | `Any` | `_T` | open |
| jmespath/visitor.py:226 | `TreeInterpreter.visit_identity` | `return` | `Any` | `_T` | open |
| jmespath/visitor.py:229 | `TreeInterpreter.visit_index` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:229 | `TreeInterpreter.visit_index` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:229 | `TreeInterpreter.visit_index` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:239 | `TreeInterpreter.visit_index_expression` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:239 | `TreeInterpreter.visit_index_expression` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:239 | `TreeInterpreter.visit_index_expression` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:247 | `TreeInterpreter.visit_slice` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:247 | `TreeInterpreter.visit_slice` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:247 | `TreeInterpreter.visit_slice` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:253 | `TreeInterpreter.visit_key_val_pair` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:253 | `TreeInterpreter.visit_key_val_pair` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:253 | `TreeInterpreter.visit_key_val_pair` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:258 | `TreeInterpreter.visit_literal` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:258 | `TreeInterpreter.visit_literal` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:258 | `TreeInterpreter.visit_literal` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:263 | `TreeInterpreter.visit_multi_select_dict` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:263 | `TreeInterpreter.visit_multi_select_dict` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:263 | `TreeInterpreter.visit_multi_select_dict` | `return` | `Optional[Dict[Any, Any]]` | `Any` | open |
| jmespath/visitor.py:273 | `TreeInterpreter.visit_multi_select_list` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:273 | `TreeInterpreter.visit_multi_select_list` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:273 | `TreeInterpreter.visit_multi_select_list` | `return` | `Optional[list[Any]]` | list&#91;Any&#93; &#124; None | open |
| jmespath/visitor.py:283 | `TreeInterpreter.visit_or_expression` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:283 | `TreeInterpreter.visit_or_expression` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:283 | `TreeInterpreter.visit_or_expression` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:291 | `TreeInterpreter.visit_and_expression` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:291 | `TreeInterpreter.visit_and_expression` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:291 | `TreeInterpreter.visit_and_expression` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:299 | `TreeInterpreter.visit_not_expression` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:299 | `TreeInterpreter.visit_not_expression` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:299 | `TreeInterpreter.visit_not_expression` | `return` | `bool` | `bool` | same |
| jmespath/visitor.py:309 | `TreeInterpreter.visit_pipe` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:309 | `TreeInterpreter.visit_pipe` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:309 | `TreeInterpreter.visit_pipe` | `return` | `Any` | `Any` | open |
| jmespath/visitor.py:315 | `TreeInterpreter.visit_projection` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:315 | `TreeInterpreter.visit_projection` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:315 | `TreeInterpreter.visit_projection` | `return` | `Optional[list[Any]]` | list&#91;Any&#93; &#124; None | open |
| jmespath/visitor.py:328 | `TreeInterpreter.visit_value_projection` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:328 | `TreeInterpreter.visit_value_projection` | `value` | `Any` | `Any` | open |
| jmespath/visitor.py:328 | `TreeInterpreter.visit_value_projection` | `return` | `Optional[list[Any]]` | list&#91;Any&#93; &#124; None | open |
| jmespath/visitor.py:343 | `TreeInterpreter._is_false` | `value` | `Any` | `—` | missing |
| jmespath/visitor.py:343 | `TreeInterpreter._is_false` | `return` | `bool` | `—` | missing |
| jmespath/visitor.py:350 | `TreeInterpreter._is_true` | `value` | `Any` | `—` | missing |
| jmespath/visitor.py:350 | `TreeInterpreter._is_true` | `return` | `bool` | `—` | missing |
| jmespath/visitor.py:355 | `GraphvizVisitor.__init__` | `return` | `None` | `None` | same |
| jmespath/visitor.py:360 | `GraphvizVisitor.visit` | `node` | `Dict[str, Any]` | `_TreeNode` | different |
| jmespath/visitor.py:360 | `GraphvizVisitor.visit` | `args` | `Any` | `Unused` | gave_up |
| jmespath/visitor.py:360 | `GraphvizVisitor.visit` | `kwargs` | `Any` | `Unused` | gave_up |
| jmespath/visitor.py:360 | `GraphvizVisitor.visit` | `return` | `str` | `str` | same |
| jmespath/visitor.py:370 | `GraphvizVisitor._visit` | `node` | `Dict[str, Any]` | `—` | missing |
| jmespath/visitor.py:370 | `GraphvizVisitor._visit` | `current` | `str` | `—` | missing |
| jmespath/visitor.py:370 | `GraphvizVisitor._visit` | `return` | `None` | `—` | missing |

## python-sortedcontainers

- Hinted: 0 before, 116 added, 0 already done on the base, 116 after; 11 left.
- Merged: 45 · Waiting: 0
- Tokens used: 1087521
- Opening survey [computed later](survey-python-sortedcontainers.json) by the Witness at a71cda7b (first claim).
- Input tokens: 9733797
- Cached input tokens: 8877440
- Output tokens: 231164

### A second opinion: [sortedcontainers-stubs 2.4.3](second-opinion/python-sortedcontainers.json)
| File | Function | Place | Ours | Theirs | Verdict |
| --- | --- | --- | --- | --- | --- |
| src/sortedcontainers/sorteddict.py:107 | `SortedDict.__init__` | `args` | `Any` | `—` | missing |
| src/sortedcontainers/sorteddict.py:107 | `SortedDict.__init__` | `kwargs` | `Any` | `—` | missing |
| src/sortedcontainers/sorteddict.py:107 | `SortedDict.__init__` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sorteddict.py:183 | `SortedDict.key` | `return` | `Optional[Callable[[Any], Any]]` | KeyFunc&#91;_KT, Any&#93; &#124; None | open |
| src/sortedcontainers/sorteddict.py:192 | `SortedDict.iloc` | `return` | `SortedKeysView` | `SortedKeysView[_KT]` | open |
| src/sortedcontainers/sorteddict.py:211 | `SortedDict.clear` | `return` | `None` | `None` | same |
| src/sortedcontainers/sorteddict.py:220 | `SortedDict.__delitem__` | `key` | `Any` | `_KT` | open |
| src/sortedcontainers/sorteddict.py:220 | `SortedDict.__delitem__` | `return` | `None` | `None` | same |
| src/sortedcontainers/sorteddict.py:243 | `SortedDict.__iter__` | `return` | `Iterator[Any]` | `Iterator[_KT]` | open |
| src/sortedcontainers/sorteddict.py:254 | `SortedDict.__reversed__` | `return` | `Iterator[Any]` | `Iterator[_KT]` | open |
| src/sortedcontainers/sorteddict.py:265 | `SortedDict.__setitem__` | `key` | `Any` | `_KT` | open |
| src/sortedcontainers/sorteddict.py:265 | `SortedDict.__setitem__` | `value` | `Any` | `_VT` | open |
| src/sortedcontainers/sorteddict.py:265 | `SortedDict.__setitem__` | `return` | `None` | `None` | same |
| src/sortedcontainers/sorteddict.py:289 | `SortedDict.__or__` | `other` | `Any` | `—` | missing |
| src/sortedcontainers/sorteddict.py:295 | `SortedDict.__ror__` | `self` | `_SortedDictT` | `—` | missing |
| src/sortedcontainers/sorteddict.py:295 | `SortedDict.__ror__` | `other` | `object` | `—` | missing |
| src/sortedcontainers/sorteddict.py:295 | `SortedDict.__ror__` | `return` | `Any` | `—` | missing |
| src/sortedcontainers/sorteddict.py:301 | `SortedDict.__ior__` | `self` | `_SortedDictT` | `—` | missing |
| src/sortedcontainers/sorteddict.py:301 | `SortedDict.__ior__` | `other` | `Any` | `—` | missing |
| src/sortedcontainers/sorteddict.py:301 | `SortedDict.__ior__` | `return` | `_SortedDictT` | `—` | missing |
| src/sortedcontainers/sorteddict.py:305 | `SortedDict.copy` | `self` | `_SortedDictT` | `—` | open |
| src/sortedcontainers/sorteddict.py:305 | `SortedDict.copy` | `return` | `_SortedDictT` | `Self` | different |
| src/sortedcontainers/sorteddict.py:318 | `SortedDict.fromkeys` | `cls` | `type[_SortedDictT]` | `—` | open |
| src/sortedcontainers/sorteddict.py:318 | `SortedDict.fromkeys` | `iterable` | `Iterable[_K]` | `—` | open |
| src/sortedcontainers/sorteddict.py:318 | `SortedDict.fromkeys` | `value` | `Optional[_V]` | `—` | open |
| src/sortedcontainers/sorteddict.py:318 | `SortedDict.fromkeys` | `return` | `_SortedDictT` | `—` | open |
| src/sortedcontainers/sorteddict.py:365 | `SortedDict._NotGiven.__repr__` | `return` | `str` | `—` | missing |
| src/sortedcontainers/sorteddict.py:370 | `SortedDict.pop` | `key` | `Any` | `—` | open |
| src/sortedcontainers/sorteddict.py:370 | `SortedDict.pop` | `default` | `Any` | `—` | open |
| src/sortedcontainers/sorteddict.py:370 | `SortedDict.pop` | `return` | `Any` | `—` | open |
| src/sortedcontainers/sorteddict.py:402 | `SortedDict.popitem` | `index` | `int` | `int` | same |
| src/sortedcontainers/sorteddict.py:402 | `SortedDict.popitem` | `return` | `tuple[Any, Any]` | `tuple[_KT, _VT]` | open |
| src/sortedcontainers/sorteddict.py:437 | `SortedDict.peekitem` | `index` | `int` | `int` | same |
| src/sortedcontainers/sorteddict.py:437 | `SortedDict.peekitem` | `return` | `tuple[Any, Any]` | `tuple[_KT, _VT]` | open |
| src/sortedcontainers/sorteddict.py:467 | `SortedDict.setdefault` | `key` | `Any` | `—` | open |
| src/sortedcontainers/sorteddict.py:467 | `SortedDict.setdefault` | `default` | `Any` | `—` | open |
| src/sortedcontainers/sorteddict.py:467 | `SortedDict.setdefault` | `return` | `Any` | `—` | open |
| src/sortedcontainers/sorteddict.py:497 | `SortedDict.update` | `args` | `Any` | `—` | open |
| src/sortedcontainers/sorteddict.py:497 | `SortedDict.update` | `kwargs` | `Any` | `—` | open |
| src/sortedcontainers/sorteddict.py:497 | `SortedDict.update` | `return` | `None` | `—` | open |
| src/sortedcontainers/sorteddict.py:530 | `SortedDict.__reduce__` | `return` | `tuple[type[SortedDict], tuple[Optional[Callable[[Any], Any]], dict[Any, Any]]]` | `tuple[type[SortedDict[_KT, _VT]], tuple[Callable[[_KT], Any], list[tuple[_KT, _VT]]]]` | different |
| src/sortedcontainers/sorteddict.py:541 | `SortedDict.__repr__` | `return` | `str` | `—` | missing |
| src/sortedcontainers/sorteddict.py:556 | `SortedDict._check` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sorteddict.py:568 | `_view_delitem` | `self` | `Any` | `—` | missing |
| src/sortedcontainers/sorteddict.py:568 | `_view_delitem` | `index` | int &#124; slice | `—` | missing |
| src/sortedcontainers/sorteddict.py:568 | `_view_delitem` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sorteddict.py:618 | `SortedKeysView._from_iterable` | `it` | `Iterable[_K]` | `—` | missing |
| src/sortedcontainers/sorteddict.py:621 | `SortedKeysView.__getitem__` | `index` | int &#124; slice | `—` | open |
| src/sortedcontainers/sorteddict.py:621 | `SortedKeysView.__getitem__` | `return` | &#95;K &#124; list&#91;_K&#93; | `—` | open |
| src/sortedcontainers/sorteddict.py:665 | `SortedItemsView._from_iterable` | `it` | `Iterable[Any]` | `—` | missing |
| src/sortedcontainers/sorteddict.py:668 | `SortedItemsView.__getitem__` | `index` | int &#124; slice | `—` | open |
| src/sortedcontainers/sorteddict.py:668 | `SortedItemsView.__getitem__` | `return` | tuple&#91;_K, &#95;V&#93; &#124; list&#91;tuple&#91;_K, &#95;V&#93;&#93; | `—` | open |
| src/sortedcontainers/sorteddict.py:719 | `SortedValuesView.__getitem__` | `index` | int &#124; slice | `—` | open |
| src/sortedcontainers/sorteddict.py:719 | `SortedValuesView.__getitem__` | `return` | &#95;V &#124; list&#91;_V&#93; | `—` | open |
| src/sortedcontainers/sortedlist.py:97 | `SortedList.__init__` | `iterable` | `Optional[Iterable[_T]]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:97 | `SortedList.__init__` | `key` | `Optional[Callable[[_T], Any]]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:97 | `SortedList.__init__` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:156 | `SortedList.key` | `return` | `None` | KeyFunc&#91;_T, Any&#93; &#124; None | open |
| src/sortedcontainers/sortedlist.py:164 | `SortedList._reset` | `load` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:164 | `SortedList._reset` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedlist.py:187 | `SortedList.clear` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedlist.py:201 | `SortedList.add` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedlist.py:201 | `SortedList.add` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedlist.py:236 | `SortedList._expand` | `pos` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:236 | `SortedList._expand` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:269 | `SortedList.update` | `iterable` | `Iterable[_T]` | `Iterable[_T]` | open |
| src/sortedcontainers/sortedlist.py:269 | `SortedList.update` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedlist.py:308 | `SortedList.__contains__` | `value` | `object` | `_T` | open |
| src/sortedcontainers/sortedlist.py:308 | `SortedList.__contains__` | `return` | `bool` | `bool` | same |
| src/sortedcontainers/sortedlist.py:338 | `SortedList.discard` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedlist.py:338 | `SortedList.discard` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedlist.py:370 | `SortedList.remove` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedlist.py:370 | `SortedList.remove` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedlist.py:408 | `SortedList._delete` | `pos` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:408 | `SortedList._delete` | `idx` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:408 | `SortedList._delete` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:462 | `SortedList._loc` | `pos` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:462 | `SortedList._loc` | `idx` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:462 | `SortedList._loc` | `return` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:541 | `SortedList._pos` | `idx` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:541 | `SortedList._pos` | `return` | `tuple[int, int]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:634 | `SortedList._build_index` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:702 | `SortedList.__delitem__` | `index` | int &#124; slice | int &#124; slice | open |
| src/sortedcontainers/sortedlist.py:702 | `SortedList.__delitem__` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedlist.py:843 | `SortedList.__setitem__` | `index` | int &#124; slice | `—` | open |
| src/sortedcontainers/sortedlist.py:843 | `SortedList.__setitem__` | `value` | `_T` | `—` | open |
| src/sortedcontainers/sortedlist.py:843 | `SortedList.__setitem__` | `return` | `None` | `—` | open |
| src/sortedcontainers/sortedlist.py:855 | `SortedList.__iter__` | `return` | `Iterator[_T]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:866 | `SortedList.__reversed__` | `return` | `Iterator[_T]` | `Iterator[_T]` | open |
| src/sortedcontainers/sortedlist.py:877 | `SortedList.reverse` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:894 | `SortedList.islice` | `start` | `Optional[int]` | int &#124; None | same |
| src/sortedcontainers/sortedlist.py:894 | `SortedList.islice` | `stop` | `Optional[int]` | int &#124; None | same |
| src/sortedcontainers/sortedlist.py:894 | `SortedList.islice` | `reverse` | `bool` | `bool` | same |
| src/sortedcontainers/sortedlist.py:894 | `SortedList.islice` | `return` | `Iterator[_T]` | `Iterator[_T]` | open |
| src/sortedcontainers/sortedlist.py:939 | `SortedList._islice` | `min_pos` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:939 | `SortedList._islice` | `min_idx` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:939 | `SortedList._islice` | `max_pos` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:939 | `SortedList._islice` | `max_idx` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:939 | `SortedList._islice` | `reverse` | `bool` | `—` | missing |
| src/sortedcontainers/sortedlist.py:939 | `SortedList._islice` | `return` | `Iterator[_T]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1002 | `SortedList.irange` | `minimum` | `Optional[_T]` | &#95;T &#124; None | open |
| src/sortedcontainers/sortedlist.py:1002 | `SortedList.irange` | `maximum` | `Optional[_T]` | &#95;T &#124; None | open |
| src/sortedcontainers/sortedlist.py:1002 | `SortedList.irange` | `inclusive` | `tuple[bool, bool]` | `tuple[bool, bool]` | same |
| src/sortedcontainers/sortedlist.py:1002 | `SortedList.irange` | `reverse` | `bool` | `bool` | same |
| src/sortedcontainers/sortedlist.py:1002 | `SortedList.irange` | `return` | `Iterator[_T]` | `Iterator[_T]` | open |
| src/sortedcontainers/sortedlist.py:1089 | `SortedList.__len__` | `return` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:1099 | `SortedList.bisect_left` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedlist.py:1099 | `SortedList.bisect_left` | `return` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:1130 | `SortedList.bisect_right` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedlist.py:1130 | `SortedList.bisect_right` | `return` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:1164 | `SortedList.count` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedlist.py:1164 | `SortedList.count` | `return` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:1203 | `SortedList.copy` | `return` | `SortedList` | `Self` | wider |
| src/sortedcontainers/sortedlist.py:1215 | `SortedList.append` | `value` | `Any` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1215 | `SortedList.append` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1226 | `SortedList.extend` | `values` | `Iterable[_T]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1226 | `SortedList.extend` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1237 | `SortedList.insert` | `index` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:1237 | `SortedList.insert` | `value` | `_T` | `_T` | open |
| src/sortedcontainers/sortedlist.py:1237 | `SortedList.insert` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedlist.py:1245 | `SortedList.pop` | `index` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1304 | `SortedList.index` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedlist.py:1304 | `SortedList.index` | `start` | `Optional[int]` | int &#124; None | same |
| src/sortedcontainers/sortedlist.py:1304 | `SortedList.index` | `stop` | `Optional[int]` | int &#124; None | same |
| src/sortedcontainers/sortedlist.py:1304 | `SortedList.index` | `return` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:1380 | `SortedList.__add__` | `other` | `Iterable[_T]` | `Iterable[_T]` | open |
| src/sortedcontainers/sortedlist.py:1380 | `SortedList.__add__` | `return` | `SortedList` | `Self` | wider |
| src/sortedcontainers/sortedlist.py:1404 | `SortedList.__iadd__` | `other` | `Iterable[_T]` | `Iterable[_T]` | open |
| src/sortedcontainers/sortedlist.py:1404 | `SortedList.__iadd__` | `return` | `SortedList` | `Self` | wider |
| src/sortedcontainers/sortedlist.py:1425 | `SortedList.__mul__` | `num` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:1425 | `SortedList.__mul__` | `return` | `'SortedList'` | `Self` | wider |
| src/sortedcontainers/sortedlist.py:1445 | `SortedList.__imul__` | `num` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:1445 | `SortedList.__imul__` | `return` | `'SortedList'` | `Self` | wider |
| src/sortedcontainers/sortedlist.py:1514 | `SortedList.__reduce__` | `return` | `tuple[type[SortedList], tuple[list[_T]]]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1519 | `SortedList.__repr__` | `return` | `str` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1529 | `SortedList._check` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1603 | `identity` | `value` | `_T` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1603 | `identity` | `return` | `_T` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1634 | `SortedKeyList.__init__` | `iterable` | `Optional[Iterable[_T]]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1634 | `SortedKeyList.__init__` | `key` | `Callable[[Any], Any]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1634 | `SortedKeyList.__init__` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1674 | `SortedKeyList.__new__` | `cls` | `type[_SortedKeyListT]` | `—` | open |
| src/sortedcontainers/sortedlist.py:1674 | `SortedKeyList.__new__` | `iterable` | `Optional[Iterable[_T]]` | `—` | open |
| src/sortedcontainers/sortedlist.py:1674 | `SortedKeyList.__new__` | `key` | `Callable[[Any], Any]` | `—` | open |
| src/sortedcontainers/sortedlist.py:1674 | `SortedKeyList.__new__` | `return` | `_SortedKeyListT` | `—` | open |
| src/sortedcontainers/sortedlist.py:1686 | `SortedKeyList.clear` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1700 | `SortedKeyList.add` | `value` | `_T` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1700 | `SortedKeyList.add` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1743 | `SortedKeyList._expand` | `pos` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1743 | `SortedKeyList._expand` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1781 | `SortedKeyList.update` | `iterable` | `Iterable[_T]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1781 | `SortedKeyList.update` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1823 | `SortedKeyList.__contains__` | `value` | `object` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1823 | `SortedKeyList.__contains__` | `return` | `bool` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1871 | `SortedKeyList.discard` | `value` | `object` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1871 | `SortedKeyList.discard` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1919 | `SortedKeyList.remove` | `value` | `_T` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1919 | `SortedKeyList.remove` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1971 | `SortedKeyList._delete` | `pos` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1971 | `SortedKeyList._delete` | `idx` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:1971 | `SortedKeyList._delete` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2030 | `SortedKeyList.irange` | `minimum` | `Optional[_T]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2030 | `SortedKeyList.irange` | `maximum` | `Optional[_T]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2030 | `SortedKeyList.irange` | `inclusive` | `tuple[bool, bool]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2030 | `SortedKeyList.irange` | `reverse` | `bool` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2030 | `SortedKeyList.irange` | `return` | `Iterator[_T]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2072 | `SortedKeyList.irange_key` | `min_key` | `Optional[Any]` | &#95;OrderT &#124; None | open |
| src/sortedcontainers/sortedlist.py:2072 | `SortedKeyList.irange_key` | `max_key` | `Optional[Any]` | &#95;OrderT &#124; None | open |
| src/sortedcontainers/sortedlist.py:2072 | `SortedKeyList.irange_key` | `inclusive` | `tuple[bool, bool]` | `tuple[bool, bool]` | same |
| src/sortedcontainers/sortedlist.py:2072 | `SortedKeyList.irange_key` | `reverse` | `bool` | `bool` | same |
| src/sortedcontainers/sortedlist.py:2072 | `SortedKeyList.irange_key` | `return` | `Iterator[_T]` | `Iterator[_T]` | open |
| src/sortedcontainers/sortedlist.py:2162 | `SortedKeyList.bisect_left` | `value` | `_T` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2162 | `SortedKeyList.bisect_left` | `return` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2183 | `SortedKeyList.bisect_right` | `value` | `_T` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2183 | `SortedKeyList.bisect_right` | `return` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2206 | `SortedKeyList.bisect_key_left` | `key` | `Any` | `_OrderT` | open |
| src/sortedcontainers/sortedlist.py:2206 | `SortedKeyList.bisect_key_left` | `return` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:2241 | `SortedKeyList.bisect_key_right` | `key` | `Any` | `_OrderT` | open |
| src/sortedcontainers/sortedlist.py:2241 | `SortedKeyList.bisect_key_right` | `return` | `int` | `int` | same |
| src/sortedcontainers/sortedlist.py:2277 | `SortedKeyList.count` | `value` | `Any` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2277 | `SortedKeyList.count` | `return` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2322 | `SortedKeyList.copy` | `return` | `SortedKeyList` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2334 | `SortedKeyList.index` | `value` | `_T` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2334 | `SortedKeyList.index` | `start` | `Optional[int]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2334 | `SortedKeyList.index` | `stop` | `Optional[int]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2334 | `SortedKeyList.index` | `return` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2418 | `SortedKeyList.__add__` | `other` | `Iterable[_T]` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2418 | `SortedKeyList.__add__` | `return` | `SortedKeyList` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2443 | `SortedKeyList.__mul__` | `num` | `int` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2443 | `SortedKeyList.__mul__` | `return` | `SortedKeyList` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2462 | `SortedKeyList.__reduce__` | `return` | `tuple` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2467 | `SortedKeyList.__repr__` | `return` | `str` | `—` | missing |
| src/sortedcontainers/sortedlist.py:2478 | `SortedKeyList._check` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedset.py:105 | `SortedSet.__init__` | `iterable` | `Optional[Iterable[_T]]` | `—` | missing |
| src/sortedcontainers/sortedset.py:105 | `SortedSet.__init__` | `key` | `Optional[Callable[[_T], Any]]` | `—` | missing |
| src/sortedcontainers/sortedset.py:105 | `SortedSet.__init__` | `return` | `None` | `—` | missing |
| src/sortedcontainers/sortedset.py:168 | `SortedSet._fromset` | `cls` | `type[_SortedSetT]` | `—` | missing |
| src/sortedcontainers/sortedset.py:168 | `SortedSet._fromset` | `values` | `set[_T]` | `—` | missing |
| src/sortedcontainers/sortedset.py:168 | `SortedSet._fromset` | `key` | `Optional[Callable[[_T], Any]]` | `—` | missing |
| src/sortedcontainers/sortedset.py:168 | `SortedSet._fromset` | `return` | `_SortedSetT` | `—` | missing |
| src/sortedcontainers/sortedset.py:180 | `SortedSet.key` | `return` | `Optional[Callable[[Any], Any]]` | KeyFunc&#91;_T, Any&#93; &#124; None | open |
| src/sortedcontainers/sortedset.py:188 | `SortedSet.__contains__` | `value` | `object` | `_T` | open |
| src/sortedcontainers/sortedset.py:188 | `SortedSet.__contains__` | `return` | `bool` | `bool` | same |
| src/sortedcontainers/sortedset.py:205 | `SortedSet.__getitem__` | `index` | int &#124; slice | `—` | open |
| src/sortedcontainers/sortedset.py:205 | `SortedSet.__getitem__` | `return` | `Any` | `—` | open |
| src/sortedcontainers/sortedset.py:229 | `SortedSet.__delitem__` | `index` | int &#124; slice | int &#124; slice | open |
| src/sortedcontainers/sortedset.py:229 | `SortedSet.__delitem__` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedset.py:260 | `SortedSet.__make_cmp` | `set_op` | `Any` | `—` | missing |
| src/sortedcontainers/sortedset.py:260 | `SortedSet.__make_cmp` | `symbol` | `str` | `—` | missing |
| src/sortedcontainers/sortedset.py:260 | `SortedSet.__make_cmp` | `doc` | `str` | `—` | missing |
| src/sortedcontainers/sortedset.py:260 | `SortedSet.__make_cmp` | `return` | `Callable[[Any, Any], bool]` | `—` | missing |
| src/sortedcontainers/sortedset.py:298 | `SortedSet.__len__` | `return` | `int` | `int` | same |
| src/sortedcontainers/sortedset.py:308 | `SortedSet.__iter__` | `return` | `Iterator[_T]` | `Iterator[_T]` | open |
| src/sortedcontainers/sortedset.py:319 | `SortedSet.__reversed__` | `return` | `Iterator[_T]` | `Iterator[_T]` | open |
| src/sortedcontainers/sortedset.py:330 | `SortedSet.add` | `value` | `_T` | `_T` | open |
| src/sortedcontainers/sortedset.py:330 | `SortedSet.add` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedset.py:352 | `SortedSet.clear` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedset.py:361 | `SortedSet.copy` | `return` | `SortedSet` | `Self` | wider |
| src/sortedcontainers/sortedset.py:373 | `SortedSet.count` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedset.py:373 | `SortedSet.count` | `return` | `int` | `int` | same |
| src/sortedcontainers/sortedset.py:388 | `SortedSet.discard` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedset.py:388 | `SortedSet.discard` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedset.py:411 | `SortedSet.pop` | `index` | `int` | `int` | same |
| src/sortedcontainers/sortedset.py:411 | `SortedSet.pop` | `return` | `Any` | `_T` | open |
| src/sortedcontainers/sortedset.py:439 | `SortedSet.remove` | `value` | `Any` | `_T` | open |
| src/sortedcontainers/sortedset.py:439 | `SortedSet.remove` | `return` | `None` | `None` | same |
| src/sortedcontainers/sortedset.py:462 | `SortedSet.difference` | `iterables` | `Iterable[_T]` | `Iterable[Any]` | open |
| src/sortedcontainers/sortedset.py:462 | `SortedSet.difference` | `return` | `SortedSet` | `Self` | wider |
| src/sortedcontainers/sortedset.py:485 | `SortedSet.difference_update` | `iterables` | `Iterable[_T]` | `Iterable[Any]` | open |
| src/sortedcontainers/sortedset.py:485 | `SortedSet.difference_update` | `return` | `SortedSet` | `Self` | wider |
| src/sortedcontainers/sortedset.py:516 | `SortedSet.intersection` | `iterables` | `Iterable[_T]` | `Iterable[Any]` | open |
| src/sortedcontainers/sortedset.py:516 | `SortedSet.intersection` | `return` | `SortedSet` | `Self` | wider |
| src/sortedcontainers/sortedset.py:540 | `SortedSet.intersection_update` | `iterables` | `Iterable[_T]` | `Iterable[Any]` | open |
| src/sortedcontainers/sortedset.py:540 | `SortedSet.intersection_update` | `return` | `SortedSet` | `Self` | wider |
| src/sortedcontainers/sortedset.py:567 | `SortedSet.symmetric_difference` | `other` | `Iterable[Any]` | `Iterable[_T]` | open |
| src/sortedcontainers/sortedset.py:567 | `SortedSet.symmetric_difference` | `return` | `SortedSet` | `Self` | wider |
| src/sortedcontainers/sortedset.py:591 | `SortedSet.symmetric_difference_update` | `other` | `Iterable[_T]` | `Iterable[_T]` | open |
| src/sortedcontainers/sortedset.py:591 | `SortedSet.symmetric_difference_update` | `return` | `SortedSet` | `Self` | wider |
| src/sortedcontainers/sortedset.py:619 | `SortedSet.union` | `iterables` | `Iterable[Any]` | `Iterable[_T]` | open |
| src/sortedcontainers/sortedset.py:619 | `SortedSet.union` | `return` | `SortedSet` | `Self` | wider |
| src/sortedcontainers/sortedset.py:639 | `SortedSet.update` | `iterables` | `Iterable[_T]` | `Iterable[_T]` | open |
| src/sortedcontainers/sortedset.py:639 | `SortedSet.update` | `return` | `SortedSet` | `Self` | wider |
| src/sortedcontainers/sortedset.py:672 | `SortedSet.__reduce__` | `return` | `tuple[type[SortedSet], tuple[set[Any], Optional[Callable[[Any], Any]]]]` | `tuple[type[SortedSet[_T]], AbstractSet[_T], Callable[[_T], Any]]` | different |
| src/sortedcontainers/sortedset.py:682 | `SortedSet.__repr__` | `return` | `str` | `—` | missing |
| src/sortedcontainers/sortedset.py:695 | `SortedSet._check` | `return` | `None` | `—` | missing |

## boltons

- Hinted: 3 before, 98 added, 0 already done on the base, 101 after; 797 left.
- Merged: 36 · Waiting: 3
- Tokens used: 765359
- Opening survey [computed later](survey-boltons.json) by the Witness at cbb0dd40 (first claim).
- Input tokens: 5412574
- Cached input tokens: 4787200
- Output tokens: 139985

### A second opinion: [types-boltons 26.2.0.20261218](second-opinion/boltons.json)
| File | Function | Place | Ours | Theirs | Verdict |
| --- | --- | --- | --- | --- | --- |
| boltons/cacheutils.py:89 | `RLock.__enter__` | `return` | `None` | `—` | missing |
| boltons/cacheutils.py:92 | `RLock.__exit__` | `exctype` | `Optional[Type[BaseException]]` | `—` | missing |
| boltons/cacheutils.py:92 | `RLock.__exit__` | `excinst` | `Optional[BaseException]` | `—` | missing |
| boltons/cacheutils.py:92 | `RLock.__exit__` | `exctb` | `Optional[TracebackType]` | `—` | missing |
| boltons/cacheutils.py:92 | `RLock.__exit__` | `return` | `None` | `—` | missing |
| boltons/cacheutils.py:132 | `LRI.__init__` | `max_size` | `int` | `int` | same |
| boltons/cacheutils.py:132 | `LRI.__init__` | `values` | `Optional[Iterable[Any]]` | `—` | open |
| boltons/cacheutils.py:132 | `LRI.__init__` | `on_miss` | `Optional[Callable[[Any], Any]]` | Callable&#91;&#91;_KT&#93;, &#95;VT&#93; &#124; None | open |
| boltons/cacheutils.py:132 | `LRI.__init__` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:159 | `LRI._init_ll` | `return` | `None` | `—` | missing |
| boltons/cacheutils.py:167 | `LRI._print_ll` | `return` | `None` | `—` | missing |
| boltons/cacheutils.py:174 | `LRI._get_flattened_ll` | `return` | `List[Tuple[Any, Any]]` | `—` | missing |
| boltons/cacheutils.py:184 | `LRI._get_link_and_move_to_front_of_ll` | `key` | `Any` | `—` | missing |
| boltons/cacheutils.py:184 | `LRI._get_link_and_move_to_front_of_ll` | `return` | `List[Any]` | `—` | missing |
| boltons/cacheutils.py:202 | `LRI._set_key_and_add_to_front_of_ll` | `key` | `Any` | `—` | missing |
| boltons/cacheutils.py:202 | `LRI._set_key_and_add_to_front_of_ll` | `value` | `Any` | `—` | missing |
| boltons/cacheutils.py:202 | `LRI._set_key_and_add_to_front_of_ll` | `return` | `None` | `—` | missing |
| boltons/cacheutils.py:211 | `LRI._set_key_and_evict_last_in_ll` | `key` | `Any` | `—` | missing |
| boltons/cacheutils.py:211 | `LRI._set_key_and_evict_last_in_ll` | `value` | `Any` | `—` | missing |
| boltons/cacheutils.py:211 | `LRI._set_key_and_evict_last_in_ll` | `return` | `Any` | `—` | missing |
| boltons/cacheutils.py:229 | `LRI._remove_from_ll` | `key` | `Any` | `—` | missing |
| boltons/cacheutils.py:229 | `LRI._remove_from_ll` | `return` | `None` | `—` | missing |
| boltons/cacheutils.py:236 | `LRI.__setitem__` | `key` | `Any` | `_KT` | open |
| boltons/cacheutils.py:236 | `LRI.__setitem__` | `value` | `Any` | `_VT` | open |
| boltons/cacheutils.py:236 | `LRI.__setitem__` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:251 | `LRI.__getitem__` | `key` | `Any` | `_KT` | open |
| boltons/cacheutils.py:251 | `LRI.__getitem__` | `return` | `Any` | `_VT` | open |
| boltons/cacheutils.py:265 | `LRI.get` | `key` | `Any` | `—` | open |
| boltons/cacheutils.py:265 | `LRI.get` | `default` | `Optional[_T]` | `—` | open |
| boltons/cacheutils.py:265 | `LRI.get` | `return` | `Any` | `—` | open |
| boltons/cacheutils.py:272 | `LRI.__delitem__` | `key` | `Any` | `_KT` | open |
| boltons/cacheutils.py:272 | `LRI.__delitem__` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:301 | `LRI.copy` | `return` | `LRI` | `Self` | wider |
| boltons/cacheutils.py:307 | `LRI.setdefault` | `key` | `Any` | `—` | open |
| boltons/cacheutils.py:307 | `LRI.setdefault` | `default` | `Any` | `—` | open |
| boltons/cacheutils.py:307 | `LRI.setdefault` | `return` | `Any` | `—` | open |
| boltons/cacheutils.py:316 | `LRI.update` | `E` | `Any` | SupportsKeysAndGetItem&#91;_KT, &#95;VT&#93; &#124; Iterable&#91;tuple&#91;_KT, &#95;VT&#93;&#93; | open |
| boltons/cacheutils.py:316 | `LRI.update` | `F` | `Any` | `_VT` | open |
| boltons/cacheutils.py:316 | `LRI.update` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:331 | `LRI.__ior__` | `other` | `object` | `—` | missing |
| boltons/cacheutils.py:331 | `LRI.__ior__` | `return` | `LRI` | `—` | missing |
| boltons/cacheutils.py:335 | `LRI.__eq__` | `other` | `object` | `—` | missing |
| boltons/cacheutils.py:335 | `LRI.__eq__` | `return` | `bool` | `—` | missing |
| boltons/cacheutils.py:339 | `LRI.__repr__` | `return` | `str` | `—` | missing |
| boltons/cacheutils.py:380 | `LRU.__getitem__` | `key` | `Hashable` | `_KT` | open |
| boltons/cacheutils.py:380 | `LRU.__getitem__` | `return` | `Any` | `_VT` | open |
| boltons/cacheutils.py:404 | `_HashedKey.__init__` | `key` | `Any` | `—` | missing |
| boltons/cacheutils.py:404 | `_HashedKey.__init__` | `return` | `None` | `—` | missing |
| boltons/cacheutils.py:408 | `_HashedKey.__hash__` | `return` | `int` | `—` | missing |
| boltons/cacheutils.py:411 | `_HashedKey.__repr__` | `return` | `str` | `—` | missing |
| boltons/cacheutils.py:415 | `make_cache_key` | `args` | `Iterable[Any]` | `Iterable[Hashable]` | gave_up |
| boltons/cacheutils.py:415 | `make_cache_key` | `kwargs` | `Dict[str, Any]` | `SupportsItems[Hashable, Hashable]` | gave_up |
| boltons/cacheutils.py:415 | `make_cache_key` | `typed` | `bool` | `bool` | same |
| boltons/cacheutils.py:415 | `make_cache_key` | `kwarg_mark` | `object` | `object` | same |
| boltons/cacheutils.py:415 | `make_cache_key` | `fasttypes` | `frozenset` | `frozenset[type]` | different |
| boltons/cacheutils.py:415 | `make_cache_key` | `return` | `Any` | `—` | open |
| boltons/cacheutils.py:459 | `CachedFunction.__init__` | `func` | `Callable[..., Any]` | `—` | open |
| boltons/cacheutils.py:459 | `CachedFunction.__init__` | `cache` | `Any` | Mapping&#91;Any, Any&#93; &#124; Callable&#91;..., Incomplete&#93; | open |
| boltons/cacheutils.py:459 | `CachedFunction.__init__` | `scoped` | `bool` | `bool` | same |
| boltons/cacheutils.py:459 | `CachedFunction.__init__` | `typed` | `bool` | `bool` | same |
| boltons/cacheutils.py:459 | `CachedFunction.__init__` | `key` | `Optional[Callable[..., Any]]` | Callable&#91;..., Incomplete&#93; &#124; None | open |
| boltons/cacheutils.py:459 | `CachedFunction.__init__` | `return` | `None` | `—` | open |
| boltons/cacheutils.py:478 | `CachedFunction.__call__` | `args` | `Any` | `—` | open |
| boltons/cacheutils.py:478 | `CachedFunction.__call__` | `kwargs` | `Any` | `—` | open |
| boltons/cacheutils.py:478 | `CachedFunction.__call__` | `return` | `Any` | `—` | open |
| boltons/cacheutils.py:488 | `CachedFunction.__repr__` | `return` | `str` | `—` | missing |
| boltons/cacheutils.py:500 | `CachedMethod.__init__` | `func` | `Callable[..., Any]` | `—` | open |
| boltons/cacheutils.py:500 | `CachedMethod.__init__` | `cache` | `Any` | Mapping&#91;Any, Any&#93; &#124; Callable&#91;..., Incomplete&#93; | open |
| boltons/cacheutils.py:500 | `CachedMethod.__init__` | `scoped` | `bool` | `bool` | same |
| boltons/cacheutils.py:500 | `CachedMethod.__init__` | `typed` | `bool` | `bool` | same |
| boltons/cacheutils.py:500 | `CachedMethod.__init__` | `key` | `Optional[Callable[..., Any]]` | Callable&#91;..., Incomplete&#93; &#124; None | open |
| boltons/cacheutils.py:500 | `CachedMethod.__init__` | `return` | `None` | `—` | open |
| boltons/cacheutils.py:515 | CachedMethod.__init__.&lt;locals&gt;._get_cache | `obj` | `Any` | `—` | missing |
| boltons/cacheutils.py:515 | CachedMethod.__init__.&lt;locals&gt;._get_cache | `return` | `Any` | `—` | missing |
| boltons/cacheutils.py:523 | `CachedMethod.__get__` | `obj` | `Any` | `—` | open |
| boltons/cacheutils.py:523 | `CachedMethod.__get__` | `objtype` | `Optional[Type[Any]]` | `—` | open |
| boltons/cacheutils.py:523 | `CachedMethod.__get__` | `return` | `CachedMethod` | `—` | open |
| boltons/cacheutils.py:532 | `CachedMethod.__call__` | `args` | `Any` | `—` | open |
| boltons/cacheutils.py:532 | `CachedMethod.__call__` | `kwargs` | `Any` | `—` | open |
| boltons/cacheutils.py:532 | `CachedMethod.__call__` | `return` | `Any` | `—` | open |
| boltons/cacheutils.py:546 | `CachedMethod.__repr__` | `return` | `str` | `—` | missing |
| boltons/cacheutils.py:555 | `cached` | `cache` | `Any` | Mapping&#91;Any, Any&#93; &#124; Callable&#91;..., Incomplete&#93; | open |
| boltons/cacheutils.py:555 | `cached` | `scoped` | `bool` | `bool` | same |
| boltons/cacheutils.py:555 | `cached` | `typed` | `bool` | `bool` | same |
| boltons/cacheutils.py:555 | `cached` | `key` | `Optional[Callable[..., Any]]` | Callable&#91;..., Incomplete&#93; &#124; None | open |
| boltons/cacheutils.py:555 | `cached` | `return` | `Callable[[Callable[..., _T]], Callable[..., _T]]` | `—` | open |
| boltons/cacheutils.py:595 | `cachedmethod` | `cache` | `Any` | Mapping&#91;Any, Any&#93; &#124; Callable&#91;..., Incomplete&#93; | open |
| boltons/cacheutils.py:595 | `cachedmethod` | `scoped` | `bool` | `bool` | same |
| boltons/cacheutils.py:595 | `cachedmethod` | `typed` | `bool` | `bool` | same |
| boltons/cacheutils.py:595 | `cachedmethod` | `key` | `Optional[Callable[..., Any]]` | Callable&#91;..., Incomplete&#93; &#124; None | open |
| boltons/cacheutils.py:595 | `cachedmethod` | `return` | `Callable[[Callable[..., _T]], Callable[..., _T]]` | `—` | open |
| boltons/cacheutils.py:649 | `cachedproperty.__init__` | `func` | `Callable[[Any], _T]` | `Callable[[_KT], _VT]` | open |
| boltons/cacheutils.py:649 | `cachedproperty.__init__` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:654 | `cachedproperty.__get__` | `obj` | `Any` | `—` | open |
| boltons/cacheutils.py:654 | `cachedproperty.__get__` | `objtype` | `Optional[Type[Any]]` | `—` | open |
| boltons/cacheutils.py:654 | `cachedproperty.__get__` | `return` | `Union[Any, cachedproperty]` | `—` | open |
| boltons/cacheutils.py:660 | `cachedproperty.__repr__` | `return` | `str` | `—` | missing |
| boltons/cacheutils.py:709 | `ThresholdCounter.__init__` | `threshold` | `float` | `FloatInt` | different |
| boltons/cacheutils.py:709 | `ThresholdCounter.__init__` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:721 | `ThresholdCounter.threshold` | `return` | `float` | `float` | same |
| boltons/cacheutils.py:724 | `ThresholdCounter.add` | `key` | `Hashable` | `_T` | open |
| boltons/cacheutils.py:724 | `ThresholdCounter.add` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:742 | `ThresholdCounter.elements` | `return` | `Iterator[Hashable]` | `Iterator[_T]` | open |
| boltons/cacheutils.py:749 | `ThresholdCounter.most_common` | `n` | `Optional[int]` | int &#124; None | same |
| boltons/cacheutils.py:749 | `ThresholdCounter.most_common` | `return` | `List[Tuple[Hashable, int]]` | `list[tuple[_T, int]]` | open |
| boltons/cacheutils.py:760 | `ThresholdCounter.get_common_count` | `return` | `int` | `int` | same |
| boltons/cacheutils.py:786 | `ThresholdCounter.__len__` | `return` | `int` | `int` | same |
| boltons/cacheutils.py:789 | `ThresholdCounter.__contains__` | `key` | `Hashable` | `_T` | open |
| boltons/cacheutils.py:789 | `ThresholdCounter.__contains__` | `return` | `bool` | `bool` | same |
| boltons/cacheutils.py:792 | `ThresholdCounter.iterkeys` | `return` | `Iterator[Hashable]` | `Iterator[_T]` | open |
| boltons/cacheutils.py:795 | `ThresholdCounter.keys` | `return` | `List[Hashable]` | `list[_T]` | open |
| boltons/cacheutils.py:798 | `ThresholdCounter.itervalues` | `return` | `Iterator[int]` | `Generator[int]` | wider |
| boltons/cacheutils.py:803 | `ThresholdCounter.values` | `return` | `List[int]` | `list[int]` | same |
| boltons/cacheutils.py:806 | `ThresholdCounter.iteritems` | `return` | `Iterator[Tuple[Hashable, int]]` | `Generator[tuple[_T, int]]` | open |
| boltons/cacheutils.py:811 | `ThresholdCounter.items` | `return` | `List[Tuple[Hashable, int]]` | `list[tuple[_T, int]]` | open |
| boltons/cacheutils.py:814 | `ThresholdCounter.get` | `key` | `Hashable` | `_T` | open |
| boltons/cacheutils.py:814 | `ThresholdCounter.get` | `default` | `Optional[int]` | `int` | wider |
| boltons/cacheutils.py:814 | `ThresholdCounter.get` | `return` | `Optional[int]` | `int` | wider |
| boltons/cacheutils.py:821 | `ThresholdCounter.update` | `iterable` | `Any` | Iterable&#91;_T&#93; &#124; Mapping&#91;_T, int&#93; | open |
| boltons/cacheutils.py:821 | `ThresholdCounter.update` | `kwargs` | `int` | Iterable&#91;_T&#93; &#124; Mapping&#91;_T, int&#93; | different |
| boltons/cacheutils.py:821 | `ThresholdCounter.update` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:850 | `MinIDMap.__init__` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:855 | `MinIDMap.get` | `a` | `Hashable` | `_T` | open |
| boltons/cacheutils.py:855 | `MinIDMap.get` | `return` | `int` | `int` | same |
| boltons/cacheutils.py:870 | `MinIDMap.drop` | `a` | `Hashable` | `_T` | open |
| boltons/cacheutils.py:870 | `MinIDMap.drop` | `return` | `None` | `None` | same |
| boltons/cacheutils.py:876 | `MinIDMap._clean` | `ref` | `weakref.ReferenceType` | `—` | missing |
| boltons/cacheutils.py:876 | `MinIDMap._clean` | `return` | `None` | `—` | missing |
| boltons/cacheutils.py:881 | `MinIDMap.__contains__` | `a` | `Hashable` | `_T` | open |
| boltons/cacheutils.py:881 | `MinIDMap.__contains__` | `return` | `bool` | `bool` | same |
| boltons/cacheutils.py:884 | `MinIDMap.__iter__` | `return` | `Iterator[Hashable]` | `Iterator[_T]` | open |
| boltons/cacheutils.py:887 | `MinIDMap.__len__` | `return` | `int` | `int` | same |
| boltons/cacheutils.py:890 | `MinIDMap.iteritems` | `return` | `Iterator[Tuple[Hashable, int]]` | `Iterator[tuple[_T, int]]` | open |
| boltons/dictutils.py:169 | `OrderedMultiDict.__new__` | `a` | `Any` | `—` | missing |
| boltons/dictutils.py:169 | `OrderedMultiDict.__new__` | `kw` | `Any` | `—` | missing |
| boltons/dictutils.py:169 | `OrderedMultiDict.__new__` | `return` | `OrderedMultiDict` | `—` | missing |
| boltons/dictutils.py:174 | `OrderedMultiDict.__init__` | `args` | `Any` | `—` | missing |
| boltons/dictutils.py:174 | `OrderedMultiDict.__init__` | `kwargs` | `Any` | `—` | missing |
| boltons/dictutils.py:174 | `OrderedMultiDict.__init__` | `return` | `None` | `—` | missing |
| boltons/dictutils.py:185 | `OrderedMultiDict.__getstate__` | `return` | `List[Tuple[Any, Any]]` | `—` | missing |
| boltons/dictutils.py:188 | `OrderedMultiDict.__setstate__` | `state` | `List[Tuple[Any, Any]]` | `—` | missing |
| boltons/dictutils.py:188 | `OrderedMultiDict.__setstate__` | `return` | `None` | `—` | missing |
| boltons/dictutils.py:192 | `OrderedMultiDict.__reduce__` | `return` | `Tuple[type, Tuple[()], List[Tuple[Any, Any]]]` | `tuple[type[Self], tuple[()], list[tuple[_KT, _VT]]]` | open |
| boltons/dictutils.py:209 | `OrderedMultiDict._insert` | `k` | `Any` | `—` | missing |
| boltons/dictutils.py:209 | `OrderedMultiDict._insert` | `v` | `Any` | `—` | missing |
| boltons/dictutils.py:209 | `OrderedMultiDict._insert` | `return` | `None` | `—` | missing |
| boltons/dictutils.py:217 | `OrderedMultiDict.add` | `k` | `Any` | `_KT` | open |
| boltons/dictutils.py:217 | `OrderedMultiDict.add` | `v` | `Any` | `_VT` | open |
| boltons/dictutils.py:217 | `OrderedMultiDict.add` | `return` | `None` | `None` | same |
| boltons/dictutils.py:225 | `OrderedMultiDict.addlist` | `k` | `Any` | `_KT` | open |
| boltons/dictutils.py:225 | `OrderedMultiDict.addlist` | `v` | `Iterable[Any]` | `Iterable[_VT]` | open |
| boltons/dictutils.py:225 | `OrderedMultiDict.addlist` | `return` | `None` | `None` | same |
| boltons/dictutils.py:248 | `OrderedMultiDict.get` | `k` | `Any` | `—` | open |
| boltons/dictutils.py:248 | `OrderedMultiDict.get` | `default` | `Any` | `—` | open |
| boltons/dictutils.py:248 | `OrderedMultiDict.get` | `return` | `Any` | `—` | open |
| boltons/dictutils.py:257 | `OrderedMultiDict.getlist` | `k` | `Any` | `—` | open |
| boltons/dictutils.py:257 | `OrderedMultiDict.getlist` | `default` | `Any` | `—` | open |
| boltons/dictutils.py:257 | `OrderedMultiDict.getlist` | `return` | `Any` | `—` | open |
| boltons/dictutils.py:270 | `OrderedMultiDict.clear` | `return` | `None` | `None` | same |
| boltons/dictutils.py:275 | `OrderedMultiDict.setdefault` | `k` | `Any` | `—` | open |
| boltons/dictutils.py:275 | `OrderedMultiDict.setdefault` | `default` | `Any` | `—` | open |
| boltons/dictutils.py:275 | `OrderedMultiDict.setdefault` | `return` | `Any` | `—` | open |
| boltons/dictutils.py:285 | `OrderedMultiDict.copy` | `return` | `OrderedMultiDict` | `Self` | wider |
| boltons/dictutils.py:290 | `OrderedMultiDict.fromkeys` | `cls` | `Type[_OMDT]` | `—` | open |
| boltons/dictutils.py:290 | `OrderedMultiDict.fromkeys` | `keys` | `Iterable[Any]` | `—` | open |
| boltons/dictutils.py:290 | `OrderedMultiDict.fromkeys` | `default` | `Any` | `—` | open |
| boltons/dictutils.py:290 | `OrderedMultiDict.fromkeys` | `return` | `_OMDT` | `—` | open |
| boltons/dictutils.py:296 | `OrderedMultiDict.update` | `E` | `Any` | SupportsKeysAndGetItem&#91;_KT, &#95;VT&#93; &#124; Iterable&#91;tuple&#91;_KT, &#95;VT&#93;&#93; | open |
| boltons/dictutils.py:296 | `OrderedMultiDict.update` | `F` | `Any` | `—` | open |
| boltons/dictutils.py:296 | `OrderedMultiDict.update` | `return` | `None` | `None` | same |
| boltons/dictutils.py:327 | `OrderedMultiDict.update_extend` | `E` | `Any` | SupportsKeysAndGetItem&#91;_KT, &#95;VT&#93; &#124; Iterable&#91;tuple&#91;_KT, &#95;VT&#93;&#93; | open |
| boltons/dictutils.py:327 | `OrderedMultiDict.update_extend` | `F` | `Any` | `—` | open |
| boltons/dictutils.py:327 | `OrderedMultiDict.update_extend` | `return` | `None` | `None` | same |
| boltons/dictutils.py:346 | `OrderedMultiDict.__setitem__` | `k` | `Any` | `—` | missing |
| boltons/dictutils.py:346 | `OrderedMultiDict.__setitem__` | `v` | `Any` | `—` | missing |
| boltons/dictutils.py:346 | `OrderedMultiDict.__setitem__` | `return` | `None` | `—` | missing |
| boltons/dictutils.py:352 | `OrderedMultiDict.__getitem__` | `k` | `Any` | `—` | missing |
| boltons/dictutils.py:352 | `OrderedMultiDict.__getitem__` | `return` | `Any` | `—` | missing |
| boltons/dictutils.py:355 | `OrderedMultiDict.__delitem__` | `k` | `Any` | `—` | missing |
| boltons/dictutils.py:355 | `OrderedMultiDict.__delitem__` | `return` | `None` | `—` | missing |
| boltons/dictutils.py:359 | `OrderedMultiDict.__eq__` | `other` | `Any` | `—` | missing |
| boltons/dictutils.py:359 | `OrderedMultiDict.__eq__` | `return` | `bool` | `—` | missing |
| boltons/dictutils.py:388 | `OrderedMultiDict.__ne__` | `other` | `object` | `—` | missing |
| boltons/dictutils.py:388 | `OrderedMultiDict.__ne__` | `return` | `bool` | `—` | missing |
| boltons/dictutils.py:391 | `OrderedMultiDict.__ior__` | `self` | `_OMDT` | `—` | missing |
| boltons/dictutils.py:391 | `OrderedMultiDict.__ior__` | `return` | `_OMDT` | `—` | missing |
| boltons/dictutils.py:395 | `OrderedMultiDict.pop` | `k` | `Any` | `—` | open |
| boltons/dictutils.py:395 | `OrderedMultiDict.pop` | `default` | `Any` | `—` | open |
| boltons/dictutils.py:395 | `OrderedMultiDict.pop` | `return` | `Any` | `—` | open |
| boltons/dictutils.py:407 | `OrderedMultiDict.popall` | `k` | `Any` | `—` | open |
| boltons/dictutils.py:407 | `OrderedMultiDict.popall` | `default` | `Any` | `—` | open |
| boltons/dictutils.py:407 | `OrderedMultiDict.popall` | `return` | `Any` | `—` | open |
| boltons/dictutils.py:419 | `OrderedMultiDict.poplast` | `k` | `Any` | `—` | open |
| boltons/dictutils.py:419 | `OrderedMultiDict.poplast` | `default` | `Any` | `—` | open |
| boltons/dictutils.py:419 | `OrderedMultiDict.poplast` | `return` | `Any` | `—` | open |
| boltons/dictutils.py:445 | `OrderedMultiDict._remove` | `k` | `Any` | `—` | missing |
| boltons/dictutils.py:445 | `OrderedMultiDict._remove` | `return` | `None` | `—` | missing |
| boltons/dictutils.py:452 | `OrderedMultiDict._remove_all` | `k` | `Any` | `—` | missing |
| boltons/dictutils.py:452 | `OrderedMultiDict._remove_all` | `return` | `None` | `—` | missing |
| boltons/dictutils.py:459 | `OrderedMultiDict.iteritems` | `multi` | `bool` | `bool` | same |
| boltons/dictutils.py:459 | `OrderedMultiDict.iteritems` | `return` | `Iterator[Tuple[Any, Any]]` | `Generator[tuple[_KT, _VT]]` | open |
| boltons/dictutils.py:474 | `OrderedMultiDict.iterkeys` | `multi` | `bool` | `bool` | same |
| boltons/dictutils.py:474 | `OrderedMultiDict.iterkeys` | `return` | `Iterator[Any]` | `Generator[_KT]` | open |
| boltons/dictutils.py:496 | `OrderedMultiDict.itervalues` | `multi` | `bool` | `bool` | same |
| boltons/dictutils.py:496 | `OrderedMultiDict.itervalues` | `return` | `Iterator[Any]` | `Generator[_VT]` | open |
| boltons/dictutils.py:505 | `OrderedMultiDict.todict` | `multi` | `bool` | `—` | open |
| boltons/dictutils.py:505 | `OrderedMultiDict.todict` | `return` | `dict[Any, Any]` | `—` | open |
| boltons/dictutils.py:518 | `OrderedMultiDict.sorted` | `key` | `Optional[Callable[[Tuple[Any, Any]], Any]]` | Callable&#91;&#91;tuple&#91;_KT, &#95;VT&#93;&#93;, SupportsRichComparison&#93; &#124; None | open |
| boltons/dictutils.py:518 | `OrderedMultiDict.sorted` | `reverse` | `bool` | `bool` | same |
| boltons/dictutils.py:518 | `OrderedMultiDict.sorted` | `return` | `OrderedMultiDict` | `Self` | wider |
| boltons/dictutils.py:543 | `OrderedMultiDict.sortedvalues` | `key` | `Optional[Callable[[Any], Any]]` | Callable&#91;&#91;_VT&#93;, SupportsRichComparison&#93; &#124; None | open |
| boltons/dictutils.py:543 | `OrderedMultiDict.sortedvalues` | `reverse` | `bool` | `bool` | same |
| boltons/dictutils.py:543 | `OrderedMultiDict.sortedvalues` | `return` | `OrderedMultiDict` | `Self` | wider |
| boltons/dictutils.py:585 | `OrderedMultiDict.inverted` | `return` | `OrderedMultiDict` | `OrderedMultiDict[_VT, _KT]` | open |
| boltons/dictutils.py:602 | `OrderedMultiDict.counts` | `return` | `OrderedMultiDict` | `OrderedMultiDict[_KT, int]` | open |
| boltons/dictutils.py:630 | `OrderedMultiDict.__iter__` | `return` | `Iterator[Any]` | `—` | missing |
| boltons/dictutils.py:633 | `OrderedMultiDict.__reversed__` | `return` | `Iterator[Any]` | `—` | missing |
| boltons/dictutils.py:647 | `OrderedMultiDict.__repr__` | `return` | `str` | `—` | missing |

## Night at a glance

- 18:01 sqlparse #15 merged
- 18:02 sqlparse #12 waiting for review
- 18:03 sqlparse #16 merged
- 18:04 sqlparse #17 merged
- 18:05 sqlparse #18 merged
- 18:06 sqlparse #19 merged
- 18:08 sqlparse #20 waiting for review
- 18:09 sqlparse #21 merged
- 18:10 sqlparse #22 merged
- 18:11 sqlparse #23 merged
- 18:12 sqlparse #24 merged
- 18:13 sqlparse #25 merged
- 18:14 sqlparse #26 merged
- 18:15 sqlparse #27 merged
- 18:16 sqlparse #28 merged
- 18:18 sqlparse #29 merged
- 18:19 sqlparse #30 merged
- 18:20 sqlparse #31 merged
- 18:21 sqlparse #32 waiting for review
- 18:22 sqlparse #33 merged
- 18:24 sqlparse #34 merged
- 18:26 sqlparse #35 waiting for review
- 18:27 sqlparse #36 merged
- 18:28 sqlparse #37 merged
- 18:29 sqlparse #38 merged
- 18:31 sqlparse #39 merged
- 18:32 sqlparse #40 merged
- 18:34 sqlparse #41 merged
- 18:35 sqlparse #42 merged
- 18:37 sqlparse #43 merged
- 18:38 sqlparse #44 merged
- 18:39 sqlparse #45 merged
- 18:41 sqlparse #46 merged
- 18:42 sqlparse #47 merged
- 18:44 sqlparse #48 merged
- 18:45 sqlparse #49 merged
- 18:45 sqlparse #50 merged
- 18:48 sqlparse #51 merged
- 18:52 sqlparse #52 merged
- 18:53 sqlparse #53 merged
- 18:56 sqlparse #54 merged
- 18:58 sqlparse #55 merged
- 18:59 sqlparse #56 merged
- 19:04 sqlparse #57 merged
- 19:21 sqlparse #58 merged
- 19:23 sqlparse #59 merged
- 19:27 sqlparse #60 merged
- 19:34 sqlparse #61 merged
- 19:36 sqlparse #62 merged
- 19:38 sqlparse #63 merged
- 19:40 sqlparse #64 merged
- 19:41 sqlparse #65 merged
- 19:42 toolz #2 merged
- 19:44 toolz #3 merged
- 19:52 toolz #4 merged
- 19:55 toolz #5 merged
- 19:57 toolz #6 waiting for review
- 19:58 toolz #7 merged
- 19:59 toolz #8 merged
- 20:01 toolz #9 merged
- 20:03 toolz #10 merged
- 20:04 toolz #11 merged
- 20:05 toolz #12 merged
- 20:05 toolz #13 merged
- 20:06 toolz #14 merged
- 20:09 toolz #15 merged
- 20:13 toolz #16 merged
- 20:15 toolz #17 merged
- 20:16 toolz #18 merged
- 20:17 toolz #19 merged
- 20:18 toolz #20 merged
- 20:19 toolz #21 merged
- 20:22 toolz #22 merged
- 20:23 cachetools #1 waiting for review
- 20:26 cachetools #2 merged
- 20:29 cachetools #3 merged
- 20:30 cachetools #4 merged
- 20:31 cachetools #5 merged
- 20:32 cachetools #6 merged
- 20:33 cachetools #7 merged
- 20:34 cachetools #8 merged
- 20:36 cachetools #9 merged
- 20:37 cachetools #10 merged
- 20:38 cachetools #11 merged
- 20:40 cachetools #12 merged
- 20:41 cachetools #13 merged
- 20:42 cachetools #14 merged
- 20:44 cachetools #15 merged
- 20:45 cachetools #16 merged
- 20:47 cachetools #17 merged
- 20:58 cachetools #18 merged
- 20:59 cachetools #19 merged
- 21:01 cachetools #20 merged
- 21:03 cachetools #21 merged
- 21:04 cachetools #22 merged
- 21:05 cachetools #23 merged
- 21:06 cachetools #24 merged
- 21:07 cachetools #25 merged
- 21:09 cachetools #26 merged
- 21:10 cachetools #27 merged
- 21:11 cachetools #28 merged
- 21:12 cachetools #29 merged
- 21:13 cachetools #30 merged
- 21:14 cachetools #31 merged
- 21:16 cachetools #32 merged
- 21:19 cachetools #33 merged
- 21:21 cachetools #34 merged
- 21:22 cachetools #35 merged
- 21:23 cachetools #36 merged
- 21:24 cachetools #37 merged
- 21:26 cachetools #38 merged
- 21:27 cachetools #39 merged
- 21:28 cachetools #40 merged
- 21:29 cachetools #41 merged
- 21:30 cachetools #42 merged
- 21:32 cachetools #43 merged
- 21:33 cachetools #44 merged
- 21:34 cachetools #45 merged
- 21:35 cachetools #46 merged
- 21:35 cachetools #47 merged
- 21:36 cachetools #48 merged
- 21:37 cachetools #49 merged
- 21:38 cachetools #50 merged
- 21:39 cachetools #51 merged
- 21:41 cachetools #52 merged
- 21:42 cachetools #53 merged
- 21:43 cachetools #54 merged
- 21:44 cachetools #55 merged
- 21:45 cachetools #56 merged
- 21:46 cachetools #57 merged
- 21:47 cachetools #58 merged
- 21:48 jmespath.py #1 merged
- 21:49 jmespath.py #2 merged
- 21:50 jmespath.py #3 merged
- 21:50 jmespath.py #4 merged
- 21:51 jmespath.py #5 merged
- 21:52 jmespath.py #6 merged
- 21:53 jmespath.py #7 merged
- 21:54 jmespath.py #8 merged
- 21:55 jmespath.py #9 merged
- 21:55 jmespath.py #10 merged
- 21:56 jmespath.py #11 merged
- 21:57 jmespath.py #12 merged
- 21:58 jmespath.py #13 merged
- 22:02 jmespath.py #14 waiting for review
- 22:03 jmespath.py #15 merged
- 22:04 jmespath.py #16 merged
- 22:06 jmespath.py #17 merged
- 22:07 jmespath.py #18 merged
- 22:07 jmespath.py #19 merged
- 22:08 jmespath.py #20 merged
- 22:09 jmespath.py #21 merged
- 22:11 jmespath.py #22 merged
- 22:12 jmespath.py #23 merged
- 22:13 jmespath.py #24 merged
- 22:13 jmespath.py #25 merged
- 22:14 jmespath.py #26 merged
- 22:15 jmespath.py #27 merged
- 22:16 jmespath.py #28 merged
- 22:17 jmespath.py #29 merged
- 22:18 jmespath.py #30 merged
- 22:19 jmespath.py #31 merged
- 22:20 jmespath.py #32 merged
- 22:22 jmespath.py #33 merged
- 22:23 jmespath.py #34 merged
- 22:24 jmespath.py #35 merged
- 22:26 jmespath.py #36 merged
- 22:27 jmespath.py #37 merged
- 22:28 jmespath.py #38 merged
- 22:30 jmespath.py #39 merged
- 22:31 jmespath.py #40 merged
- 22:32 jmespath.py #41 merged
- 22:33 jmespath.py #42 merged
- 22:33 jmespath.py #43 merged
- 22:34 jmespath.py #44 merged
- 22:35 jmespath.py #45 merged
- 22:36 jmespath.py #46 merged
- 22:37 jmespath.py #47 merged
- 22:38 jmespath.py #48 merged
- 22:39 jmespath.py #49 merged
- 22:40 jmespath.py #50 merged
- 22:41 jmespath.py #51 merged
- 22:44 python-sortedcontainers #1 merged
- 22:45 python-sortedcontainers #2 merged
- 22:46 python-sortedcontainers #3 merged
- 22:47 python-sortedcontainers #4 merged
- 22:48 python-sortedcontainers #5 merged
- 22:51 python-sortedcontainers #6 merged
- 22:53 python-sortedcontainers #7 merged
- 22:54 python-sortedcontainers #8 merged
- 22:56 python-sortedcontainers #9 merged
- 23:01 python-sortedcontainers #10 merged
- 23:02 python-sortedcontainers #11 merged
- 23:03 python-sortedcontainers #12 merged
- 23:05 python-sortedcontainers #13 merged
- 23:12 python-sortedcontainers #14 merged
- 23:14 python-sortedcontainers #15 merged
- 23:16 python-sortedcontainers #16 merged
- 23:18 python-sortedcontainers #17 merged
- 23:20 python-sortedcontainers #18 merged
- 23:21 python-sortedcontainers #19 merged
- 23:23 python-sortedcontainers #20 merged
- 23:26 python-sortedcontainers #21 merged
- 23:29 python-sortedcontainers #22 merged
- 23:30 python-sortedcontainers #23 merged
- 23:32 python-sortedcontainers #24 merged
- 23:34 python-sortedcontainers #25 merged
- 23:36 python-sortedcontainers #26 merged
- 23:38 python-sortedcontainers #27 merged
- 23:41 python-sortedcontainers #28 merged
- 23:45 python-sortedcontainers #29 merged
- 23:47 python-sortedcontainers #30 merged
- 23:49 python-sortedcontainers #31 merged
- 23:51 python-sortedcontainers #32 merged
- 23:53 python-sortedcontainers #33 merged
- 23:55 python-sortedcontainers #34 merged
- 23:58 python-sortedcontainers #35 merged
- 00:01 python-sortedcontainers #36 merged
- 00:02 python-sortedcontainers #37 merged
- 00:03 python-sortedcontainers #38 merged
- 00:04 python-sortedcontainers #39 merged
- 00:05 python-sortedcontainers #40 merged
- 00:06 python-sortedcontainers #41 merged
- 00:07 python-sortedcontainers #42 merged
- 00:09 python-sortedcontainers #43 merged
- 00:11 python-sortedcontainers #44 merged
- 00:12 python-sortedcontainers #45 merged
- 00:13 boltons #5 merged
- 00:14 boltons #6 merged
- 00:15 boltons #7 merged
- 00:17 boltons #8 merged
- 00:18 boltons #9 merged
- 00:19 boltons #10 merged
- 00:20 boltons #11 merged
- 00:21 boltons #12 merged
- 00:23 boltons #13 merged
- 00:24 boltons #14 merged
- 00:25 boltons #15 merged
- 00:27 boltons #16 merged
- 00:28 boltons #17 merged
- 00:29 boltons #18 merged
- 00:31 boltons #19 merged
- 00:32 boltons #20 merged
- 00:33 boltons #21 merged
- 00:35 boltons #22 merged
- 00:36 boltons #23 merged
- 00:37 boltons #24 merged
- 00:38 boltons #25 merged
- 00:39 boltons #26 merged
- 00:40 boltons #27 merged
- 00:41 boltons #28 waiting for review
- 00:43 boltons #29 merged
- 00:44 boltons #30 merged
- 00:45 boltons #31 merged
- 00:46 boltons #32 merged
- 00:48 boltons #33 merged
- 00:49 boltons #34 merged
- 00:50 boltons #35 merged
- 00:51 boltons #36 merged
- 00:53 boltons #37 merged
- 00:56 boltons #38 merged
- 00:57 boltons #39 merged
- 00:58 boltons #40 merged
- 00:59 boltons #41 merged
