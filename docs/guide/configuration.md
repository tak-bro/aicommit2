# Configuration

## How do I configure aicommit2?

aicommit2 supports configuration via command-line arguments, environment variables, and a configuration file. Settings are resolved in the following order of precedence:

1. Command-line arguments
2. Environment variables
3. Configuration file
4. Default values

### Configuration File Location

aicommit2 follows the [XDG Base Directory Specification](https://specifications.freedesktop.org/basedir-spec/latest/index.html) for its configuration file. The configuration file is named `config.ini` and is in INI format. It is resolved in the following order of precedence:

1. **`AICOMMIT_CONFIG_PATH` environment variable**: If this environment variable is set, its value is used as the direct path to the configuration file.
2. **`$XDG_CONFIG_HOME/aicommit2/config.ini`**: This is the primary XDG-compliant location. If `$XDG_CONFIG_HOME` is not set, it defaults to `~/.config/aicommit2/config.ini`.
3. **`~/.aicommit2`**: This is a legacy location maintained for backward compatibility.

The first existing file found in this order will be used. If no configuration file is found, aicommit2 will default to creating a new `config.ini` file in the `$XDG_CONFIG_HOME/aicommit2/` directory.

You can find the path of the currently loaded configuration file using the `config path` command:

```bash
aicommit2 config path
```

When a project config file is found (see below), `config path` still prints the global path on stdout and names the project file on stderr, so `$(aicommit2 config path)` keeps pointing at the writable global file.

### Environment Variable Expansion in Config File

You can use environment variables in your configuration file values. Both `$VAR` and `${VAR}` syntax are supported.

Example `config.ini`:

```ini
[OPENAI]
key=$OPENAI_API_KEY
url=${CUSTOM_API_URL}/v1
```

OpenRouter example:

```ini
logging=true
generate=1
locale=ru
maxTokens=4096
temperature=0.2

[OPENROUTER]
envKey=OPENROUTER_BASE_TOKEN
model=stepfun/step-3.5-flash:free
url=https://openrouter.ai
path=/api/v1/chat/completions
systemPromptPath=prompts/aicommit_prompt.txt
responseFormat.type=json_object
provider.allow_fallbacks=true
provider.require_parameters=false
```

If `systemPromptPath` is relative, it is resolved relative to the config file
location.
Nested OpenRouter objects such as `responseFormat` and `provider` can be written
directly in `config.ini` using dotted keys, or set with JSON via `aicommit2 config set`.

### Reading and Setting Configuration

- READ: `aicommit2 config get [<key> [<key> ...]]`
- SET: `aicommit2 config set <key>=<value>`
- DELETE: `aicommit2 config del <config-name>`
- VALIDATE: `aicommit2 config validate`

Example:

```bash
# Get all configurations
aicommit2 config get

# Get specific configuration
aicommit2 config get OPENAI
aicommit2 config get GEMINI.key

# Set configurations
aicommit2 config set OPENAI.generate=3 GEMINI.temperature=0.5

# Delete a configuration setting or section
aicommit2 config del OPENAI.key
aicommit2 config del GEMINI
aicommit2 config del timeout

# Check the configuration file
aicommit2 config validate
```

#### Validating the Configuration

A hand-edited `config.ini` can contain mistakes that a normal run stays silent about: a
section whose name is not uppercase is dropped entirely, and an option no provider
accepts is ignored. `aicommit2 config validate` reports them together with any invalid
values, and exits with a non-zero status when it finds an error. Values are checked after
environment variable expansion, so run it in the same environment your commits run in:

```
Config file: ~/.config/aicommit2/config.ini

✖ [openai]: Invalid section name, so the whole section is ignored. Names must be uppercase letters, numbers and underscores. Did you mean [OPENAI]?
! OPENAI.modell: Unknown option, silently ignored. Did you mean `model`?
✖ OPENAI.temperature: Invalid config property temperature: Must be decimal between 0 and 2

2 error(s), 1 warning(s)
```

### Environment Variables

You can configure API keys using environment variables. This is particularly useful for CI/CD environments or when you don't want to store keys in the configuration file.

```bash
# OpenAI
OPENAI_API_KEY="your-openai-key"
# Anthropic
ANTHROPIC_API_KEY="your-anthropic-key"
# Google
GEMINI_API_KEY="your-gemini-key"
# Mistral AI
MISTRAL_API_KEY="your-mistral-key"
CODESTRAL_API_KEY="your-codestral-key"
# Other Providers
COHERE_API_KEY="your-cohere-key"
GROQ_API_KEY="your-groq-key"
PERPLEXITY_API_KEY="your-perplexity-key"
DEEPSEEK_API_KEY="your-deepseek-key"
```

> **Note**: You can customize the environment variable name used for the API key with the `envKey` configuration property for each service.

Usage Example:

```bash
OPENAI_API_KEY="your-openai-key" ANTHROPIC_API_KEY="your-anthropic-key" aicommit2
```

> **Note**: Environment variables take precedence over configuration file settings.

### How to Configure in detail

_aicommit2_ offers flexible configuration options for all AI services, including support for specifying multiple models. You can configure settings via command-line arguments, environment variables, or a configuration file.

1. **Command-line arguments**: Use the format `--[Model].[Key]=value`.
   To specify multiple models, use the `--[Model].model=model1,model2` format.

   ```bash
   aicommit2 --OPENAI.locale="jp" --GEMINI.temperature="0.5" --OPENAI.model="gpt-4o-mini,gpt-3.5-turbo"
   ```

2. **Configuration file**: Refer to [Configuration File Location](#configuration-file-location) or use the `set` command.
   For array-like values like `model`, you can use either the `model=model1,model2` comma-separated syntax or the `model[]=` syntax for multiple entries. This applies to all AI services.

   ```ini
   # General Settings
   logging=true
   generate=2
   temperature=1.0

   # Model-Specific Settings
   [OPENAI]
   key="<your-api-key>"
   temperature=0.8
   generate=1
   model="gpt-4o-mini,gpt-3.5-turbo"
   systemPromptPath="<your-prompt-path>"

   [GEMINI]
   key="<your-api-key>"
   generate=5
   includeBody=true
   model="gemini-3-flash-preview,gemini-3.1-pro-preview"

   [OLLAMA]
   temperature=0.7
   model[]=llama3.2
   model[]=codestral
   ```

> The priority of settings is: **Command-line Arguments > Environment Variables > Model-Specific Settings > General Settings > Default Values**.

### Configuration Examples

```bash
aicommit2 config set \
  generate=2 \
  topP=0.8 \
  maxTokens=1024 \
  temperature=0.7 \
  OPENAI.key="sk-..." OPENAI.model="gpt-4o-mini" OPENAI.temperature=0.5 \
  ANTHROPIC.key="sk-..." ANTHROPIC.model="claude-sonnet-4-20250514" ANTHROPIC.maxTokens=2000 \
  MISTRAL.key="your-key" MISTRAL.model="mistral-small-latest"  \
  OLLAMA.model="llama3.2" OLLAMA.numCtx=4096 OLLAMA.watchMode=true
```

> 🔍 **Detailed Support Info**: Check each provider's documentation for specific limits and behaviors:
>
> - [OpenAI](../providers/openai.md)
> - [Anthropic Claude](../providers/anthropic.md)
> - [Gemini](../providers/gemini.md)
> - [Mistral & Codestral](../providers/mistral.md)
> - [Cohere](../providers/cohere.md)
> - [Groq](../providers/groq.md)
> - [Perplexity](../providers/perplexity.md)
> - [DeepSeek](../providers/deepseek.md)
> - [GitHub Models](../providers/github-models.md)
> - [OpenAI API Compatibility](../providers/compatible.md)
> - [Ollama](../providers/ollama.md)

## General Settings

For detailed information about all available settings, see the [General Settings documentation](../settings.md).

| Setting                | Description                                                         | Default      |
| ---------------------- | ------------------------------------------------------------------- | ------------ |
| `locale`               | Locale for the generated commit messages                            | en           |
| `generate`             | Number of commit messages to generate                               | 1            |
| `type`                 | Type of commit message (`conventional` / `gitmoji`)                 | conventional |
| `maxLength`            | Maximum character length of the commit subject                      | 50           |
| `timeout`              | Request timeout (milliseconds)                                      | 10000        |
| `temperature`          | Model's creativity (0.0 - 2.0)                                      | 0.7          |
| `maxTokens`            | Maximum number of tokens to generate                                | 1024         |
| `includeBody`          | Whether the commit message includes body                            | false        |
| `codeReview`           | Enable automated code review before commit                          | false        |
| `codeReviewPromptPath` | Path to custom code review prompt file                              | -            |
| `autoCopy`             | Auto-copy commit message to clipboard (commits normally)            | false        |
| `useStats`             | Enable usage statistics tracking                                    | true         |
| `excludeGenerated`     | Send lockfile/generated files by name only, without their diff      | true         |
| `statsDays`            | Days to retain statistics data (auto-cleanup)                       | 30           |
| `systemPromptPath`     | Path to custom system prompt file                                   | -            |
| `modelNameDisplay`     | Model name display in CLI labels (`none` / `short` / `full`)       | short        |
| `stream`               | **Experimental.** Enable streaming for real-time commit message generation | false        |
| `diffCompression`      | Diff compression mode (`auto` / `compact` / `none`)                 | auto         |
| `maxHunkLines`         | Max lines per hunk in compressed diff (0 = unlimited)               | 0            |
| `maxDiffLines`         | Max total lines in compressed diff (0 = unlimited)                  | 0            |
| `diffContext`           | Number of context lines in git diff (0-10)                          | 3            |

```bash
# Example: Set settings for a specific model
aicommit2 config set OPENAI.locale="jp"
aicommit2 config set GEMINI.temperature=0.5
aicommit2 config set ANTHROPIC.includeBody=true
```

> 👉 For all settings and detailed explanations, see [docs/settings.md](../settings.md)

### Available Settings by Model

|                           | timeout | temperature | maxTokens | topP | stream |
| :-----------------------: | :-----: | :---------: | :-------: | :--: | :----: |
|        **OpenAI**         |    ✓    |      ✓      |     ✓     |  ✓   |   ✓    |
|   **Anthropic Claude**    |    ✓    |      ✓      |     ✓     |  ✓   |   ✓    |
|        **Gemini**         |         |      ✓      |     ✓     |  ✓   |   ✓    |
|      **Mistral AI**       |    ✓    |      ✓      |     ✓     |  ✓   |        |
|       **Codestral**       |    ✓    |      ✓      |     ✓     |  ✓   |        |
|        **Cohere**         |    ✓    |      ✓      |     ✓     |  ✓   |        |
|         **Groq**          |    ✓    |      ✓      |     ✓     |  ✓   |   ✓    |
|      **Perplexity**       |    ✓    |      ✓      |     ✓     |  ✓   |        |
|       **DeepSeek**        |    ✓    |      ✓      |     ✓     |  ✓   |   ✓    |
|     **Github Models**     |    ✓    |      ✓      |     ✓     |  ✓   |        |
|        **Ollama**         |    ✓    |      ✓      |           |  ✓   |   ✓    |
| **OpenAI API-Compatible** |    ✓    |      ✓      |     ✓     |  ✓   |   ✓    |
