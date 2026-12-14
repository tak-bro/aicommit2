# Jujutsu (jj)

## How do I use aicommit2 with Jujutsu?

_aicommit2_ also supports [Jujutsu (jj)](https://github.com/jj-vcs/jj) repositories:

```bash
# Automatic jj detection (no staging needed)
aicommit2

# Force Git when both .jj and .git exist (for colocated repos)
FORCE_GIT=true aicommit2
# or
aicommit2 config set forceGit=true
```

**Features:**

- Automatic detection of `.jj` repositories (prioritized over Git since jj v0.34.0+ uses colocated repos)
- Uses `jj describe` to set commit message (does NOT run `jj new` by default)
- Supports Jujutsu's fileset syntax for file exclusions
- Works seamlessly with colocated Git repositories

**jj new Behavior:**

By default, _aicommit2_ only runs `jj describe` to set the commit message, without creating a new changeset. This matches the workflow of many Jujutsu users who prefer to manually control when to run `jj new`.

To automatically run `jj new` after describing (mimics `jj commit` behavior):

```bash
# Via CLI flag
aicommit2 --jj-auto-new

# Or via config (persistent)
aicommit2 config set jjAutoNew=true
```

**Installation:**

```bash
# macOS
brew install jj

# Linux/Windows
cargo install jj-cli

# Initialize repository
jj init
```
