import fs from 'fs';

import { CommitType, ValidConfig, resolvePromptPath } from './config.js';
import { KnownError } from './error.js';

import type { BranchIntent, ConventionProfile, TicketRef } from './commit-context/types.js';

export interface PromptOptions {
    locale: string;
    maxLength: number;
    type: CommitType;
    generate: number;
    systemPrompt?: string;
    systemPromptPath?: string;
    codeReviewPromptPath?: string;
    /** Replaces the whole code-review system prompt (a structured request, see AIServiceParams.structuredRequest) */
    reviewPromptOverride?: string;
    // Branch name, available as {vcs_branch} in custom prompt templates
    vcs_branch?: string;
    // Whether the target model is a reasoning model (o1, o3, gpt-5, deepseek-reasoner, etc.)
    isReasoning?: boolean;
}

export const DEFAULT_PROMPT_OPTIONS: PromptOptions = {
    locale: 'en',
    maxLength: 50,
    type: 'conventional',
    generate: 1,
    systemPrompt: '',
    systemPromptPath: '',
    codeReviewPromptPath: '',
    vcs_branch: '',
    isReasoning: false,
};

const commitTypeFormats: Record<CommitType, string> = {
    '': '<commit message>',
    conventional: `<type>(<optional scope>): <description>

[optional body]

[optional footer(s)]`,
    gitmoji: `:<emoji>:(<optional scope>): <description>

[optional body]

[optional footer(s)]`,
};

export const exampleCommitByType: Record<CommitType, string> = {
    '': '',
    conventional: `<type>(<optional scope>): <description>`,
    gitmoji: `:<emoji>: <description>`,
};

const specifyCommitFormat = (type: CommitType = 'conventional') => {
    if (type === '') {
        return '';
    }
    return `The commit message must be in format:\n${commitTypeFormats[type]}`;
};

