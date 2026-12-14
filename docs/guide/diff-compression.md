# Diff compression

## How does aicommit2 reduce token usage on large diffs?

aicommit2 can compress git diffs before sending to AI providers, reducing token usage by 30-60%. Inspired by [RTK](https://github.com/rtk-ai/rtk)'s token optimization techniques.

When compressing (`compact` mode, or `auto` mode on a large diff), the compressor:
- Strips diff metadata headers (`diff --git`, `index`, `---/+++`)
- Minimizes context lines (keeps only lines adjacent to changes, replaces distant context with `...`)
- Caps large hunks and total diff size to protect model context windows

The default `auto` mode sends diffs under 100 KB untouched and compresses larger ones with a 150-line hunk cap and a 3,000-line total cap (unless you set `maxHunkLines` / `maxDiffLines` yourself), so a big staged change no longer fails at the provider.

```bash
# Always compress, regardless of diff size
aicommit2 config set diffCompression=compact

# Or per model — useful for models with smaller context windows
aicommit2 config set OLLAMA.diffCompression=compact
aicommit2 config set OLLAMA.maxHunkLines=100
aicommit2 config set OLLAMA.maxDiffLines=500

# Tune compression settings
aicommit2 config set maxHunkLines=200   # max lines per hunk (0=unlimited)
aicommit2 config set maxDiffLines=1000  # max total diff lines (0=unlimited)
aicommit2 config set diffContext=1      # reduce git context lines (default: 3)

# Restore the default (compress only large diffs)
aicommit2 config set diffCompression=auto

# Never compress, even for large diffs (behavior of versions before auto mode)
aicommit2 config set diffCompression=none
```
