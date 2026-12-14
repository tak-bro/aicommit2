# Git

## How do I use aicommit2 with Git?

Stage your changes with `git add` and run `aicommit2`: it reads the staged diff (`git diff --cached`) and asks your configured AI providers for commit messages.

```bash
# Standard Git workflow
git add <files>
aicommit2
```

- Uses `git diff --cached` for staged changes
- Supports all Git features and hooks
- Requires staging changes before commit