/*
get from gitmoji.dev
[...document.getElementsByClassName("styles_gitmojiInfo__KXa8A")].map(data => {
    const key = data.querySelector("button").innerText;
    return { [`${key}`]: `${data.lastElementChild.textContent}` };
})
*/
const commitTypes: Record<CommitType, string> = {
    '': '',
    gitmoji: `\n${Object.entries({
        ':sparkles:': 'Introduce new features.',
        ':bug:': 'Fix a bug.',
        ':memo:': 'Add or update documentation.',
        ':art:': 'Improve structure / format of the code.',
        ':zap:': 'Improve performance.',
        ':fire:': 'Remove code or files.',
        ':ambulance:': 'Critical hotfix.',
        ':white_check_mark:': 'Add, update, or pass tests.',
        ':lock:': 'Fix security or privacy issues.',
        ':rocket:': 'Deploy stuff.',
        ':lipstick:': 'Add or update the UI and style files.',
        ':tada:': 'Begin a project.',
        ':recycle:': 'Refactor code.',
        ':wrench:': 'Add or update configuration files.',
        ':bulb:': 'Add or update comments in source code.',
        ':twisted_rightwards_arrows:': 'Merge branches.',
        // TODO:
        // ':closed_lock_with_key:': 'Add or update secrets.',
        // ':bookmark:': 'Release / Version tags.',
        // ':rotating_light:': 'Fix compiler / linter warnings.',
        // ':construction:': 'Work in progress.',
        // ':green_heart:': 'Fix CI Build.',
        // ':arrow_down:': 'Downgrade dependencies.',
        // ':arrow_up:': 'Upgrade dependencies.',
        // ':pushpin:': 'Pin dependencies to specific versions.',
        // ':construction_worker:': 'Add or update CI build system.',
        // ':chart_with_upwards_trend:': 'Add or update analytics or track code.',
        // ':heavy_plus_sign:': 'Add a dependency.',
        // ':heavy_minus_sign:': 'Remove a dependency.',
        // ':hammer:': 'Add or update development scripts.',
        // ':globe_with_meridians:': 'Internationalization and localization.',
        // ':pencil2:': 'Fix typos.',
        // ':poop:': 'Write bad code that needs to be improved.',
        // ':rewind:': 'Revert changes.',
        // ':package:': 'Add or update compiled files or packages.',
        // ':alien:': 'Update code due to external API changes.',
        // ':truck:': 'Move or rename resources (e.g.: files, paths, routes).',
        // ':page_facing_up:': 'Add or update license.',
        // ':boom:': 'Introduce breaking changes.',
        // ':bento:': 'Add or update assets.',
        // ':wheelchair:': 'Improve accessibility.',
        // ':beers:': 'Write code drunkenly.',
        // ':speech_balloon:': 'Add or update text and literals.',
        // ':card_file_box:': 'Perform database related changes.',
        // ':loud_sound:': 'Add or update logs.',
        // ':mute:': 'Remove logs.',
        // ':busts_in_silhouette:': 'Add or update contributor(s).',
        // ':children_crossing:': 'Improve user experience / usability.',
        // ':building_construction:': 'Make architectural changes.',
        // ':iphone:': 'Work on responsive design.',
        // ':clown_face:': 'Mock things.',
        // ':egg:': 'Add or update an easter egg.',
        // ':see_no_evil:': 'Add or update a .gitignore file.',
        // ':camera_flash:': 'Add or update snapshots.',
        // ':alembic:': 'Perform experiments.',
        // ':mag:': 'Improve SEO.',
        // ':label:': 'Add or update types.',
        // ':seedling:': 'Add or update seed files.',
        // ':triangular_flag_on_post:': 'Add, update, or remove feature flags.',
        // ':goal_net:': 'Catch errors.',
        // ':dizzy:': 'Add or update animations and transitions.',
        // ':wastebasket:': 'Deprecate code that needs to be cleaned up.',
        // ':passport_control:': 'Work on code related to authorization, roles and permissions.',
        // ':adhesive_bandage:': 'Simple fix for a non-critical issue.',
        // ':monocle_face:': 'Data exploration/inspection.',
        // ':coffin:': 'Remove dead code.',
        // ':test_tube:': 'Add a failing test.',
        // ':necktie:': 'Add or update business logic.',
        // ':stethoscope:': 'Add or update healthcheck.',
        // ':bricks:': 'Infrastructure related changes.',
        // ':technologist:': 'Improve developer experience.',
        // ':money_with_wings:': 'Add sponsorships or money related infrastructure.',
        // ':thread:': 'Add or update code related to multithreading or concurrency.',
        // ':safety_vest:': 'Add or update code related to validation.',
    })
        .map(([key, value]) => `  - ${key}: ${value}`)
        .join('\n')}`,
    /**
     * References:
     * Commitlint:
     * https://github.com/conventional-changelog/commitlint/blob/18fbed7ea86ac0ec9d5449b4979b762ec4305a92/%40commitlint/config-conventional/index.js#L40-L100
     *
     * Conventional Changelog:
     * https://github.com/conventional-changelog/conventional-changelog/blob/d0e5d5926c8addba74bc962553dd8bcfba90e228/packages/conventional-changelog-conventionalcommits/writer-opts.js#L182-L193
     */
    conventional: `\n${Object.entries({
        docs: 'Documentation only changes',
        style: 'Changes that do not affect the meaning of the code (white-space, formatting, missing semi-colons, etc)',
        refactor: 'A code change that neither fixes a bug nor adds a feature',
        perf: 'A code change that improves performance',
        test: 'Adding missing tests or correcting existing tests',
        build: 'Changes that affect the build system or external dependencies',
        ci: 'Changes to CI configuration files, scripts',
        chore: "Other changes that don't modify src or test files",
        revert: 'Reverts a previous commit',
        feat: 'A new feature',
        fix: 'A bug fix',
    })
        .map(([key, value]) => `  - ${key}: ${value}`)
        .join('\n')}`,
};

const parseTemplate = (template: string, options: PromptOptions): string => {
    return template.replace(/{(\w+)}/g, (_, key) => {
        return (
            options[key as keyof PromptOptions]?.toString() || (DEFAULT_PROMPT_OPTIONS[key as keyof PromptOptions]?.toString() as string)
        );
    });
};

