# Version control detection

## How does aicommit2 choose between Git, Jujutsu and YADM?

1. **CLI flags** (highest priority - overrides everything):
   - `--git`: Force use Git
   - `--yadm`: Force use YADM
   - `--jj`: Force use Jujutsu
2. **Environment variables**:
   - `FORCE_GIT=true`: Forces Git
   - `FORCE_YADM=true`: Forces YADM
   - `FORCE_JJ=true`: Forces Jujutsu
3. **Config**: `aicommit2 config set forceGit=true` (forces Git)
4. **Auto-detection**:
   - Jujutsu repository (checked first - since jj v0.34.0+, repos are colocated with .git)
   - Git repository (checked for .git directories - regular Git repos)
   - YADM repository (checked last - for dotfiles in $HOME without .git directory)

## Force VCS Selection

Sometimes you may want to use a specific VCS even when multiple are available:

```bash
# Use YADM in a directory that has both .git and YADM tracking
cd ~/my-project  # Has .git directory
aicommit2 --yadm  # Forces YADM usage instead of Git

# Use Git explicitly
aicommit2 --git

# Use Jujutsu explicitly
aicommit2 --jj
```
