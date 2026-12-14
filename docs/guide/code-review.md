# Code review

## How do I get an AI code review before committing?

aicommit2 includes an AI-powered code review feature that analyzes your staged changes before generating commit messages. When enabled, it provides structured feedback with severity levels and actionable suggestions.

### Enable Code Review

```bash
# Enable globally
aicommit2 config set codeReview=true

# Or enable for specific providers only
aicommit2 config set OPENAI.codeReview=true
aicommit2 config set ANTHROPIC.codeReview=true
```

### How It Works

When `codeReview` is enabled, the commit flow becomes:

1. **Stage changes** (`git add`)
2. **Run aicommit2** — code review runs automatically before commit message generation
3. **Review results** — AI analyzes the diff and returns structured feedback
4. **Confirm or abort** — choose to continue with the commit or fix issues first
5. **Generate commit messages** — proceeds as normal after confirmation

### Structured Review Output

Reviews are organized by severity and category:

- **Severity levels**: `critical`, `warning`, `suggestion`, `praise`
- **Categories**: `bug`, `security`, `performance`, `style`, `maintainability`, `other`

Each review item includes a title, description, file reference, and concrete suggestion for improvement. When critical issues are found, the confirmation prompt defaults to "No" to encourage fixing before committing.

### Custom Review Prompt

You can customize the code review prompt using a template file:

```bash
aicommit2 config set codeReviewPromptPath="/path/to/review-prompt.txt"
aicommit2 config set OPENAI.codeReviewPromptPath="/path/to/another-prompt.txt"
```

The template supports the same `{locale}`, `{type}`, `{generate}`, `{maxLength}` placeholders as the commit prompt.

> **NOTE**: When using a custom review prompt, the response format is plain text (not structured JSON). The structured severity/category output is only available with the default prompt.

> **WARNING**: Code review runs **in addition to** commit message generation, which means **API token usage roughly doubles** per commit. If multiple providers have `codeReview` enabled, each provider performs its own review. Monitor your token usage carefully, especially with large diffs.
