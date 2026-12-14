import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

import { expect, testSuite } from 'manten';

import {
    HelpCapture,
    captureHelp,
    findDrift,
    normalizeHelp,
    parseCommands,
    renderDefault,
    renderDocs,
    renderHelp,
    writeDocs,
} from '../../../scripts/docs/generate.js';
import { isPublished, providerDocPath } from '../../../scripts/docs/site-paths.js';
import { BUILTIN_SERVICES } from '../../../src/utils/config.js';

const root = process.cwd();
const ESC = String.fromCharCode(27);

const fakeHelp: HelpCapture = async args => {
    if (args.length === 0) {
        return 'USAGE:\n  aicommit2 [flags...]\n\nCOMMANDS:\n  config      Manage configuration settings\n  stats       View statistics\n\nFLAGS:\n  -h';
    }
    if (args.length === 1 && args[0] === 'config') {
        return 'COMMANDS:\n  set         Set configuration values.\n';
    }
    return `help for ${args.join(' ')}`;
};

export default testSuite(({ describe }) => {
    describe('docs generator', ({ test }) => {
        test('normalizeHelp drops tool warnings and the version header', () => {
            const raw = `{\n  id: 'unsupported-require-call',\n  file: '/abs/path'\n}\naicommit2 config v1.2.3\n\nManage configuration   \n${ESC}[1mUSAGE:${ESC}[22m`;
            expect(normalizeHelp(raw)).toBe('Manage configuration\nUSAGE:');
        });

        test('help capture is byte-stable across runs', async () => {
            const capture = captureHelp(root);
            const [first, second] = await Promise.all([capture(['stats']), capture(['stats'])]);
            expect(first).toBe(second);
            expect(first).toMatch('USAGE');
            expect(first).not.toMatch('unsupported-require-call');
            expect(first).not.toMatch(root);
        });

        test('every builtin provider and every command gets a page', async () => {
            const docs = await renderDocs(root, fakeHelp);
            for (const service of BUILTIN_SERVICES) {
                const page = docs.get(providerDocPath(service)) ?? '';
                expect(page).toMatch('<!-- docs:facts:start -->');
                expect(page).toMatch(`| Config section | \`${service}\` |`);
            }
            expect(parseCommands(await fakeHelp([])).map(command => command.name)).toEqual(['config', 'stats']);
            for (const rel of ['aicommit2', 'config', 'stats', 'config-set']) {
                expect(docs.has(`docs/reference/cli/${rel}.md`)).toBe(true);
            }
            expect(docs.get('llms.txt')).toMatch('(https://tak-bro.github.io/aicommit2/providers/openai/)');
            expect(docs.get('llms.txt')).toMatch('(https://tak-bro.github.io/aicommit2/reference/cli/config-set/)');
        });

        test('CLI help renders as usage, a flag table with defaults, and examples', () => {
            const help = [
                'Rewrite a commit',
                '',
                'USAGE:',
                '  aicommit2 rewrite [flags...]',
                '',
                'COMMANDS:',
                '  set         Set configuration values.',
                '',
                'FLAGS - MESSAGE OPTIONS:',
                '    -g, --generate <number>        Number of messages (default: 1)',
                '',
                '  BEHAVIOR:',
                '    -y, --confirm                  Skip confirmation | fast (default: false)',
                '        --watch-commit',
                '',
                'EXAMPLES:',
                '  aicommit2 rewrite -g 3',
            ].join('\n');
            const md = renderHelp(help, ['config']);
            expect(md).toMatch('## Usage\n\n```sh\naicommit2 rewrite [flags...]\n```');
            expect(md).toMatch('| [`set`](config-set.md) | Set configuration values. |');
            expect(md).toMatch('### Message options\n\n| Flag | Default | Description |');
            expect(md).toMatch('| `-g, --generate <number>` | `1` | Number of messages |');
            expect(md).toMatch('### Behavior');
            expect(md).toMatch('| `-y, --confirm` | `false` | Skip confirmation \\| fast |');
            expect(md).toMatch('| `--watch-commit` | - | |');
            expect(md).toMatch('## Examples\n\n```sh\naicommit2 rewrite -g 3\n```');
            expect(renderHelp('help for x', [])).toBe('```text\nhelp for x\n```');
        });

        test('a provider page opens with its setup command, quoted for the shell', async () => {
            const docs = await renderDocs(root, fakeHelp);
            const page = docs.get(providerDocPath('OPENAI')) ?? '';
            expect(page).toMatch('aicommit2 config set OPENAI.key="<your key>"');
            expect(page.indexOf('## How do I use')).toBeLessThan(page.indexOf('| Fact | Value |'));
        });

        test('environment values never reach the rendered docs', async () => {
            const clean = await renderDocs(root, fakeHelp);
            const canaries = {
                AWS_SECRET_ACCESS_KEY: 'LEAK_CANARY_SECRET',
                AWS_ACCESS_KEY_ID: 'LEAK_CANARY_ID',
                AWS_REGION: 'eu-leak-1',
                OPENAI_API_KEY: 'LEAK_CANARY_OPENAI',
            };
            const saved = Object.fromEntries(Object.keys(canaries).map(name => [name, process.env[name]]));
            Object.assign(process.env, canaries);
            try {
                const dirty = await renderDocs(root, fakeHelp);
                const all = [...dirty.values()].join('\n');
                expect(all).not.toMatch('LEAK_CANARY');
                expect(all).not.toMatch('eu-leak-1');
                expect(dirty).toEqual(clean);
            } finally {
                for (const [name, value] of Object.entries(saved)) {
                    if (value === undefined) {
                        delete process.env[name];
                    } else {
                        process.env[name] = value;
                    }
                }
            }
        });

        test('machine file paths are never published, URL paths are', () => {
            expect(renderDefault(() => '/opt/xdg-state/aicommit2/logs/aicommit2-%DATE%.log', 'logFilePath')).toBe(
                '(platform-specific path)'
            );
            expect(renderDefault(() => 'C:\\Users\\someone\\AppData\\Local\\x.log', 'exceptionLogFilePath')).toBe(
                '(platform-specific path)'
            );
            expect(renderDefault(() => path.join(homedir(), '.config', 'x'), 'anything')).toBe('(platform-specific path)');
            expect(renderDefault(() => '/v1/chat/completions', 'path')).toBe('`"/v1/chat/completions"`');
            expect(renderDefault(() => '', 'systemPromptPath')).toBe('—');
        });

        test('config reference keeps URL path defaults', async () => {
            const docs = await renderDocs(root, fakeHelp);
            expect(docs.get('docs/reference/config.md')).toMatch('| `OPENAI.path` | `"/v1/chat/completions"` |');
        });

        test('only allowlisted docs are published', () => {
            expect(isPublished('docs/providers/openai.md')).toBe(true);
            expect(isPublished('docs/reference/cli/config-set.md')).toBe(true);
            expect(isPublished('docs/aeo-baseline.md')).toBe(false);
            expect(isPublished('docs/adr/0001-progress-over-settled-requests.md')).toBe(false);
            expect(isPublished('docs/internal-notes.md')).toBe(false);
        });

        test('auth facts come from the source only', async () => {
            const docs = await renderDocs(root, fakeHelp);
            const claudeCode = docs.get(providerDocPath('CLAUDE_CODE')) ?? '';
            expect(claudeCode).toMatch('| Authentication | Your local CLI login |');
            expect(claudeCode).toMatch('aicommit2 config set CLAUDE_CODE.model=');
            expect(claudeCode).not.toMatch('How do I use CLAUDE_CODE with');
            expect(docs.get(providerDocPath('OLLAMA'))).toMatch('| Authentication | None required |');
        });

        test('generated files pass the end-of-file and trailing-whitespace hooks', async () => {
            const docs = await renderDocs(root, fakeHelp);
            for (const [rel, content] of docs) {
                expect(content.endsWith('\n') && !content.endsWith('\n\n')).toBe(true);
                if (rel.endsWith('.txt')) {
                    expect(content.split('\n').some(line => line !== line.trimEnd())).toBe(false);
                }
            }
        });

        test('rendering twice gives the same facts block, not a second one', async () => {
            const docs = await renderDocs(root, fakeHelp);
            const dir = await mkdtemp(path.join(tmpdir(), 'aic2-docs-'));
            try {
                await writeDocs(dir, docs);
                const again = await renderDocs(dir, fakeHelp);
                const page = again.get(providerDocPath('OPENAI')) ?? '';
                expect(page.split('<!-- docs:facts:start -->').length).toBe(2);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('drift reports stale, missing and orphan files', async () => {
            const docs = await renderDocs(root, fakeHelp);
            const dir = await mkdtemp(path.join(tmpdir(), 'aic2-docs-'));
            try {
                await writeDocs(dir, docs);
                expect(await findDrift(dir, docs)).toEqual([]);

                const stale = providerDocPath('OLLAMA');
                await writeFile(path.join(dir, stale), `${await readFile(path.join(dir, stale), 'utf8')}\nedited by hand\n`);
                await rm(path.join(dir, 'llms.txt'));
                await writeFile(path.join(dir, 'docs/reference/cli/removed-command.md'), 'old');

                expect((await findDrift(dir, docs)).sort()).toEqual(
                    ['missing: llms.txt', 'orphan: docs/reference/cli/removed-command.md', `stale: ${stale}`].sort()
                );
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });
    });
});
