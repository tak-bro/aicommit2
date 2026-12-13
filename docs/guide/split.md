# Split one staged change into several commits

`aicommit2 split` turns one large staged change into a series of small commits, one per logical change. Every configured AI provider proposes a split plan at the same time; you pick a plan, check or edit each commit message, and aicommit2 commits the groups one by one with your Git hooks running.

```sh
git add -A
aicommit2 split
```

## How do I preview a split without committing?

```sh
aicommit2 split --dry-run
```

The chosen plan is printed: each commit's message and the files and hunks it takes. HEAD and the index are not changed.

## What does a split plan contain?

The staged diff is cut into units: one per hunk of a modified text file, and one per new, deleted, renamed, binary or mode-changed file. Each provider groups the units into commits and writes one message per group, in your configured language and commit type. aicommit2 checks every plan before it is shown:

- a unit the plan leaves out goes to a final group,
- a unit named twice stays in its first group,
- an id that does not exist is dropped,
- a plan that is not JSON, or has a group without a subject, is not offered.

Every repair is listed with the plan.

## Which flags does split take?

| Flag | What it does |
|---|---|
| `-y`, `--confirm` | Commit the first usable plan without asking |
| `-s`, `--auto-select` | Same as `-y`: skip the picker and the confirmation |
| `-e`, `--edit` | Open each commit message in your editor before committing |
| `-d`, `--dry-run` | Print the plan and stop |
| `--max-commits <n>` | At most n commits; groups past the limit merge into the last one |
| `--continue` | Finish a split that stopped on a failed commit (Git) |
| `--abort` | Drop a stopped split; the staged changes stay as they are (Git) |
| `-l`, `-t`, `-i` | Locale, commit type and body, as for `aicommit2` |

## What happens when a hook fails?

The commits made before the failing one stay. Everything not yet committed is staged again, exactly as it was, and the plan is saved in the Git directory. Fix the problem, then:

```sh
aicommit2 split --continue   # commit the remaining groups
aicommit2 split --abort      # or stop here; the staged changes stay
```

Your working tree is never changed: split only moves changes between the index and commits.

## Does split work with Jujutsu and YADM?

- **Git**: splits by hunk, so two hunks of one file can land in different commits.
- **Jujutsu**: splits the working-copy commit by file with `jj split`. The last group describes what remains in `@`; if `@` already has a description, it is kept. `--continue` and `--abort` do not apply: a stopped jj split leaves the rest in `@`.
- **YADM**: not supported.

## How good are the plans?

Measured on 2026-12-13 with `pnpm eval:split -- --ai` (Claude Sonnet through the Claude Code CLI). Each case mixes several intended commits into one staged change: four windows of real commits from this repository, each touching its own files, and three synthetic cases, the largest with 2,129 changed lines. Every plan is committed with the real executor; *pairwise F1* compares which units each plan keeps together with the intended commits (1.00 = the intended split).

| Arm | Mean pairwise F1 | 2,129-line case | Every unit committed once |
|---|---:|---:|---|
| One commit (aicommit2 without split) | 0.59 | 0.40 | 7/7 cases |
| One commit per file | 0.39 | 0.51 | 7/7 cases |
| `aicommit2 split` (Sonnet) | 0.83 | 0.90 | 7/7 cases |

Each arm ran once per case, so the AI numbers carry no variance estimate, and every case but "a fix and a rename in one file" labels units by file, so the eval mostly measures how files are grouped.

Run the eval yourself with `pnpm eval:split` (offline arms) or `pnpm eval:split -- --ai` (adds the production prompt through the Claude Code CLI).
