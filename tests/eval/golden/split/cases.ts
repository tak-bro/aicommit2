import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { execa } from 'execa';

import { SplitUnit } from '../../../../src/utils/split/hunks.js';

/** One golden case: a repo whose staged diff mixes several intended commits, and the intended commit of each unit */
export interface SplitCase {
    readonly name: string;
    readonly intended: number;
    /** Leaves dir as a repo whose index holds the mixed change; returns the intended commit of a unit */
    readonly build: (dir: string, source: string) => Promise<(unit: SplitUnit) => string>;
    /** Why the case cannot run in this checkout, if it cannot (a shallow clone lacks the history cases' commits) */
    readonly unavailable?: (source: string) => Promise<string | undefined>;
}

const git = async (dir: string, ...args: string[]): Promise<string> => (await execa('git', args, { cwd: dir })).stdout;

const initRepo = async (dir: string): Promise<void> => {
    await git(dir, 'init', '-q', '-b', 'main');
    await git(dir, 'config', 'user.email', 'eval@example.com');
    await git(dir, 'config', 'user.name', 'Eval');
    await git(dir, 'config', 'commit.gpgsign', 'false');
    await git(dir, 'config', 'core.hooksPath', '.git/hooks');
};

const put = async (dir: string, files: Record<string, string>): Promise<void> => {
    for (const [file, content] of Object.entries(files)) {
        await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
        await writeFile(path.join(dir, file), content);
    }
};

/** Base files committed, then every intended commit's files written and staged together */
const synthetic = async (
    dir: string,
    base: Record<string, string>,
    commits: Record<string, Record<string, string>>
): Promise<Map<string, string>> => {
    await initRepo(dir);
    await put(dir, base);
    await git(dir, 'add', '-A');
    await git(dir, 'commit', '-q', '-m', 'base');
    const owner = new Map<string, string>();
    for (const [label, files] of Object.entries(commits)) {
        await put(dir, files);
        Object.keys(files).forEach(file => owner.set(file, label));
    }
    await git(dir, 'add', '-A');
    return owner;
};

// Deterministic code-like text, so cases are the same on every run
const tsModule = (name: string, functions: number): string =>
    Array.from({ length: functions }, (_, index) =>
        [
            `/** ${name} step ${index}: keeps entry ${index} within its bounds */`,
            `export const ${name}Step${index} = (entries: Map<string, number>, key: string): number => {`,
            `    const current = entries.get(key) ?? ${index};`,
            `    if (current > ${index * 7 + 3}) {`,
            `        entries.delete(key);`,
            `        return ${index};`,
            '    }',
            `    entries.set(key, current + ${(index % 5) + 1});`,
            '    return current;',
            '};',
            '',
        ].join('\n')
    ).join('\n');

const tsTests = (name: string, cases: number): string =>
    [
        "import { expect, test } from 'manten';",
        '',
        ...Array.from({ length: cases }, (_, index) =>
            [
                `test('${name} step ${index} wraps at its bound', () => {`,
                '    const entries = new Map<string, number>();',
                `    expect(${name}Step${index}(entries, 'k')).toBe(${index});`,
                `    expect(entries.get('k')).toBe(${index + (index % 5) + 1});`,
                '});',
                '',
            ].join('\n')
        ),
    ].join('\n');

const prose = (topic: string, paragraphs: number): string =>
    Array.from({ length: paragraphs }, (_, index) =>
        [
            `## ${topic} ${index + 1}`,
            '',
            `The ${topic.toLowerCase()} keeps at most the configured number of entries and drops the oldest one first.`,
            `Set maxEntries to change the limit; entries older than ttlSeconds are dropped on the next read.`,
            '',
            '\x60\x60\x60sh',
            `aicommit2 config set maxEntries=${(index + 1) * 100}`,
            '\x60\x60\x60',
            '',
        ].join('\n')
    ).join('\n');

const lines = (count: number, make: (index: number) => string): string =>
    Array.from({ length: count }, (_, index) => make(index)).join('\n') + '\n';

const byPath =
    (owner: Map<string, string>) =>
    (unit: SplitUnit): string =>
        owner.get(unit.path) ?? 'unknown';