const getLocalizedExample = (type: CommitType, locale: string): { subject: string; body: string } => {
    const baseLocale = locale.split('-')[0].toLowerCase();

    const examples: Record<CommitType, Record<string, { subject: string; body: string }>> = {
        conventional: {
            en: {
                subject: 'fix(auth): fix bug in user authentication process',
                body: '- Update login function to handle edge cases\\n- Add additional error logging for debugging',
            },
            zh: {
                subject: 'fix(auth): 修复用户认证过程中的错误',
                body: '- 更新登录函数以处理边缘情况\\n- 添加额外的错误日志用于调试',
            },
            ja: {
                subject: 'fix(auth): ユーザー認証プロセスのバグを修正',
                body: '- エッジケースを処理するためにログイン機能を更新\\n- デバッグ用の追加エラーログを追加',
            },
            ko: {
                subject: 'fix(auth): 사용자 인증 프로세스의 버그 수정',
                body: '- 엣지 케이스를 처리하도록 로그인 함수 업데이트\\n- 디버깅을 위한 추가 오류 로깅 추가',
            },
            es: {
                subject: 'fix(auth): corregir error en el proceso de autenticación',
                body: '- Actualizar función de inicio de sesión para manejar casos extremos\\n- Agregar registro de errores adicional para depuración',
            },
            fr: {
                subject: "fix(auth): corriger un bug dans le processus d'authentification",
                body: "- Mettre à jour la fonction de connexion pour gérer les cas limites\\n- Ajouter une journalisation d'erreurs supplémentaire pour le débogage",
            },
            de: {
                subject: 'fix(auth): Fehler im Benutzerauthentifizierungsprozess beheben',
                body: '- Login-Funktion aktualisiert, um Randfälle zu behandeln\\n- Zusätzliche Fehlerprotokollierung für Debugging hinzugefügt',
            },
        },
        gitmoji: {
            en: {
                subject: ':sparkles: Add real-time chat feature',
                body: '- Implement WebSocket connection\\n- Add message encryption\\n- Include typing indicators',
            },
            zh: {
                subject: ':sparkles: 添加实时聊天功能',
                body: '- 实现WebSocket连接\\n- 添加消息加密\\n- 包含输入指示器',
            },
            ja: {
                subject: ':sparkles: リアルタイムチャット機能を追加',
                body: '- WebSocket接続を実装\\n- メッセージ暗号化を追加\\n- 入力インジケーターを含む',
            },
            ko: {
                subject: ':sparkles: 실시간 채팅 기능 추가',
                body: '- WebSocket 연결 구현\\n- 메시지 암호화 추가\\n- 입력 표시기 포함',
            },
            es: {
                subject: ':sparkles: Agregar función de chat en tiempo real',
                body: '- Implementar conexión WebSocket\\n- Agregar cifrado de mensajes\\n- Incluir indicadores de escritura',
            },
            fr: {
                subject: ':sparkles: Ajouter une fonctionnalité de chat en temps réel',
                body: '- Implémenter une connexion WebSocket\\n- Ajouter le chiffrement des messages\\n- Inclure des indicateurs de saisie',
            },
            de: {
                subject: ':sparkles: Echtzeit-Chat-Funktion hinzufügen',
                body: '- WebSocket-Verbindung implementieren\\n- Nachrichtenverschlüsselung hinzufügen\\n- Tippindikatoren einschließen',
            },
        },
        '': { en: { subject: '', body: '' } },
    };

    const typeExamples = examples[type] || examples[''];
    return typeExamples[baseLocale] || typeExamples['en'];
};

const defaultPrompt = (promptOptions: PromptOptions) => {
    const { type, maxLength, generate, locale } = promptOptions;

    return [
        `Generate exactly ${generate} ${type} commit message${generate !== 1 ? 's' : ''} from the provided git diff.`,
        '',
        `Language: ${locale}`,
        `Subject: max ${maxLength} chars, imperative mood, no period`,
        `Format:`,
        `${commitTypeFormats[type]}`,
        `Allowed types:${commitTypes[type]}`,
        '',
        `Rules:`,
        `- Extract scope from file paths or logical grouping (e.g., auth, api, ui)`,
        `- Focus on WHY the change was made, not just WHAT changed`,
        `- Body: only for complex changes (motivation, behavior comparison, breaking changes)`,
        `- Footer: issue references or BREAKING CHANGE if applicable`,
    ]
        .filter(Boolean)
        .join('\n');
};

/**
 * Prompt optimized for reasoning models (o1, o3, gpt-5, deepseek-reasoner, etc.).
 * These models perform internal chain-of-thought reasoning, so the prompt is:
 * - Goal-oriented rather than rule-heavy
 * - Emphasizes understanding intent (WHY) over surface-level changes (WHAT)
 * - Fewer constraints to let the model reason freely
 * - Still enforces output format for parsing
 */
const reasoningPrompt = (promptOptions: PromptOptions) => {
    const { type, maxLength, generate, locale } = promptOptions;

    return [
        `You are an expert developer writing ${type || ''} commit message${generate !== 1 ? 's' : ''} from a git diff.`,
        '',
        `Analyze the diff to understand:`,
        `1. What is the primary intent of these changes? (new feature, bug fix, refactor, etc.)`,
        `2. What is the scope? (which module, component, or system is affected?)`,
        `3. Are there any breaking changes or side effects?`,
        '',
        `Language: ${locale}`,
        `Subject: max ${maxLength} chars, imperative mood, no period`,
        type ? `Format: ${commitTypeFormats[type]}` : '',
        type ? `Allowed types:${commitTypes[type]}` : '',
        '',
        `Generate exactly ${generate} commit message${generate !== 1 ? 's' : ''}.`,
        `Prioritize explaining WHY the change was made over describing WHAT changed.`,
    ]
        .filter(Boolean)
        .join('\n');
};

