# LazyGit integration

## How do I use aicommit2 in LazyGit?

_aicommit2_ integrates with [LazyGit](https://github.com/jesseduffield/lazygit) so you can generate commit messages without leaving the LazyGit UI.

### Quick Setup

```bash
aicommit2 setup lazygit
```

This detects your LazyGit config file, backs it up, and adds a custom command. Then in LazyGit:

1. Stage your changes
2. Press `c` in the Files panel — the full aicommit2 UI opens (multi-provider streaming)
3. Select a message to commit

Options:

- `--key <key>` — use a different keybinding (default: `c`, which overrides LazyGit's default commit key)
- `--mode fzf` — install the fzf-based picker with subject + body preview instead (requires `jq` and `fzf`; bound to `C` by default)
- `--force` — overwrite an existing aicommit2 integration

### Manual Setup

Add the following to your LazyGit config file (`~/.config/lazygit/config.yml` or `~/Library/Application Support/lazygit/config.yml` on macOS):

```yaml
customCommands:
  - key: "c"
    context: "files"
    description: "Generate commit message with aicommit2"
    command: "aicommit2"
    output: terminal
```

This runs the full aicommit2 interactive UI in a terminal — streaming, multi-provider, no output parsing involved.

> **Note:** This overrides LazyGit's default `c` (commit) key. You can change the key to another value (e.g., `<c-a>`) if you prefer to keep the default behavior.

### Advanced: JSON Output (menuFromCommand)

Use the `--output json` flag to get AI-generated commit messages in JSON Lines format:

```bash
aicommit2 --output json
# Output: {"subject":"feat: add user authentication","body":""}
# Output: {"subject":"fix: resolve login bug","body":"Fixes issue with session handling"}
```

Each line is a separate JSON object with `subject` and `body` fields, compatible with LazyGit's `menuFromCommand` prompt type. On failure, an `{"error":"..."}` object is written to stdout and a readable message to stderr (exit code 1).

```yaml
customCommands:
  # Quick commit with AI-generated subject (c in files panel)
  - key: "c"
    context: "files"
    description: "Generate commit message with aicommit2"
    prompts:
      - type: "menuFromCommand"
        title: "Select commit message"
        key: "Commit"
        command: "aicommit2 --output json"
        filter: '"subject":"(?P<subject>[^"]+)","body":"(?P<body>[^"]*)"'
        valueFormat: '{{ .subject }}<SEP>{{ .body }}'
        labelFormat: '{{ .subject }}'
    output: "terminal"
    command: bash -c 'MSG="{{ .Form.Commit }}" && SUBJ="${MSG%%<SEP>*}" && BODY="${MSG#*<SEP>}" && git commit -e -m "$SUBJ" ${BODY:+-m "$BODY"}'
```

> **Warning:** The regex filter cannot handle subjects containing double quotes, and multi-line bodies arrive as escaped `\n` sequences. Prefer the [Quick Setup](#quick-setup) recipe above, or the fzf variant below for messages with bodies.

### Advanced: fzf Preview with Body

For detailed commit messages with **subject + body**, use the fzf-based approach. This uses `--include-body` (`-i`) flag to generate detailed body content and shows a preview window before committing.

> **Tip:** `aicommit2 setup lazygit --mode fzf` installs the script and config entry automatically. The steps below are for manual setup.

**Requirements:** `jq` and `fzf` must be installed (`brew install jq fzf`).

First, create the script file at `~/.config/lazygit/scripts/aicommit_fzf.sh` (or `~/Library/Application Support/lazygit/scripts/` on macOS):

```bash
#!/usr/bin/env bash
set -euo pipefail

for cmd in aicommit2 jq fzf; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "$cmd is required"
    exit 1
  fi
done

results_file="$(mktemp -t lazygit-aicommit-results.XXXXXX)"
trap 'rm -f "$results_file"' EXIT INT TERM

selected="$(
  echo | fzf \
    --prompt="AI commit> " \
    --header="Select a message" \
    --height=100% \
    --layout=reverse \
    --info=inline \
    --with-nth=2.. \
    --delimiter=$'\t' \
    --with-shell="bash --noprofile --norc -c" \
    --preview-window="right:60%:wrap" \
    --preview "jq -r '.[ {1} ] | \"\(.subject)\n\n\(.body)\"' $results_file" \
    --bind "load:unbind(load)+reload-sync#aicommit2 -i --output json 2>/dev/null | jq -s '.' > $results_file && jq -r 'to_entries[] | \"\\(.key)\\t\\(.value.subject)\"' $results_file#"
)" || exit 0

[ -n "$selected" ] || exit 0

index="${selected%%$'\t'*}"
subject="$(jq -r ".[$index].subject" "$results_file")"
body="$(jq -r ".[$index].body" "$results_file")"

git commit -e -m "$subject" -m "$body"
```

Make it executable: `chmod +x ~/.config/lazygit/scripts/aicommit_fzf.sh`

Then add this to your LazyGit config:

```yaml
customCommands:
  # Long commit with fzf preview (Shift+C in files panel)
  - key: "C"
    context: "files"
    description: "Generate commit message (long) with aicommit2"
    output: "terminal"
    command: "/path/to/aicommit_fzf.sh"  # Update with your script path
```

> Thanks to [@peinan](https://github.com/peinan) for this configuration! See the [original discussion](https://github.com/tak-bro/aicommit2/issues/215#issuecomment-3982049025) and dotfiles ([config.yml](https://github.com/peinan/dotfiles/blob/main/src/.config/lazygit/config.yml), [aicommit_fzf.sh](https://github.com/peinan/dotfiles/blob/main/src/.config/lazygit/scripts/aicommit_fzf.sh)) for reference.
