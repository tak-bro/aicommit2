# Logging

## Where does aicommit2 write its logs?

The application utilizes two distinct logging systems to provide comprehensive insights into its operations:

### 1. Application Logging (Winston)

This system handles general application logs and exceptions. Its behavior can be configured through the following settings in your `config.ini` file:

- **`logLevel`**:

  - **Description**: Specifies the minimum level for logs to be recorded. Messages with a level equal to or higher than the configured `logLevel` will be captured.
  - **Default**: `info`
  - **Supported Levels**: `error`, `warn`, `info`, `http`, `verbose`, `debug`, `silly`

- **`logFilePath`**:

  - **Description**: Defines the path to the main application log file. This setting supports date patterns (e.g., `%DATE%`) to automatically rotate log files daily.
  - **Default**: `logs/aicommit2-%DATE%.log` (relative to the application's state directory, typically `~/.local/state/aicommit2/logs` on Linux or `~/Library/Application Support/aicommit2/logs` on macOS).

- **`exceptionLogFilePath`**:

  - **Description**: Specifies the path to a dedicated log file for recording exceptions. Similar to `logFilePath`, it supports date patterns for daily rotation.
  - **Default**: `logs/exceptions-%DATE%.log` (relative to the application's state directory, typically `~/.local/state/aicommit2/logs` on Linux or `~/Library/Application Support/aicommit2/logs` on macOS).

### 2. AI Request/Response Logging

This system is specifically designed to log the prompts and responses exchanged with AI models for review and commit generation. These logs are stored in the application's dedicated logs directory.

- **Log Location**: These logs are stored in the same base directory as the application logs, which is determined by the system's state directory (e.g., `~/.local/state/aicommit2/logs` on Linux or `~/Library/Application Support/aicommit2/logs` on macOS).
- **File Naming**: Each AI log file is uniquely named using a combination of the date (`YYYY-MM-DD_HH-MM-SS`) and a hash of the git diff content, ensuring easy identification and chronological order.

### Enable/Disable Logging

The `logging` setting controls whether log files are generated. It can be configured both globally and for individual AI services:

- **Global `logging` setting**: When set in the general configuration, it controls the overall application logging (handled by Winston) and acts as a default for AI request/response logging.
- **Service-specific `logging` setting**: You can override the global `logging` setting for a particular AI service. If `logging` is set to `false` for a specific service, AI request/response logs will not be generated for that service, regardless of the global setting.

### Log Management

_aicommit2_ generates detailed logs for debugging and tracking AI requests. You can manage these log files using the built-in log commands:

#### View Log Files

```bash
# List all log files with details
aicommit2 log list

# Show logs directory path
aicommit2 log path
```

#### Open Log Directory

```bash
# Open logs directory in your file manager
aicommit2 log open
```

#### Clean Up Logs

```bash
# Remove all log files
aicommit2 log removeAll
```

#### Log File Information

- **Location**: Logs are stored in your system's state directory (usually `~/.local/state/aicommit2/logs` on Linux/macOS)
- **Content**: Each log file contains the git diff, system prompt, AI response, and metadata
- **Naming**: Files are named with timestamp and hash for easy identification
- **Size**: File sizes are displayed in human-readable format (B, KB, MB, GB)