const finalPrompt = (type: CommitType, generate: number, locale: string) => {
    const localizedExample = getLocalizedExample(type, locale);
    const hasTypedFormat = type === 'conventional' || type === 'gitmoji';

    const exampleJson = hasTypedFormat
        ? `\n[
  {"subject": "${localizedExample.subject}", "body": "${localizedExample.body}", "footer": ""}
]`
        : '';

    return [
        `\nRespond with a JSON array of exactly ${generate} object${generate !== 1 ? 's' : ''}:`,
        `- "subject": ${type} style commit message`,
        `- "body": detailed explanation (empty string if not needed)`,
        `- "footer": BREAKING CHANGE or issue refs (empty string if not needed)`,
        exampleJson ? `\nExample:${exampleJson}` : '',
        `\nReturn valid JSON only.`,
    ]
        .filter(Boolean)
        .join('\n');
};

export const generatePrompt = (promptOptions: PromptOptions) => {
    const { systemPrompt, systemPromptPath, type, generate, locale, isReasoning } = promptOptions;
    const suffix = finalPrompt(type, generate, locale);

    // Custom system prompt takes priority (user override)
    if (systemPrompt) {
        return `${parseTemplate(systemPrompt, promptOptions)}\n${suffix}`;
    }

    // Custom system prompt file
    if (systemPromptPath) {
        try {
            const systemPromptTemplate = fs.readFileSync(resolvePromptPath(systemPromptPath), 'utf-8');
            return `${parseTemplate(systemPromptTemplate, promptOptions)}\n${suffix}`;
        } catch (error) {
            // Fall through to default/reasoning prompt
        }
    }

    // Use reasoning-optimized prompt for reasoning models, default otherwise
    const basePrompt = isReasoning ? reasoningPrompt(promptOptions) : defaultPrompt(promptOptions);
    return `${basePrompt}\n${suffix}`;
};

/**
 * Embedded in a rendered code review that contains at least one critical item. The commit
 * flow reads it back to decide what to ask or warn about before committing.
 */
export const CRITICAL_ISSUES_MARKER = '<!-- HAS_CRITICAL_ISSUES -->';

export const isValidConventionalMessage = (message: string): boolean => {
    // TODO: check loosely for issue that message is not coming out
    // const conventionalReg =
    //     /^(build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test){1}(\([\w\-]+\))?(!)?: .{1,80}(\n|\r\n){2}(.*(\n|\r\n)*)*$/;
    const conventionalReg = /(build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)(\(.*\))?: .*$/;
    return conventionalReg.test(message);
};

export const isValidGitmojiMessage = (message: string): boolean => {
    const gitmojiCommitMessageRegex = /:\w*:/;
    return gitmojiCommitMessageRegex.test(message);
};

export const codeReviewPrompt = (promptOptions: PromptOptions) => {
    const { codeReviewPromptPath, locale, reviewPromptOverride } = promptOptions;

    if (reviewPromptOverride) {
        return reviewPromptOverride;
    }

    if (codeReviewPromptPath) {
        try {
            const codeReviewPromptTemplate = fs.readFileSync(resolvePromptPath(codeReviewPromptPath), 'utf-8');
            return `${parseTemplate(codeReviewPromptTemplate, promptOptions)}`;
        } catch (error) {
            // Fall through to default prompt
        }
    }

    return defaultCodeReviewPrompt(locale);
};

const defaultCodeReviewPrompt = (locale: string): string => {
    return [
        `Review the git diff and provide structured feedback as JSON.`,
        '',
        `Language: ${locale}`,
        `Severity: critical (must fix) | warning (should fix) | suggestion (nice to have) | praise (good practice)`,
        `Category: bug | security | performance | style | maintainability | other`,
        '',
        `Rules:`,
        `- Reference specific code and file paths from the diff`,
        `- Include a concrete suggestion for every issue`,
        `- Prioritize: critical > warning > suggestion`,
        '',
        `Respond with this JSON structure:`,
        `{"summary": "1-2 sentence assessment", "items": [{"severity": "...", "category": "...", "file": "path (optional)", "line": "number (optional)", "title": "max 80 chars", "description": "why it matters", "suggestion": "how to fix (empty string if N/A)"}]}`,
        '',
        `Return valid JSON only. Empty items array if no issues found.`,
    ].join('\n');
};

/**
 * System prompt for a split plan: group the units of renderUnits (src/utils/split/plan.ts) into
 * commits and write one message per group, in the configured language and commit format.
 */
