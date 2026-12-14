# Usage

## How do I use aicommit2?

This CLI tool runs `git diff` to grab all your latest code changes, sends them to configured AI, then returns the AI generated commit message.

> If the diff becomes too large, AI will not function properly. If you encounter an error saying the message is too long or it's not a valid commit message, **try reducing the commit unit**.

## Usage

### CLI mode

You can call `aicommit2` directly to generate a commit message for your staged changes:

```bash
git add <files...>
aicommit2
```

`aicommit2` passes down unknown flags to `git commit`, so you can pass in [`commit` flags](https://git-scm.com/docs/git-commit).

For example, you can stage all changes in tracked files as you commit:

```bash
aicommit2 --all # or -a
```

#### CLI Options

Run `aicommit2 --help` to see all available options grouped by category.

##### Message Options

- `--locale` or `-l`: Locale to use for the generated commit messages (default: **en**)
- `--generate` or `-g`: Number of messages to generate (default: **1**)
  - **Warning**: This uses more tokens, meaning it costs more.
- `--type` or `-t`: Git commit message format (default: **conventional**). It supports [`conventional`](https://conventionalcommits.org/) and [`gitmoji`](https://gitmoji.dev/)
- `--prompt` or `-p`: Custom prompt to fine-tune the AI generation
- `--include-body` or `-i`: Force include commit body in all generated messages (default: **false**)

##### Behavior

After you pick a message, `Use selected message? (Ynerh)` takes one key: `y` (or Enter) commits, `n` cancels (exit 1), `e` opens `$VISUAL`/`$EDITOR` and commits the result, `r` asks the providers again and shows a new picker (the code review is not repeated), and `h` lists the keys. `aicommit2 rewrite` asks with the same keys; there, `n` or declining the "already pushed" warning exits 1 and leaves the commit unchanged.

If the commit then fails (for example, a pre-commit hook rejects it), aicommit2 asks `Commit failed. Retry? (Rqh)`: fix the problem in another terminal and press `r` to commit the same message again, or `q` to quit (exit 1). With Git and YADM the message is saved before the commit runs its hooks, so `aicommit2 --retry` works later too, even after Ctrl-C during a slow hook; if the save itself fails, a warning says so and the quit option reads `the message is not saved`. The saved message is removed once a commit succeeds. One gap remains: Ctrl-C after git has recorded the commit (for example, during a slow post-commit hook) can leave it behind, and a later `aicommit2 --retry` would commit it again, so delete `.git/AICOMMIT2_MSG` in that case.

If stdin closes while any of these prompts waits for an answer (for example `aicommit2 < /dev/null`), aicommit2 prints `Input closed before the prompt was answered` and exits 1 without committing. Use `--auto-select` (`-s`) for runs that have no one to answer: `--confirm` skips only the final confirmation, not the message picker.

- `--all` or `-a`: Automatically stage changes in tracked files for the commit, like `git commit -a`. Untracked (new) files are not staged and are listed on stderr; `git add` them first or use `--add-all` (default: **false**)
- `--add-all` or `-A`: Stage all changes, including untracked files, like `git add -A`. `.gitignore` still applies; files matched by `--exclude` are staged and committed too, only left out of the AI analysis. Staging happens before messages are generated, so the files stay staged even with `--dry-run` or when you cancel. Git only: YADM's work tree is `$HOME`, so it exits with an error there (default: **false**)
- `--confirm` or `-y`: Skip confirmation when committing after message generation (default: **false**)
- `--auto-select` or `-s`: Automatically select the first successfully generated message (default: **false**)
  - Runs non-interactively: skips both the message picker and the commit confirmation, regardless of how many AI providers are configured
  - With [`codeReview`](../settings.md#codereview) enabled, the first review is printed in full instead of opening the review list. Critical findings are printed as a warning and the run continues, since there is no prompt to answer
- `--edit` or `-e`: Open the AI-generated commit message in your default editor (default: **false**)
- `--clipboard` or `-c`: Copy the selected message to clipboard and exit **without committing** (default: **false**)
- `--dry-run` or `-d`: Generate commit message without committing (default: **false**). When stdout is piped or captured, the first message is picked without prompting and only the message is written to stdout (everything else goes to stderr)
  - Useful for reviewing messages before manual commit (e.g., with GitHub Desktop)
- `--output` or `-o`: Output format for non-interactive mode (default: **none**)
  - Use `--output json` for [LazyGit](lazygit.md#how-do-i-use-aicommit2-in-lazygit) integration

##### VCS Selection

- `--git`: Force use Git (overrides auto-detection)
- `--yadm`: Force use YADM (overrides auto-detection)
- `--jj`: Force use Jujutsu (overrides auto-detection)
- `--jj-auto-new`: Run `jj new` after `jj describe` (default: **false**)

##### Hook Integration

- `--hook-mode`: Run as a Git hook with [`prepare-commit-msg`](https://git-scm.com/book/en/v2/Customizing-Git-Git-Hooks#_committing_workflow_hooks) (default: **false**)
- `--pre-commit`: Run in [pre-commit](https://pre-commit.com/) framework mode (default: **false**)

##### Formatting & Debug

- `--exclude` or `-x`: Files to exclude from AI analysis. They are still staged and committed
- `--include-generated`: Also send generated-file diffs (default: **false**; lockfiles always stay name-only). By default, lockfiles, `*.min.js`, `*.min.css`, `*.map`, `*.snap`, and files marked `linguist-generated` in `.gitattributes` are listed by name only, and shown as `(diff omitted)` in the staged file list
- `--disable-lowercase`: Preserve original casing of commit messages (default: **false**)
- `--retry`: Commit the message a failed commit saved (for example, after a pre-commit hook fails), without generating a new one. Unknown flags are passed to `git commit`, so `aicommit2 --retry --no-verify` works. It always commits, so it refuses `--dry-run` and `--clipboard`
- `--verbose` or `-v`: Enable verbose logging for debugging (default: **false**)

Examples:

```bash
# Generate multiple commit messages with clipboard and file exclusions
aicommit2 --locale "jp" --all --type "conventional" --generate 3 --clipboard --exclude "*.json" --exclude "*.ts"

# Generate and edit a commit message
aicommit2 --edit --type conventional # or gitmoji

# Generate message without committing (dry-run)
aicommit2 --dry-run # or -d

# Capture the message in a script (no prompt, message only on stdout)
git commit -m "$(aicommit2 -d)"

# A pre-commit hook failed: fix the issue, then commit the saved message again
aicommit2 --retry

# Dry-run with clipboard (generate, select, then copy)
aicommit2 -d -c

# Enable verbose logging for debugging
aicommit2 --verbose # or -v
```

#### Commands

In addition to the main commit message generation, aicommit2 provides several utility commands:

| Command | Description |
|---------|-------------|
| `aicommit2 setup` | Interactive setup wizard for configuring AI providers |
| `aicommit2 setup lazygit` | Set up the [LazyGit integration](lazygit.md#how-do-i-use-aicommit2-in-lazygit) |
| `aicommit2 config` | Manage configuration (get, set, list, del) |
| `aicommit2 doctor` | Check health status of AI providers, integrations and the installed version |
| `aicommit2 stats` | View usage statistics and performance metrics |
| `aicommit2 rewrite` | Rewrite the commit message of any commit using AI |
| `aicommit2 hook` | Install/uninstall Git prepare-commit-msg hook |
| `aicommit2 log` | Manage log files |
| `aicommit2 github-login` | Login to GitHub for GitHub Models access |

```bash
# Interactive setup wizard
aicommit2 setup

# Configuration management
aicommit2 config set OPENAI.key=<your-key>
aicommit2 config get OPENAI
aicommit2 config list

# Health check
aicommit2 doctor

# Statistics
aicommit2 stats
aicommit2 stats -d 7    # Last 7 days
aicommit2 stats clear   # Clear all stats

# Git hook
aicommit2 hook install
aicommit2 hook uninstall

# Rewrite commit message
aicommit2 rewrite                 # Rewrite HEAD commit message
aicommit2 rewrite abc1234         # Rewrite specific commit
aicommit2 rewrite HEAD~2 --dry-run   # Preview without rewriting
aicommit2 rewrite -i              # Include the commit body in the rewritten message
```

> GitHub Models tip: use `aicommit2 github-login` and set `GITHUB_MODELS.model` in `publisher/model` format (for example, `openai/gpt-5`).
