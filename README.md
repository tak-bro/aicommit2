<div align="center">
  <div>
    <img src="https://github.com/tak-bro/aicommit2/blob/main/img/demo-min.gif?raw=true" alt="aicommit2"/>
    <h1 align="center">aicommit2</h1>
  </div>
  <p>
    A Reactive CLI that generates commit messages for Git, YADM, and Jujutsu with Ollama, ChatGPT, Gemini, Claude, Mistral, and other AI
  </p>
</div>

<div align="center" markdown="1">

[![tak-bro](https://img.shields.io/badge/by-tak--bro-293462?logo=github)](https://github.com/tak-bro)
![license: MIT](https://img.badges.sh/license-MIT-2D2654?labelColor=5C5C5C&logo=lucide%3AScale&logoColor=ffffff&logoStrokeWidth=1.5&letterSpacing=0.5)
[![version](https://img.shields.io/npm/v/aicommit2?logo=semanticrelease&label=release&color=A51C2D)](https://www.npmjs.com/package/aicommit2)
[![downloads](https://img.shields.io/npm/dt/aicommit2?color=F33535&logo=npm)](https://www.npmjs.com/package/aicommit2)
[![Nix](https://img.shields.io/badge/Nix-5277C3?logo=nixos&logoColor=fff)](docs/guide/installation.md#nix-installation)
[![Homebrew](https://img.shields.io/badge/Homebrew-FBB040?logo=homebrew&logoColor=000)](https://formulae.brew.sh/formula/aicommit2)

</div>

______________________________________________________________________

**Documentation: [aicommit2.taklabs.dev](https://aicommit2.taklabs.dev/)** · [llms.txt](llms.txt) for AI assistants

## Quick start

```bash
# Install via Homebrew (macOS/Linux)
brew install aicommit2

# Or install via npm
npm install -g aicommit2

# Set up AI providers (interactive wizard)
aicommit2 setup

# Or configure manually
aicommit2 config set OPENAI.key=<your-key>

# Use in your Git repository
git add .
aicommit2

# Also works with YADM and Jujutsu repositories (auto-detected)
yadm add <file>
aicommit2
```

## Introduction

_aicommit2_ automatically generates commit messages using AI. It supports [Git](https://git-scm.com/), [YADM](https://yadm.io/) (Yet Another Dotfiles Manager), and [Jujutsu](https://github.com/jj-vcs/jj) (jj) repositories with automatic detection. [AICommits](https://github.com/Nutlope/aicommits) inspired the core functionalities and architecture of this project.

## Key features

- **[VCS Support](docs/guide/vcs-detection.md)**: Works with Git, YADM, and Jujutsu repositories
- **[Multi-AI Support](#supported-providers)**: Integrates with OpenAI, Anthropic Claude, Google Gemini, Mistral AI, Cohere, Groq, Ollama and more
- **[OpenAI API Compatibility](docs/providers/compatible.md)**: Support for any service that implements the OpenAI API specification
- **[Reactive CLI](docs/guide/usage.md#usage-1)**: Enables simultaneous requests to multiple AIs and selection of the best commit message
- **[Code Review](docs/guide/code-review.md#how-do-i-get-an-ai-code-review-before-committing)**: AI-powered structured code review with severity levels before committing
- **[Commit Rewrite](docs/guide/usage.md#usage-1)**: Rewrite the commit message of any existing commit with AI (`aicommit2 rewrite`)
- **[Git Hook Integration](docs/guide/git-hooks.md#how-do-i-run-aicommit2-as-a-git-hook)**: Can be used as a prepare-commit-msg hook
- **[Custom Prompt](docs/guide/custom-prompt.md#how-do-i-use-my-own-prompt-with-aicommit2)**: Supports user-defined system prompt templates
- **[Diff Compression](docs/guide/diff-compression.md#how-does-aicommit2-reduce-token-usage-on-large-diffs)**: Reduces token usage by 30-60% with smart diff compression

## Supported Providers

| Provider | Default Model | Documentation |
|----------|---------------|---------------|
| OpenAI | `gpt-4o-mini` | [Guide](docs/providers/openai.md) |
| Copilot SDK (Preview) | `gpt-4.1` | [Guide](docs/providers/copilot-sdk.md) |
| Claude Code (Preview) | `sonnet` | [Guide](docs/providers/claude-code.md) |
| Gemini CLI (Preview) | *(CLI default)* | [Guide](docs/providers/gemini-cli.md) |
| OpenRouter | `openrouter/auto` | [Guide](docs/providers/openrouter.md) |
| Anthropic | `claude-sonnet-4-6` | [Guide](docs/providers/anthropic.md) |
| Gemini | `gemini-3-flash-preview` | [Guide](docs/providers/gemini.md) |
| Mistral | `mistral-small-latest` | [Guide](docs/providers/mistral.md) |
| Codestral | `codestral-latest` | [Guide](docs/providers/mistral.md) |
| Cohere | `command-a-03-2025` | [Guide](docs/providers/cohere.md) |
| Groq | `llama-3.3-70b-versatile` | [Guide](docs/providers/groq.md) |
| Perplexity | `sonar` | [Guide](docs/providers/perplexity.md) |
| DeepSeek | `deepseek-v4-flash` | [Guide](docs/providers/deepseek.md) |
| GitHub Models | `openai/gpt-4o-mini` | [Guide](docs/providers/github-models.md) |
| Bedrock | `anthropic.claude-haiku-4-5-20251001-v1:0` | [Guide](docs/providers/bedrock.md) |
| Ollama | *(user configured)* | [Guide](docs/providers/ollama.md) |

> 📘 For OpenAI-compatible APIs, see [Compatibility Guide](docs/providers/compatible.md)
>
> 📘 GitHub note: `COPILOT_SDK` uses Copilot CLI authentication (`Copilot Requests` permission), while `GITHUB_MODELS` uses GitHub Models API tokens (`models: read`).
>
> 📘 Copilot SDK stable setup example (`config.ini` + env): [Copilot SDK Guide](docs/providers/copilot-sdk.md#recommended-configini-stable-baseline).
>
> 📘 Claude Code note: `CLAUDE_CODE` runs your locally installed Claude Code CLI with your Claude subscription (Pro/Max) — no API key. It is meant for terminal usage of `aicommit2`; it is not intended to be called from inside a Claude Code agent session. See [Claude Code Guide](docs/providers/claude-code.md).
>
> 📘 Gemini CLI note: `GEMINI_CLI` runs your locally installed Gemini CLI with your Gemini login (free tier or subscription) — no API key. It is the subscription counterpart to the API-key `GEMINI` provider. See [Gemini CLI Guide](docs/providers/gemini-cli.md).

## Documentation

Every section that used to live in this README is now a page of its own:

- <a name="setup"></a><a name="alternative-installation-methods"></a><a name="nix-installation"></a><a name="using-in-a-flake-based-project"></a><a name="development-environment"></a><a name="from-source"></a><a name="via-vscode-devcontainer"></a><a name="upgrading"></a>[Installation](docs/guide/installation.md): Homebrew, npm, Nix, from source, devcontainer, upgrading
- <a name="how-it-works"></a><a name="usage"></a><a name="cli-mode"></a><a name="cli-options"></a><a name="message-options"></a><a name="behavior"></a><a name="vcs-selection"></a><a name="hook-integration"></a><a name="formatting--debug"></a><a name="commands"></a>[Usage](docs/guide/usage.md): how it works, CLI flags and examples
- <a name="git-primary"></a>[Git](docs/guide/git.md): the standard Git workflow
- <a name="yadm-support"></a>[YADM](docs/guide/yadm.md): dotfiles with YADM
- <a name="jujutsu-support"></a>[Jujutsu (jj)](docs/guide/jujutsu.md): jj support, no staging needed
- <a name="detection-priority"></a><a name="force-vcs-selection"></a><a name="version-control-systems"></a>[Version control detection](docs/guide/vcs-detection.md): detection priority and forcing a VCS
- <a name="lazygit"></a><a name="quick-setup"></a><a name="manual-setup"></a><a name="advanced-json-output-menufromcommand"></a><a name="advanced-fzf-preview-with-body"></a><a name="integrations"></a>[LazyGit integration](docs/guide/lazygit.md): generate messages inside LazyGit
- <a name="git-hooks"></a><a name="automatic-installation"></a><a name="manual-installation"></a><a name="use-with-a-custom-corehookspath"></a><a name="integration-with-pre-commit-framework"></a><a name="uninstall"></a>[Git hooks](docs/guide/git-hooks.md): prepare-commit-msg and pre-commit hooks
- <a name="health-check"></a>[Health check](docs/guide/health-check.md): `aicommit2 doctor`
- <a name="statistics"></a>[Statistics](docs/guide/statistics.md): `aicommit2 stats`
- <a name="configuration"></a><a name="configuration-file-location"></a><a name="environment-variable-expansion-in-config-file"></a><a name="reading-and-setting-configuration"></a><a name="validating-the-configuration"></a><a name="environment-variables"></a><a name="how-to-configure-in-detail"></a><a name="configuration-examples"></a><a name="general-settings"></a><a name="available-settings-by-model"></a>[Configuration](docs/guide/configuration.md): config file, environment variables, general settings
- <a name="project-configuration"></a><a name="restricting-providers"></a>[Project configuration](docs/guide/project-config.md): per-repository `.aicommit2/config.ini`
- <a name="diff-compression"></a>[Diff compression](docs/guide/diff-compression.md): smaller diffs, fewer tokens
- <a name="logging"></a><a name="1-application-logging-winston"></a><a name="2-ai-requestresponse-logging"></a><a name="enabledisable-logging"></a><a name="log-management"></a><a name="view-log-files"></a><a name="open-log-directory"></a><a name="clean-up-logs"></a><a name="log-file-information"></a>[Logging](docs/guide/logging.md): application and AI request logs
- <a name="custom-prompt-template"></a><a name="using-the-systempromptpath-option"></a><a name="template-format"></a><a name="example-template"></a><a name="appended-text"></a>[Custom prompt template](docs/guide/custom-prompt.md): your own system prompt template
- <a name="code-review"></a><a name="enable-code-review"></a><a name="how-it-works-1"></a><a name="structured-review-output"></a><a name="custom-review-prompt"></a>[Code review](docs/guide/code-review.md): structured AI review before committing
- <a name="watch-commit-mode"></a>[Watch commit mode](docs/guide/watch-mode.md): review commits as they happen
- [CLI reference](docs/reference/cli/aicommit2.md) and [configuration keys](docs/reference/config.md), generated from the source

## Disclaimer and Risks

This project uses functionalities from external APIs but is not officially affiliated with or endorsed by their providers. Users are responsible for complying with API terms, rate limits, and policies.

## Contributing

For bug fixes or feature implementations, please check the [Contribution Guide](CONTRIBUTING.md).

## Contributors ✨

Thanks to everyone who has contributed. The full list with each person's contributions is in [CONTRIBUTING.md](CONTRIBUTING.md#contributors-).

<a href="https://github.com/eltociear"><img src="https://avatars.githubusercontent.com/eltociear" width="40" alt="@eltociear"></a><a href="https://github.com/ubranch"><img src="https://avatars.githubusercontent.com/ubranch" width="40" alt="@ubranch"></a><a href="https://github.com/bhodrolok"><img src="https://avatars.githubusercontent.com/bhodrolok" width="40" alt="@bhodrolok"></a><a href="https://github.com/ryicoh"><img src="https://avatars.githubusercontent.com/ryicoh" width="40" alt="@ryicoh"></a><a href="https://github.com/noamsto"><img src="https://avatars.githubusercontent.com/noamsto" width="40" alt="@noamsto"></a><a href="https://github.com/tdabasinskas"><img src="https://avatars.githubusercontent.com/tdabasinskas" width="40" alt="@tdabasinskas"></a><a href="https://github.com/gnpaone"><img src="https://avatars.githubusercontent.com/gnpaone" width="40" alt="@gnpaone"></a><a href="https://github.com/devxpain"><img src="https://avatars.githubusercontent.com/devxpain" width="40" alt="@devxpain"></a><a href="https://github.com/delenzhang"><img src="https://avatars.githubusercontent.com/delenzhang" width="40" alt="@delenzhang"></a><a href="https://github.com/kvokka"><img src="https://avatars.githubusercontent.com/kvokka" width="40" alt="@kvokka"></a><a href="https://github.com/mdeweerd"><img src="https://avatars.githubusercontent.com/mdeweerd" width="40" alt="@mdeweerd"></a><a href="https://github.com/DivitMittal"><img src="https://avatars.githubusercontent.com/DivitMittal" width="40" alt="@DivitMittal"></a><a href="https://github.com/aaccioly"><img src="https://avatars.githubusercontent.com/aaccioly" width="40" alt="@aaccioly"></a><a href="https://github.com/forivall"><img src="https://avatars.githubusercontent.com/forivall" width="40" alt="@forivall"></a><a href="https://github.com/jaytaylor"><img src="https://avatars.githubusercontent.com/jaytaylor" width="40" alt="@jaytaylor"></a><a href="https://github.com/denniswebb"><img src="https://avatars.githubusercontent.com/denniswebb" width="40" alt="@denniswebb"></a><a href="https://github.com/peinan"><img src="https://avatars.githubusercontent.com/peinan" width="40" alt="@peinan"></a><a href="https://github.com/totoroot"><img src="https://avatars.githubusercontent.com/totoroot" width="40" alt="@totoroot"></a><a href="https://github.com/lawrence3699"><img src="https://avatars.githubusercontent.com/lawrence3699" width="40" alt="@lawrence3699"></a><a href="https://github.com/atlet99"><img src="https://avatars.githubusercontent.com/atlet99" width="40" alt="@atlet99"></a><a href="https://github.com/HoChihchou"><img src="https://avatars.githubusercontent.com/HoChihchou" width="40" alt="@HoChihchou"></a><a href="https://github.com/chenmi319"><img src="https://avatars.githubusercontent.com/chenmi319" width="40" alt="@chenmi319"></a><a href="https://github.com/JiwaniZakir"><img src="https://avatars.githubusercontent.com/JiwaniZakir" width="40" alt="@JiwaniZakir"></a><a href="https://github.com/qistchan"><img src="https://avatars.githubusercontent.com/qistchan" width="40" alt="@qistchan"></a><a href="https://github.com/Cassius0924"><img src="https://avatars.githubusercontent.com/Cassius0924" width="40" alt="@Cassius0924"></a><a href="https://github.com/Xyhlon"><img src="https://avatars.githubusercontent.com/Xyhlon" width="40" alt="@Xyhlon"></a><a href="https://github.com/felipe-rodriguez-parra"><img src="https://avatars.githubusercontent.com/felipe-rodriguez-parra" width="40" alt="@felipe-rodriguez-parra"></a><a href="https://github.com/qirh"><img src="https://avatars.githubusercontent.com/qirh" width="40" alt="@qirh"></a><a href="https://github.com/TimurRakhmatullin86"><img src="https://avatars.githubusercontent.com/TimurRakhmatullin86" width="40" alt="@TimurRakhmatullin86"></a>
