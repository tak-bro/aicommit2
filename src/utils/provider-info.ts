// Provider metadata shared by the setup wizard and the generated docs (scripts/docs/generate.ts)
export interface ProviderInfo {
    displayName: string;
    authType: 'api-key' | 'cookie' | 'none' | 'complex';
    envKeyHint?: string;
    defaultModel?: string;
    setupNotes?: string;
}

export const PROVIDER_INFO: Record<string, ProviderInfo> = {
    OPENAI: {
        displayName: 'OpenAI (ChatGPT)',
        authType: 'api-key',
        envKeyHint: 'OPENAI_API_KEY',
        defaultModel: 'gpt-4o-mini',
    },
    COPILOT_SDK: {
        displayName: 'GitHub Copilot SDK (Preview)',
        authType: 'none',
        defaultModel: 'gpt-4.1',
        setupNotes:
            'Uses local Copilot SDK auth flow (via Copilot CLI session), not GitHub Models API keys. Install/authenticate Copilot CLI first.',
    },
    OPENROUTER: {
        displayName: 'OpenRouter',
        authType: 'api-key',
        envKeyHint: 'OPENROUTER_API_KEY',
        defaultModel: 'openrouter/auto',
        setupNotes:
            'OpenRouter supports many upstream models. Keep openrouter/auto, choose a specific model slug, or set free to race JSON-capable free models.',
    },
    ANTHROPIC: {
        displayName: 'Anthropic (Claude)',
        authType: 'api-key',
        envKeyHint: 'ANTHROPIC_API_KEY',
        defaultModel: 'claude-sonnet-4-20250514',
    },
    GEMINI: {
        displayName: 'Google Gemini',
        authType: 'api-key',
        envKeyHint: 'GEMINI_API_KEY',
        defaultModel: 'gemini-1.5-flash',
    },
    OLLAMA: {
        displayName: 'Ollama (Local)',
        authType: 'none',
        defaultModel: 'llama3.2',
        setupNotes: 'Ollama runs locally — no API key needed. Make sure Ollama is running.',
    },
    GROQ: {
        displayName: 'Groq',
        authType: 'api-key',
        envKeyHint: 'GROQ_API_KEY',
        defaultModel: 'llama-3.3-70b-versatile',
    },
    DEEPSEEK: {
        displayName: 'DeepSeek',
        authType: 'api-key',
        envKeyHint: 'DEEPSEEK_API_KEY',
        defaultModel: 'deepseek-v4-flash',
    },
    MISTRAL: {
        displayName: 'Mistral AI',
        authType: 'api-key',
        envKeyHint: 'MISTRAL_API_KEY',
        defaultModel: 'mistral-small-latest',
    },
    CODESTRAL: {
        displayName: 'Codestral',
        authType: 'api-key',
        envKeyHint: 'CODESTRAL_API_KEY',
        defaultModel: 'codestral-latest',
    },
    COHERE: {
        displayName: 'Cohere',
        authType: 'api-key',
        envKeyHint: 'COHERE_API_KEY',
        defaultModel: 'command-r-plus',
    },
    PERPLEXITY: {
        displayName: 'Perplexity',
        authType: 'api-key',
        envKeyHint: 'PERPLEXITY_API_KEY',
        defaultModel: 'sonar',
    },
    GITHUB_MODELS: {
        displayName: 'GitHub Models',
        authType: 'api-key',
        envKeyHint: 'GITHUB_MODELS_API_KEY',
        defaultModel: 'openai/gpt-4o-mini',
        setupNotes: 'Use a GitHub personal access token (including github_pat_...). Run `aic2 github-login` for browser-based auth.',
    },
    HUGGINGFACE: {
        displayName: 'Hugging Face',
        authType: 'cookie',
        defaultModel: 'CohereForAI/c4ai-command-r-plus',
        setupNotes: 'Requires a Hugging Face cookie for authentication.',
    },
    BEDROCK: {
        displayName: 'AWS Bedrock',
        authType: 'complex',
        setupNotes: 'Requires AWS credentials. Configure via AWS CLI or set region + access keys.',
    },
};
