# Statistics

## How do I see AI request statistics?

Use the `stats` command to view AI request statistics and performance metrics:

```bash
aicommit2 stats
```

Example output:

```
📊 aicommit2 Statistics
   Period: 3/16/2026 - 3/17/2026

Overview:
  Total requests:     144
  Success rate:       60.4%
  Avg response time:  1.3s

Provider Usage:
  Provider       Rate  Bar                    Cnt  Selected        Time
  GROQ           100%  ████████████████████    48     1  (2.1%)   732ms
  OPENAI           0%  ░░░░░░░░░░░░░░░░░░░░    46     0           514ms
  GITHUB_MODELS   96%  ███████████████████░    25     0            2.0s
  GEMINI          29%  ██████░░░░░░░░░░░░░░    14     0            2.8s
```

**Columns:**
- **Rate**: Success rate (bar color: 🟢 ≥80%, 🟡 50-79%, 🔴 <50%)
- **Cnt**: Total request count
- **Selected**: How many times you chose this provider's message

Options:
- `aicommit2 stats -d 7` - Show statistics for the last 7 days
- `aicommit2 stats clear` - Clear all statistics

Statistics are stored locally at `~/.config/aicommit2/stats.json`. Use `aicommit2 stats clear` to reset.