export const splitPlanPrompt = (promptOptions: PromptOptions, maxCommits?: number): string => {
    const { type, locale, maxLength } = promptOptions;
    return [
        `You split one staged change into a sequence of small, atomic commits.`,
        '',
        `The diff is cut into units. Each unit starts with a line "### U<n> <path> (hunk|whole file)". A unit cannot be split further.`,
        '',
        `Rules:`,
        `- Put every unit in exactly one group. Leave none out and repeat none.`,
        `- A group is one logical change that stands on its own as a commit: a feature, a fix, a refactor, its tests, its docs.`,
        `- Keep units that depend on each other in one group, and order the groups so each commit builds on the ones before it.`,
        maxCommits ? `- Use at most ${maxCommits} groups.` : `- Prefer fewer groups when changes are tightly coupled.`,
        '',
        `Language: ${locale}`,
        `Subject: max ${maxLength} chars, imperative mood, no period`,
        type ? `Format: ${commitTypeFormats[type]}` : '',
        type ? `Allowed types:${commitTypes[type]}` : '',
        '',
        `Respond with this JSON structure:`,
        `{"groups": [{"units": ["U1", "U3"], "subject": "commit subject", "body": "why the change was made (empty string if not needed)"}]}`,
        '',
        `Return valid JSON only.`,
    ]
        .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
        .join('\n');
};

export const validateSystemPrompt = async (config: ValidConfig) => {
    if (config.systemPromptPath) {
        try {
            fs.readFileSync(resolvePromptPath(config.systemPromptPath), 'utf-8');
        } catch (error) {
            throw new KnownError(`Error reading system prompt file: ${config.systemPromptPath}, ${error}`);
        }
    }

    if (config.codeReview && config.codeReviewPromptPath) {
        try {
            fs.readFileSync(resolvePromptPath(config.codeReviewPromptPath), 'utf-8');
        } catch (error) {
            throw new KnownError(`Error reading code review prompt file: ${config.codeReviewPromptPath}, ${error}`);
        }
    }
};

export interface CommitContext {
    recentCommits?: string;
    branchName?: string;
    tickets?: TicketRef[];
    convention?: ConventionProfile;
    branchIntent?: BranchIntent;
}

const renderConvention = (convention: ConventionProfile): string => {
    const total = Object.values(convention.typeDistribution).reduce((sum, count) => sum + count, 0);
    const lines = [`## Repository Conventions (match these)`];

    if (convention.dominantType) {
        lines.push(`- Predominant style: ${convention.dominantType}`);
    }
    if (total > 0) {
        const types = Object.entries(convention.typeDistribution)
            .sort((a, b) => b[1] - a[1])
            .map(([type, count]) => `${type} (${Math.round((count / total) * 100)}%)`)
            .join(', ');
        lines.push(`- Common types: ${types}`);
    }
    if (convention.commonScopes.length > 0) {
        lines.push(`- Common scopes: ${convention.commonScopes.join(', ')}`);
    }
    lines.push(`- Typical subject length: ~${convention.avgSubjectLength} chars`);

    return lines.join('\n');
};

const renderTickets = (tickets: TicketRef[]): string => {
    const ids = tickets.map(ticket => ticket.id).join(', ');
    const hints = tickets.map(ticket => `"${ticket.footerHint}"`).join(', ');
    return `## Ticket Reference\nBranch references ${ids}. Add ${hints} to the footer if relevant.`;
};

const renderBranchIntent = (branchIntent: BranchIntent): string =>
    `## Branch Intent\nBranch prefix suggests commit type: ${branchIntent.type}`;

export const generateUserPrompt = (diff: string, requestType: 'commit' | 'review' = 'commit', context?: CommitContext): string => {
    const sections: string[] = [];

    if (context?.recentCommits) {
        sections.push(`## Recent Commits (for style reference)\n${context.recentCommits}`);
    }

    // Commit-message guidance is meaningless for a code-review response.
    if (requestType === 'commit') {
        if (context?.convention) {
            sections.push(renderConvention(context.convention));
        }
        if (context?.tickets && context.tickets.length > 0) {
            sections.push(renderTickets(context.tickets));
        }
        if (context?.branchIntent?.type) {
            sections.push(renderBranchIntent(context.branchIntent));
        }
    }

    if (context?.branchName) {
        sections.push(`## Branch\n${context.branchName}`);
    }

    const contextBlock = sections.length > 0 ? sections.join('\n\n') + '\n\n' : '';
    return `${contextBlock}\`\`\`diff\n${diff}\n\`\`\``;
};
