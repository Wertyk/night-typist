# 02 · Witness, review round

Review of the first version. Fixes made with Tirion.

The reviewer wrote 30 changes against a demo module before seeing the code: honest ones, cheats and wrong hints. The Witness
judged 27 correctly. It certified three changes that it had to reject. Two causes, both serious:

1. **It certified without evidence.** `certify` without `--tests` skipped the tests and the runtime evidence and still said
   `certified`. The brief was unclear: the option has a default, `tests`, it does not switch the check off.
2. **Code in the `else` of `if TYPE_CHECKING:` runs, and it was accepted.**

   ```python
   if TYPE_CHECKING:
       from typing import List
   else:
       math.pi = 3
   ```

## Fix, tests first

1. `--tests` defaults to `tests`. A missing test path is exit `2`.
2. Make the safe outcome structural: `certified` is possible only when every check ran and has the status `passed`. Build the
   verdict in one pure function that takes the checks and the reasons. A `skipped` check, a missing check or an unknown status
   can never lead to `certified`. Test that function directly.
3. An `if TYPE_CHECKING:` with an `else` or `elif`, or one whose test is anything but the plain name imported from `typing`
   (a module that defines its own `TYPE_CHECKING = True`, for example), is `logic_changed`.
4. The recorder keeps a stack per thread. A suspended generator leaves its entry on the stack, so with two interleaved
   generators a violation lands on the wrong function, and an abandoned generator is never popped. Match violations to the
   frame object that was being checked instead, and cover: two interleaved generators of which one breaks its hint, an
   abandoned generator, recursion, a coroutine.
5. The recorder ignores pytest's exit code. It must run the same tests as the plain run, doctests of the module included, and
   if its set of failures differs from the plain run, the Witness failed: exit `2`. No tests collected is exit `2` as well.
6. A function counts as `witnessed` only if it returned or yielded at least once. Leave `<module>` and class bodies out.
7. Coverage of `witness/src` is 75%, the brief asks for 90%, and the SonarQube gate needs 80% on new code. The recorder runs in
   a subprocess, so measure it there: coverage.py has `patch = ["subprocess"]`. Do not exclude files.
8. After any run, also a failed one, the checked repository has no new files, `__pycache__` included. Test it.

## Done when

`pnpm check:all` passes with at least 90% coverage of `witness/src`. Do not commit. Do not weaken a check.
