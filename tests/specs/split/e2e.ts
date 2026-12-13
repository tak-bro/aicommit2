import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { expect, testSuite } from 'manten';

import { PLAN_GROUPS, createSplitRepo, failOnRun } from './cli-harness.js';

export default testSuite(({ describe }) => {
    describe('aicommit2 split (built CLI)', ({ test }) => {
        test('split -y makes one commit per planned group with hooks, holding exactly the staged diff', async () => {
            const repo = await createSplitRepo();
            try {
                const worktree = await repo.readFile('a.txt');
                await repo.hook('pre-commit', 'echo ran >> .git/hook-runs');
                const result = await repo.split('-y');
                expect(result.exitCode).toBe(0);
                expect((await repo.git('log', '--format=%s', '-3')).split('\n')).toEqual([
                    'fix: tag the late a line',
                    'feat: add new.txt',
                    'feat: tag the first a line and b',
                ]);
                expect(await repo.git('log', '-1', '--format=%b', 'HEAD~2')).toMatch('Both lines mark the same release.');
                expect(await repo.git('rev-parse', 'HEAD~3')).toBe(repo.base);
                expect(await repo.git('rev-parse', 'HEAD^{tree}')).toBe(repo.stagedTree);
                expect(await repo.git('diff', '--cached', '--name-only')).toBe('');
                expect(await repo.readFile('a.txt')).toBe(worktree);
                expect((await repo.readFile('.git/hook-runs')).trim().split('\n')).toHaveLength(3);
                expect(result.all).toMatch('3 commits');
            } finally {
                await repo.close();
            }
        });

        test('a failing hook stops with the rest staged; split --continue finishes', async () => {
            const repo = await createSplitRepo();
            try {
                await repo.hook('pre-commit', failOnRun(2));
                const stopped = await repo.split('-y');
                expect(stopped.exitCode).toBe(1);
                expect(stopped.all).toMatch('--continue');
                expect(await repo.git('rev-parse', 'HEAD~1')).toBe(repo.base);
                expect(await repo.git('write-tree')).toBe(repo.stagedTree);
                const blocked = await repo.split('-y');
                expect(blocked.exitCode).toBe(1);
                expect(blocked.all).toMatch('--continue');
                const finished = await repo.split('--continue', '-y');
                expect(finished.exitCode).toBe(0);
                expect(await repo.git('rev-parse', 'HEAD^{tree}')).toBe(repo.stagedTree);
                expect(await repo.git('rev-list', '--count', 'HEAD')).toBe('4');
            } finally {
                await repo.close();
            }
        });

        test('split --abort drops a stopped split and keeps the staged changes', async () => {
            const repo = await createSplitRepo();
            try {
                await repo.hook('pre-commit', failOnRun(1));
                expect((await repo.split('-y')).exitCode).toBe(1);
                const aborted = await repo.split('--abort');
                expect(aborted.exitCode).toBe(0);
                expect(await repo.git('write-tree')).toBe(repo.stagedTree);
                const nothing = await repo.split('--continue', '-y');
                expect(nothing.exitCode).toBe(1);
                expect(nothing.all).toMatch('No stopped split');
            } finally {
                await repo.close();
            }
        });

        test('from a subdirectory, the commits still hold the staged changes outside it', async () => {
            const repo = await createSplitRepo(
                (units, body) => {
                    const ids = (file: string): string[] => units.filter(unit => unit.path === file).map(unit => unit.id);
                    const groups = PLAN_GROUPS(units.filter(unit => unit.path !== 'sub/inner.txt'));
                    groups[1].units.push(...ids('sub/inner.txt'));
                    return JSON.stringify({ groups });
                },
                async (dir, git) => {
                    await mkdir(path.join(dir, 'sub'));
                    await writeFile(path.join(dir, 'sub', 'inner.txt'), 'inner\n');
                    await git('add', 'sub/inner.txt');
                }
            );
            try {
                const result = await repo.run(['-y'], { subdir: 'sub' });
                expect(result.exitCode).toBe(0);
                expect(await repo.git('rev-parse', 'HEAD^{tree}')).toBe(repo.stagedTree);
                expect(await repo.git('diff', '--cached', '--name-only')).toBe('');
                expect((await repo.git('show', '--name-only', '--format=', 'HEAD~1')).split('\n').sort()).toEqual([
                    'new.txt',
                    'sub/inner.txt',
                ]);
            } finally {
                await repo.close();
            }
        });

        test('a provider with an unusable answer does not stop the plan of another', async () => {
            const repo = await createSplitRepo((units, body) =>
                body.includes('"model":"m1"') ? 'I cannot help with that.' : JSON.stringify({ groups: PLAN_GROUPS(units) })
            );
            try {
                const result = await repo.split('-y');
                expect(result.exitCode).toBe(0);
                expect(await repo.git('rev-list', '--count', 'HEAD')).toBe('4');
                expect(await repo.git('rev-parse', 'HEAD^{tree}')).toBe(repo.stagedTree);
            } finally {
                await repo.close();
            }
        });

        test('-s commits without asking; without -y or -s and no terminal, nothing is committed', async () => {
            const repo = await createSplitRepo();
            try {
                const unasked = await repo.run([], { input: '' });
                expect(unasked.exitCode).toBe(1);
                expect(await repo.git('rev-parse', 'HEAD')).toBe(repo.base);
                expect(await repo.git('write-tree')).toBe(repo.stagedTree);
                const auto = await repo.split('-s');
                expect(auto.exitCode).toBe(0);
                expect(await repo.git('rev-list', '--count', 'HEAD')).toBe('4');
            } finally {
                await repo.close();
            }
        });

        test('bad input is refused before any provider is asked', async () => {
            const repo = await createSplitRepo();
            try {
                for (const value of ['0', '-2', '1.5', 'x']) {
                    const result = await repo.split('-y', '--max-commits', value);
                    expect(result.exitCode).toBe(1);
                    expect(result.all).toMatch('--max-commits');
                }
                const conflicting = await repo.split('--continue', '--abort');
                expect(conflicting.exitCode).toBe(1);
                await repo.git('reset', '-q');
                await repo.git('add', 'new.txt');
                const single = await repo.split('-y');
                expect(single.exitCode).toBe(1);
                expect(single.all).toMatch('nothing to split');
                expect(repo.server.bodies).toHaveLength(0);
            } finally {
                await repo.close();
            }
        });
    });
});
