# Night Typist

A night crew that adds type hints to legacy Python, one small pull request at a time, and proves that nothing but the annotations changed.

Built with Tirion, run on Omega, gated by SonarQube Cloud. Work in progress for the Night Shift hackathon (December 17-23, 2026).

## How this is built

Tirion is the main tool and writes all the code. Claude Code writes the briefs in
[`docs/build-log`](docs/build-log) and reviews and tests the result. The models run through Ollama
(`deepseek-v4.1-flash:cloud`).
