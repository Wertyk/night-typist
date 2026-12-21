# A short live run of the current version, recorded for the demo video

21 December 2026, 11:12 to 11:24 Moscow time, `main` at [`7fea189`](https://github.com/Wertyk/night-typist/tree/7fea189), on the boltons fork. This is not a night: it shows
that the version after pull requests #6 to #12 works against GitHub, SonarQube and the night model, and what `kill -9` does to it.
The files are as the crew wrote them.

| Time (UTC)             | What happened                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 08:14:27               | `kill -9` while the Typist was editing `debugutils-300830e3`. The next start resumed the same batch                                                                 |
| 08:19:35               | The recording script missed: it named a shell job that no longer existed, nothing was killed, and its extra start was refused because the shift was still running    |
| 08:20:06 to 08:20:48   | The shift had reached its batch limit. It was started again for a second recording                                                                                  |
| 08:23:39               | `kill -9` while `dictutils-0c98ba00` waited for SonarQube. The next start asked for the gate and merged: no second edit, push or pull request                       |

The report counts three stops (its log says `start_shift resumed` three times): the two kills and the normal pause between the recordings. A script typed the commands and read the journal to choose the moment of the kills. The times of the kills come from
that script ([`recording.txt`](recording.txt), Moscow time); the crew's own log shows only the starts after them. The run used a `.env` file for the token.
