# AEO baseline: does aicommit2 show up for these questions?

The fixed set of questions this project checks to see whether search and answer engines point people at aicommit2. Keep the questions unchanged between measurements so the numbers compare.

Measured: 2026-12-13 · Re-measure: 2027-01-12 (30 days later, after the docs site is crawled)

Method: each question was sent to a web search tool (not ChatGPT, Perplexity or Claude directly; those were not measured). "Position" is where the first aicommit2 URL appeared in the result list, out of the URLs returned. Every hit was an npm CDN mirror of an old README (jsdelivr, unpkg); the GitHub repository and the npm page did not appear for any question.

| # | Question | aicommit2 found | Position | Result that matched |
|---|---|---|---|---|
| 1 | best AI git commit message generator CLI | yes | 15 of 16 | https://cdn.jsdelivr.net/npm/aicommit2@2.6.1/README.md |
| 2 | AI commit message generator for Jujutsu jj | yes | 7 of 20 | https://cdn.jsdelivr.net/npm/aicommit2@2.6.1/README.md |
| 3 | generate git commit messages with Ollama locally | no | — of 19 | — |
| 4 | CLI to generate commit messages with multiple AI providers at once | yes | 12 of 18 | https://unpkg.com/aicommit2@2.2.7/README.md |
| 5 | AI commit message prepare-commit-msg git hook | no | — of 13 | — |
| 6 | generate commit messages with Claude Code subscription CLI | no | — of 18 | — |
| 7 | aicommits alternative | no | — of 7 | — |
| 8 | opencommit alternative | no | — of 22 | — |
| 9 | LazyGit AI commit message integration | yes | 7 of 18 | https://cdn.jsdelivr.net/npm/aicommit2@2.6.1/README.md |
| 10 | AI conventional commits generator CLI | no | — of 18 | — |

Found for 4 of 10 questions, never from the repository or the docs site.

## What to record next time

- The same 10 questions, the same tool, and the date
- Whether the hit is the docs site (https://tak-bro.github.io/aicommit2/), the GitHub repository, npm, or a mirror
- Answer engines (ChatGPT, Perplexity, Claude) by hand: does the answer name aicommit2, and which page does it cite
