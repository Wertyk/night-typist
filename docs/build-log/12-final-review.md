# 12 · The final review: the README against its evidence

On 21 December an independent review (Codex CLI, GPT-6.3 Astra) compared the README and the runs with the evidence at 72e49d7. It found the merge rule intact: all 256 merges of the night
and the three live ones match a certified commit and a recorded passed gate, and it found no way for a new shift to merge without both. It ran the plug test twice, with zero repeats.
It also had the remarks below. The product code did not change after this review, so four gaps in it stay open.

| Remark | What we did |
|---|---|
| A shift begun with the version of night 1 and resumed with a newer one trusts a saved gate result that was not bound to its commit | Open in the code. The README now says: after an update, use a new shift id. For night 1 we asked SonarQube again: 256 of 256 passed for the merged commit (`runs/night-1/sonarqube-again.json`) |
| The archive reader of the morning report takes the last gate of a batch without comparing its commit | Open in the code. It affects only a report rebuilt without the state of the shift, never a merge |
| Partly annotated functions are counted as if nothing had been done | Open in the code. 621 is the number of functions that got all their hints, and the README says so |
| Types with `Any` inside count as comparable in the second opinion (71 of 117 in jmespath.py) | Open in the code. The README says so |
| The README said the tests run on every promised Python | Corrected: the tests run on one Python, the imports are compared on the promised ones |
| The documented report command overwrites the crew's original and finds less in a plain clone | Warning added in `runs/night-1/morning/README.md` |
| No evidence for "252 of 256 certified again" | Run again, each result in `runs/night-1/recertified.json` |
| Recovery runs before `doctor` and before the batch limit; `.env` still works | Said in the README |
| "Seven finished changes lost": the log shows seven batches stopped by cleaning, not that each change was finished | Corrected |
| `Any` is counted in 254 of 256 merges; one variant of the experiment ran four times, not five | Corrected |
| The times of the kills in the live run are not in the crew's log | They come from the recording script, now in `runs/live/recording.txt` |