/** A window of real commits from this repository, each touching its own files, squashed into one staged change */
const history = (name: string, base: string, shas: readonly string[]): SplitCase => ({
    name,
    intended: shas.length,
    unavailable: async source => {
        const missing = await execa('git', ['cat-file', '-e', `${shas[shas.length - 1]}^{commit}`], { cwd: source, reject: false });
        return missing.exitCode === 0 ? undefined : 'history not available (shallow clone?)';
    },
    build: async (dir, source) => {
        await execa('git', ['clone', '-q', '--no-checkout', source, dir]);
        await git(dir, 'config', 'user.email', 'eval@example.com');
        await git(dir, 'config', 'user.name', 'Eval');
        await git(dir, 'config', 'commit.gpgsign', 'false');
        await git(dir, 'config', 'core.hooksPath', '.git/hooks');
        await git(dir, 'checkout', '-q', '--detach', base);
        // Adjacent commits only: a commit between them would mix its changes into the case unlabeled
        for (const [index, sha] of shas.entries()) {
            const parent = await git(dir, 'rev-parse', `${sha}^`);
            const expected = await git(dir, 'rev-parse', index === 0 ? base : shas[index - 1]);
            if (parent !== expected) {
                throw new Error(`${name}: ${sha} does not follow ${index === 0 ? base : shas[index - 1]}`);
            }
        }
        await git(dir, 'read-tree', shas[shas.length - 1]);
        await git(dir, 'checkout-index', '-a', '-f');
        const owner = new Map<string, string>();
        for (const sha of shas) {
            for (const file of (await git(dir, 'diff-tree', '--no-commit-id', '--name-only', '-r', sha)).split('\n').filter(Boolean)) {
                owner.set(file, sha.slice(0, 8));
            }
        }
        return byPath(owner);
    },
});

export const CASES: readonly SplitCase[] = [
    history('history: config option + README', '82ecbc983b^', ['82ecbc983b', '88fa7671a1']),
    history('history: docs, a CLI fix and a chore', '88fa7671a1^', ['88fa7671a1', '5f07927a19', '6ccf238dbc']),
    history('history: a provider and the GitHub templates', '9e9d00d18a^', ['9e9d00d18a', '97c1de4a2f']),
    history('history: two fixes', '1a9e8a65b5^', ['1a9e8a65b5', '3b91852313']),
    {
        name: 'synthetic: feature with tests, docs apart',
        intended: 2,
        build: async dir =>
            byPath(
                await synthetic(
                    dir,
                    { 'src/index.ts': "export const VERSION = '1.0.0';\n" },
                    {
                        feat: { 'src/greet.ts': tsModule('greet', 4), 'tests/greet.test.ts': tsTests('greet', 4) },
                        docs: { 'docs/greet.md': prose('Greeting', 3) },
                    }
                )
            ),
    },
    {
        name: 'synthetic: a fix and a rename in one file',
        intended: 2,
        build: async dir => {
            const before = lines(120, index =>
                index === 20
                    ? '    for (let i = 0; i <= len; i++) {'
                    : index === 90
                      ? '    const tmp = read(source);'
                      : `    // parser line ${index}`
            );
            const after = before.replace('i <= len', 'i < len').replace('const tmp = read(source);', 'const buffer = read(source);');
            await synthetic(dir, { 'src/parser.ts': before }, { both: { 'src/parser.ts': after } });
            return unit => (unit.body.includes('buffer') ? 'refactor' : 'fix');
        },
    },
    {
        name: 'synthetic 2,000+ lines: cache module, tests, config rename, docs',
        intended: 5,
        build: async dir => {
            const config = lines(80, index => (index % 20 === 5 ? '    cacheSize: 100,' : `    option${index}: ${index},`));
            const server = lines(60, index => (index % 25 === 3 ? '    const limit = config.cacheSize;' : `    // server line ${index}`));
            return byPath(
                await synthetic(
                    dir,
                    {
                        'src/config.ts': config,
                        'src/server.ts': server,
                        'README.md': '# demo\n\nA demo service.\n',
                        'package.json': '{\n  "name": "demo",\n  "version": "1.0.0"\n}\n',
                    },
                    {
                        'feat(cache)': {
                            'src/cache/lru.ts': tsModule('lru', 50),
                            'src/cache/ttl.ts': tsModule('ttl', 45),
                            'src/cache/index.ts': "export * from './lru.js';\nexport * from './ttl.js';\n",
                        },
                        'test(cache)': { 'tests/cache/lru.test.ts': tsTests('lru', 50), 'tests/cache/ttl.test.ts': tsTests('ttl', 45) },
                        'refactor(config)': {
                            'src/config.ts': config.split('cacheSize').join('maxEntries'),
                            'src/server.ts': server.split('cacheSize').join('maxEntries'),
                        },
                        'docs(cache)': {
                            'docs/cache.md': prose('Cache', 55),
                            'README.md': '# demo\n\nA demo service with an in-memory cache. See docs/cache.md.\n',
                        },
                        'chore(release)': { 'package.json': '{\n  "name": "demo",\n  "version": "1.1.0"\n}\n' },
                    }
                )
            );
        },
    },
];
