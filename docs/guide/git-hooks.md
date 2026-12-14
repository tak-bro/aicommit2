# Git hooks

## How do I run aicommit2 as a Git hook?

You can integrate _aicommit2_ with Git via the [`prepare-commit-msg`](https://git-scm.com/docs/githooks#_prepare_commit_msg) hook. This lets you use Git like you normally would, and edit the commit message before committing.

### Automatic Installation

In the Git repository you want to install the hook in:

```bash
aicommit2 hook install
```

The hook location is resolved by Git itself, so linked worktrees (`git worktree add`) and a custom `core.hooksPath` are supported.

### Manual Installation

If you prefer to set up the hook manually, create or edit the `.git/hooks/prepare-commit-msg` file:

```bash
#!/bin/sh
# your-other-hook "$@"
aicommit2 --hook-mode "$@"
```

Make the hook executable:

```bash
chmod +x .git/hooks/prepare-commit-msg
```

#### Use with a custom `core.hooksPath`

If you are using [`husky`](https://typicode.github.io/husky/) or have configured a custom [`core.hooksPath`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-corehooksPath), update the corresponding hooks file instead. For Husky users, this file is `.husky/prepare-commit-message`.

### Integration with pre-commit Framework

If you're using the [pre-commit](https://pre-commit.com/) framework, you can add _aicommit2_ to your `.pre-commit-config.yaml`:

```yaml
repos:
    - repo: local
      hooks:
          - id: aicommit2
            name: AI Commit Message Generator
            entry: aicommit2 --pre-commit
            language: node
            stages: [prepare-commit-msg]
            always_run: true
```

Make sure you have:

1. Installed pre-commit: `brew install pre-commit`
2. Installed aicommit2 globally: `npm install -g aicommit2`
3. Run `pre-commit install --hook-type prepare-commit-msg` to set up the hook

> **Note:** The `--pre-commit` flag is specifically designed for use with the pre-commit framework and ensures proper integration with other pre-commit hooks.

### Uninstall

In the Git repository you want to uninstall the hook from:

```bash
aicommit2 hook uninstall
```

Or manually delete the `.git/hooks/prepare-commit-msg` file.
