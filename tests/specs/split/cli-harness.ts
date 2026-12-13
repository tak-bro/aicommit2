import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { execa, execaNode } from 'execa';

import { MockServer, mockProvidersConfig, startMockServer } from './mock-server.js';
import { SplitUnit, parseStagedPatch, readStagedPatch } from '../../../src/utils/split/hunks.js';

const CLI = path.resolve('dist/cli.mjs');

const lines = (count: number, tag: string): string =>
    Array.from({ length: count }, (_, index) => `${tag} line ${index + 1}`).join('\n') + '\n';

const edit = (text: string, at: number[], tag: string): string =>
    text
        .split('\n')
        .map((line, index) => (at.includes(index) ? `${line} ${tag}` : line))
        .join('\n');

export interface RunResult {
    readonly exitCode: number | undefined;
    readonly stdout: string;
    readonly stderr: string;
    readonly all: string;
}

export interface SplitRepo {
    readonly dir: string;
    readonly units: readonly SplitUnit[];
    readonly stagedTree: string;
    readonly base: string;
    readonly server: MockServer;
    readonly git: (...args: string[]) => Promise<string>;
    readonly hook: (name: string, script: string) => Promise<void>;
    readonly split: (...args: string[]) => Promise<RunResult>;
    readonly run: (args: readonly string[], options?: RunOptions) => Promise<RunResult>;
    readonly readFile: (file: string) => Promise<string>;
    readonly close: () => Promise<void>;
}

export interface RunOptions {
    readonly subdir?: string;
    readonly input?: string;
    readonly env?: Readonly<Record<string, string>>;
}

/** Runs the built CLI's split command in dir with only the environment it needs */
export const createCliRunner =
    (dir: string, home: string, config: string) =>
    async (args: readonly string[], options: RunOptions = {}): Promise<RunResult> => {
        const result = await execaNode(CLI, ['split', ...args], {
            cwd: path.join(dir, options.subdir ?? ''),
            reject: false,
            all: true,
            input: options.input,
            // Only what the run needs: no provider key or global git config from the machine running the tests
            extendEnv: false,
            env: { PATH: process.env.PATH ?? '', HOME: home, USERPROFILE: home, AICOMMIT_CONFIG_PATH: config, ...options.env },
            nodeOptions: [],
        });
        return { exitCode: result.exitCode, stdout: result.stdout, stderr: result.stderr, all: result.all ?? '' };
    };

/** The three-group plan for the fixture below: the first a.txt hunk with b.txt, new.txt, then the second a.txt hunk */
export const PLAN_GROUPS = (units: readonly SplitUnit[]): Array<{ units: string[]; subject: string; body: string }> => {
    const ids = (file: string): string[] => units.filter(unit => unit.path === file).map(unit => unit.id);
    const [a1, a2] = ids('a.txt');
    return [
        { units: [a1, ...ids('b.txt')], subject: 'feat: tag the first a line and b', body: 'Both lines mark the same release.' },
        { units: ids('new.txt'), subject: 'feat: add new.txt', body: '' },
        { units: [a2], subject: 'fix: tag the late a line', body: '' },
    ];
};

/**
 * A repo with three groups' worth of staged changes and an unstaged edit, and the built CLI
 * pointed at two mock providers that answer every split request with answer(units)
 */
export const createSplitRepo = async (
    answer: (units: readonly SplitUnit[], body: string) => string = units => JSON.stringify({ groups: PLAN_GROUPS(units) }),
    /** Stage more before the units are read */
    prepare?: (dir: string, git: (...args: string[]) => Promise<string>) => Promise<void>
): Promise<SplitRepo> => {
    const dir = await mkdtemp(path.join(tmpdir(), 'aic2-split-e2e-'));
    const home = await mkdtemp(path.join(tmpdir(), 'aic2-split-home-'));
    const git = async (...args: string[]): Promise<string> => (await execa('git', args, { cwd: dir })).stdout;
    await git('init', '-q', '-b', 'main');
    await git('config', 'user.email', 'test@example.com');
    await git('config', 'user.name', 'Test');
    await git('config', 'commit.gpgsign', 'false');
    await git('config', 'core.hooksPath', '.git/hooks');
    const a = lines(40, 'a');
    await writeFile(path.join(dir, 'a.txt'), a);
    await writeFile(path.join(dir, 'b.txt'), lines(10, 'b'));
    await git('add', '-A');
    await git('commit', '-q', '-m', 'base');
    await writeFile(path.join(dir, 'a.txt'), edit(a, [2, 30], 'staged'));
    await writeFile(path.join(dir, 'b.txt'), edit(lines(10, 'b'), [4], 'staged'));
    await writeFile(path.join(dir, 'new.txt'), 'new\n');
    await git('add', '-A');
    await writeFile(path.join(dir, 'a.txt'), edit(edit(a, [2, 30], 'staged'), [15], 'unstaged'));
    await prepare?.(dir, git);
    const units = parseStagedPatch(await readStagedPatch(dir));
    const server = await startMockServer(body => (body.includes('atomic commits') ? answer(units, body) : '{}'));
    const config = path.join(home, 'config');
    await writeFile(config, `useStats=false\nlogging=false\n${mockProvidersConfig(server.url)}`);
    const hook = async (name: string, script: string): Promise<void> => {
        const file = path.join(dir, '.git', 'hooks', name);
        await writeFile(file, `#!/bin/sh\n${script}\n`);
        await chmod(file, 0o755);
    };
    const run = createCliRunner(dir, home, config);
    const split = (...args: string[]) => run(args);
    return {
        dir,
        units,
        stagedTree: await git('write-tree'),
        base: await git('rev-parse', 'HEAD'),
        server,
        git,
        hook,
        split,
        run,
        readFile: file => readFile(path.join(dir, file), 'utf8'),
        close: async () => {
            await server.close();
            await rm(dir, { recursive: true, force: true });
            await rm(home, { recursive: true, force: true });
        },
    };
};

/** The pre-commit hook fails on its Nth run only */
export const failOnRun = (run: number): string =>
    `n=$(cat .git/runs 2>/dev/null || echo 0); n=$((n+1)); echo $n > .git/runs; [ "$n" -ne ${run} ]`;
