# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

The docs site keeps its own dependency-light static generator (`scripts/docs/`: markdown-it, one stylesheet, one layout) and deploys to GitHub Pages under `/aicommit2/`. Self-hosted web fonts and small inline scripts are allowed; no docs framework, no client-side app.

## Users

In priority order (confirmed by the maintainer, 2026-12-14):

1. **Developers comparing AI commit tools** — often arriving from a search or answer engine, weighing aicommit2 against aicommits and opencommit. They need the facts and their sources fast.
2. **Developers installing it for the first time** — install, configure one provider's key, stage a change and get a first message.
3. **Existing users** — looking up a CLI flag, a config key or a provider's options mid-task, usually landing directly on that page.

## Product Purpose

aicommit2 is an open-source CLI (MIT) that reads a staged diff and writes the commit message with AI. The docs site exists so that each of the three readers above finishes their job: decide, install, or look something up. Success is a reader who reaches the end of their task without leaving the site to search, and an answer engine that cites the site.

## Positioning

- **Several AIs at once**: it asks every configured provider at the same time and lets you pick one of the returned messages.
- **17 built-in providers plus local models**: OpenAI, Anthropic Claude, Google Gemini, Mistral, Groq and others, Ollama for local models, and any OpenAI-compatible API.
- **Git, Jujutsu and YADM**: detects the repository type on its own, including jj and dotfiles repos.
- **Hooks and integrations**: `prepare-commit-msg` hook, the pre-commit framework, lazygit.

## Operating Context

Used in a terminal inside a repository, after `git add` (or with no staging under Jujutsu). Installed with Homebrew, npm or Nix. Configured with `aicommit2 config set KEY=value` or the `aicommit2 setup` wizard. The docs are read beside the terminal, often on a laptop, sometimes on a phone from a search result.

## Capabilities and Constraints

- Every factual page (CLI reference, config keys, provider facts) is generated from source by `scripts/docs/generate.ts`; CI fails on drift. Hand-written claims live only on guide pages and the sourced comparison page.
- The comparison page states only what each tool's README says, with a pinned source link per row.
- Commands shown on the site must be copy-safe (placeholders quoted for the shell).
- About 58 pages: guides, 17 provider pages, CLI reference per command, config reference, comparison.

## Brand Commitments

- Name: **aicommit2** (lower case, one word); alias `aic2`.
- No logo exists. The repository's social preview image is used as the OG image.

## Evidence on Hand

- Terminal recordings in `img/`: `demo-min.gif` (README hero), `demo_body_min.gif`, `code_review.gif`, `ollama_parallel.gif`, `ollama_stream-min.gif`, `watch-commit-min.gif`.
- The comparison table in `docs/compare.md` with pinned sources.
- No testimonials, user counts beyond public GitHub stars, or benchmarks; do not invent them.

## Product Principles

1. Facts come from source or a cited README; nothing is claimed that the code does not do.
2. Every command on the page can be copied and run as is.
3. Each reader's path (compare, install, look up) is reachable from the first screen.
4. Show the tool working (terminal output, real messages) rather than describing it.

## Accessibility & Inclusion

WCAG 2.2 AA: keyboard-reachable scroll regions, visible focus, links not told apart by colour alone, dark and light schemes from `prefers-color-scheme`.
