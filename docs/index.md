# aicommit2

aicommit2 writes your commit messages with AI. It reads the staged diff of a Git, Jujutsu or YADM repository, asks every AI provider you configure at the same time, and lets you pick the message you like.

## How do I install aicommit2?

With Homebrew:

```sh
brew install aicommit2
```

Or with npm:

```sh
npm install -g aicommit2
```

## Where do I start?

1. [Compare aicommit2 with aicommits and opencommit](compare.md)
2. [Install it and write your first commit message](guide/installation.md)
3. [Look up a CLI flag](reference/cli/aicommit2.md) or [a config key](reference/config.md)

## What is aicommit2?

A command-line tool that turns a staged diff into a commit message. It supports cloud providers such as OpenAI, Anthropic Claude, Google Gemini, Mistral and Groq, local models through Ollama, and any OpenAI-compatible API. See the [provider list](providers/openai.md) and the [CLI reference](reference/cli/aicommit2.md).

## How do I generate a commit message with aicommit2?

Set up a provider once, stage your changes, then run aicommit2:

```sh
aicommit2 setup
git add <files>
aicommit2
```

## Does aicommit2 work with Jujutsu and YADM?

Yes. aicommit2 detects Jujutsu, Git and YADM repositories on its own. Force one with `--jj`, `--git` or `--yadm`.

## Where are all the settings?

Every config key and its default is in the [configuration reference](reference/config.md). Settings shared by all providers are explained in [General Settings](settings.md).
