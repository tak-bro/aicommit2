# Health check

## How do I check that my AI providers work?

Use the `doctor` command to check the status of your configured AI providers and integrations:

```bash
aicommit2 doctor
```

Example output:

```
🩺 aicommit2 Health Check

Providers:
  ✅ OPENAI         API key configured
  ✅ OLLAMA         Running (Host: http://localhost:11434)
  ⏭️ ANTHROPIC      Not configured
  ⚠️ GEMINI         API key configured

Integrations:
  ✅ LAZYGIT        Integration configured (~/.config/lazygit/config.yml)

Summary: 3 healthy, 0 error, 1 warning, 1 skipped
```

Status icons:
- ✅ **Healthy**: Provider is properly configured
- ⚠️ **Warning**: Provider has issues (e.g., Ollama not running)
- ❌ **Error**: Provider configuration has errors
- ⏭️ **Skipped**: Provider is not configured
