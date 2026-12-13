import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { execa } from 'execa';
import { expect, testSuite } from 'manten';

import { abortGitSplit, continueGitSplit, pendingSplit, runGitSplit, statePath } from '../../../src/utils/split/git-split.js';
import { SplitUnit, buildPatch, parseStagedPatch, readStagedPatch } from '../../../src/utils/split/hunks.js';

const lines = (count: number, tag: string): string =>
    Array.from({ length: count }, (_, index) => `${tag} line ${index + 1}`).join('\n') + '\n';

const edit = (text: string, at: number[], tag: string): string =>
    text
        .split('\n')
        .map((line, index) => (at.includes(index) ? `${line} ${tag}` : line))
        .join('\n');

interface Repo {
    dir: string;
    git: (...args: string[]) => Promise<string>;
    hook: (name: string, script: string) => Promise<void>;
}

const createRepo = async (withBase = true): Promise<Repo> => {
    const dir = await mkdtemp(path.join(tmpdir(), 'aic2-gitsplit-'));
    const git = async (...args: string[]): Promise<string> => (await execa('git', args, { cwd: dir })).stdout;
    await git('init', '-q', '-b', 'main');
    await git('config', 'user.email', 'test@example.com');
    await git('config', 'user.name', 'Test');
    await git('config', 'commit.gpgsign', 'false');
    // Local hooks only: a global core.hooksPath on the test machine must not run here
    await git('config', 'core.hooksPath', '.git/hooks');
    const hook = async (name: string, script: string): Promise<void> => {
        const file = path.join(dir, '.git', 'hooks', name);
        await writeFile(file, `#!/bin/sh\n${script}\n`);
        await chmod(file, 0o755);
    };
    if (withBase) {
        await writeFile(path.join(dir, 'a.txt'), lines(40, 'a'));
        await writeFile(path.join(dir, 'b.txt'), lines(10, 'b'));
        await git('add', '-A');
        await git('commit', '-q', '-m', 'base');
    }
    return { dir, git, hook };
};

/** Stage three groups' worth of changes plus an unstaged edit; returns the groups and the staged tree */
const stageThreeGroups = async ({ dir, git }: Repo): Promise<{ groups: { message: string; patch: string }[]; stagedTree: string }> => {
    const a = lines(40, 'a');
    await writeFile(path.join(dir, 'a.txt'), edit(a, [2, 30], 'staged'));
    await writeFile(path.join(dir, 'b.txt'), edit(lines(10, 'b'), [4], 'staged'));
    await writeFile(path.join(dir, 'new.txt'), 'new\n');
    await git('add', '-A');
    await writeFile(path.join(dir, 'a.txt'), edit(edit(a, [2, 30], 'staged'), [15], 'unstaged'));
    const units = parseStagedPatch(await readStagedPatch(dir));
    const byPath = (file: string): SplitUnit[] => units.filter(unit => unit.path === file);
    const [a1, a2] = byPath('a.txt');
    const groups = [
        { message: 'feat: first a hunk and b', patch: buildPatch([a1, ...byPath('b.txt')]) },
        { message: 'feat: add new', patch: buildPatch(byPath('new.txt')) },
        { message: 'fix: second a hunk', patch: buildPatch([a2]) },
    ];
    return { groups, stagedTree: await git('write-tree') };
};

const exists = async (file: string): Promise<boolean> =>
    readFile(file).then(
        () => true,
        () => false
    );

// The pre-commit hook fails on its Nth run only
const failOnRun = (run: number): string => `n=$(cat .git/runs 2>/dev/null || echo 0); n=$((n+1)); echo $n > .git/runs; [ "$n" -ne ${run} ]`;

export default testSuite(({ describe }) => {
    describe('git split executor', ({ test }) => {
        test('commits every group in order with hooks, ends with a clean index and leaves unstaged edits alone', async () => {
            const repo = await createRepo();
            const { dir, git, hook } = repo;
            try {
                const { groups, stagedTree } = await stageThreeGroups(repo);
                const worktree = await readFile(path.join(dir, 'a.txt'), 'utf8');
                await hook('pre-commit', 'echo ran >> .git/hook-runs');
                const outcome = await runGitSplit(groups, { cwd: dir, stdio: 'pipe' });
                expect(outcome.ok).toBe(true);
                expect(outcome.commits).toHaveLength(3);
                expect((await git('log', '--format=%s', '-3')).split('\n')).toEqual([
                    'fix: second a hunk',
                    'feat: add new',
                    'feat: first a hunk and b',
                ]);
                expect(await git('show', '--name-only', '--format=', 'HEAD~1')).toBe('new.txt');
                expect(await git('rev-parse', 'HEAD^{tree}')).toBe(stagedTree);
                expect(await git('diff', '--cached', '--name-only')).toBe('');
                expect(await readFile(path.join(dir, 'a.txt'), 'utf8')).toBe(worktree);
                expect((await readFile(path.join(dir, '.git', 'hook-runs'), 'utf8')).trim().split('\n')).toHaveLength(3);
                expect(await exists(await statePath(dir))).toBe(false);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('a failing hook keeps earlier commits, stages the rest again, saves the plan, and --continue finishes', async () => {
            const repo = await createRepo();
            const { dir, git, hook } = repo;
            try {
                const { groups, stagedTree } = await stageThreeGroups(repo);
                const base = await git('rev-parse', 'HEAD');
                await hook('pre-commit', failOnRun(2));
                const stopped = await runGitSplit(groups, { cwd: dir, stdio: 'pipe' });
                expect(stopped.ok).toBe(false);
                expect(stopped.commits).toHaveLength(1);
                expect(!stopped.ok && stopped.failedMessage).toBe('feat: add new');
                expect(await git('rev-parse', 'HEAD~1')).toBe(base);
                // Nothing lost: HEAD plus the staged rest is still exactly what was staged
                expect(await git('write-tree')).toBe(stagedTree);
                expect((await pendingSplit(dir))?.map(group => group.message)).toEqual(['feat: add new', 'fix: second a hunk']);
                await expect(runGitSplit(groups, { cwd: dir, stdio: 'pipe' })).rejects.toThrow('--continue');
                const finished = await continueGitSplit({ cwd: dir, stdio: 'pipe' }, ['feat: add the new file']);
                expect(finished.ok).toBe(true);
                expect((await git('log', '--format=%s', '-3')).split('\n')).toEqual([
                    'fix: second a hunk',
                    'feat: add the new file',
                    'feat: first a hunk and b',
                ]);
                expect(await git('rev-parse', 'HEAD^{tree}')).toBe(stagedTree);
                expect(await git('diff', '--cached', '--name-only')).toBe('');
                expect(await pendingSplit(dir)).toBe(null);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('--continue refuses when HEAD moved or the staged changes differ, and accepts an interrupted commit', async () => {
            const repo = await createRepo();
            const { dir, git, hook } = repo;
            try {
                const { groups } = await stageThreeGroups(repo);
                await hook('pre-commit', failOnRun(1));
                expect((await runGitSplit(groups, { cwd: dir, stdio: 'pipe' })).ok).toBe(false);
                const stoppedTree = await git('write-tree');

                await writeFile(path.join(dir, 'extra.txt'), 'extra\n');
                await git('add', 'extra.txt');
                await expect(continueGitSplit({ cwd: dir, stdio: 'pipe' })).rejects.toThrow('staged changes differ');
                await git('rm', '-q', '--cached', 'extra.txt');

                // Killed during the hook: only the pending group is staged
                await git('read-tree', 'HEAD');
                await execa('git', ['apply', '--cached', '-'], { cwd: dir, input: groups[0].patch });
                const resumed = await continueGitSplit({ cwd: dir, stdio: 'pipe' });
                expect(resumed.ok).toBe(true);
                expect(await git('rev-parse', 'HEAD^{tree}')).toBe(stoppedTree);

                await rm(path.join(dir, '.git', 'runs'));
                await hook('pre-commit', failOnRun(1));
                const again = await stageThreeGroupsAgain(repo);
                expect((await runGitSplit(again, { cwd: dir, stdio: 'pipe' })).ok).toBe(false);
                await git('commit', '-q', '--allow-empty', '--no-verify', '-m', 'moved');
                await expect(continueGitSplit({ cwd: dir, stdio: 'pipe' })).rejects.toThrow('HEAD moved');
                await abortGitSplit(dir);
                expect(await pendingSplit(dir)).toBe(null);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('a hook that changes a commit still lets the rest commit on top of it', async () => {
            const repo = await createRepo();
            const { dir, git, hook } = repo;
            try {
                const { groups, stagedTree } = await stageThreeGroups(repo);
                await hook(
                    'pre-commit',
                    'n=$(cat .git/runs 2>/dev/null || echo 0); n=$((n+1)); echo $n > .git/runs; echo "stamp $n" > stamp.txt; git add stamp.txt'
                );
                const outcome = await runGitSplit(groups, { cwd: dir, stdio: 'pipe' });
                expect(outcome.ok).toBe(true);
                expect(await git('diff', '--cached', '--name-only')).toBe('');
                expect(await git('diff', '--name-only', stagedTree, 'HEAD')).toBe('stamp.txt');
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('when a hook rewrites lines a later group touches, the split stops with the rest staged as before', async () => {
            const repo = await createRepo();
            const { dir, git, hook } = repo;
            try {
                const { groups } = await stageThreeGroups(repo);
                const stagedTree = await git('write-tree');
                await hook('pre-commit', `[ -f .git/ran ] && exit 0; touch .git/ran; printf 'rewritten\\n' > a.txt; git add a.txt`);
                const outcome = await runGitSplit(groups, { cwd: dir, stdio: 'pipe' });
                expect(outcome.ok).toBe(false);
                expect(!outcome.ok && outcome.reason).toMatch('no longer apply');
                expect(outcome.commits).toHaveLength(1);
                expect(await git('write-tree')).toBe(stagedTree);
                expect((await pendingSplit(dir))?.map(group => group.message)).toEqual(['feat: add new', 'fix: second a hunk']);
                // --continue cannot apply the stale hunk either: it stops again with the index untouched
                const resumed = await continueGitSplit({ cwd: dir, stdio: 'pipe' });
                expect(resumed.ok).toBe(false);
                expect(!resumed.ok && resumed.reason).toMatch('no longer applies');
                expect(await git('write-tree')).toBe(stagedTree);
                expect(await pendingSplit(dir)).not.toBe(null);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('an error between resetting the index and committing puts every remaining group back', async () => {
            const repo = await createRepo();
            const { dir, git } = repo;
            try {
                const { groups, stagedTree } = await stageThreeGroups(repo);
                const onGroup = (index: number): void => {
                    if (index === 1) {
                        throw new Error('progress display failed');
                    }
                };
                await expect(runGitSplit(groups, { cwd: dir, stdio: 'pipe', onGroup })).rejects.toThrow('progress display failed');
                expect(await git('rev-list', '--count', 'HEAD')).toBe('2');
                expect(await git('write-tree')).toBe(stagedTree);
                expect((await pendingSplit(dir))?.map(group => group.message)).toEqual(['feat: add new', 'fix: second a hunk']);
                expect((await continueGitSplit({ cwd: dir, stdio: 'pipe' })).ok).toBe(true);
                expect(await git('rev-parse', 'HEAD^{tree}')).toBe(stagedTree);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('an unreadable saved plan names --abort, and --abort clears it', async () => {
            const repo = await createRepo();
            const { dir } = repo;
            try {
                const { groups } = await stageThreeGroups(repo);
                await writeFile(await statePath(dir), '{"version": 1, "groups": [');
                await expect(runGitSplit(groups, { cwd: dir, stdio: 'pipe' })).rejects.toThrow('--abort');
                await expect(continueGitSplit({ cwd: dir, stdio: 'pipe' })).rejects.toThrow('--abort');
                await abortGitSplit(dir);
                expect((await runGitSplit(groups, { cwd: dir, stdio: 'pipe' })).ok).toBe(true);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('--continue skips a pending group that committed just before an interrupt', async () => {
            const repo = await createRepo();
            const { dir, git, hook } = repo;
            try {
                const { groups, stagedTree } = await stageThreeGroups(repo);
                await hook('pre-commit', failOnRun(2));
                expect((await runGitSplit(groups, { cwd: dir, stdio: 'pipe' })).ok).toBe(false);
                // As if the commit of group 2 went through and the process died before restaging the rest
                await git('read-tree', 'HEAD');
                await execa('git', ['apply', '--cached', '-'], { cwd: dir, input: groups[1].patch });
                await git('commit', '-q', '--no-verify', '-m', 'feat: add new');
                expect((await pendingSplit(dir))?.map(group => group.message)).toEqual(['fix: second a hunk']);
                const resumed = await continueGitSplit({ cwd: dir, stdio: 'pipe' }, ['fix: tag the late a line']);
                expect(resumed.ok).toBe(true);
                expect(resumed.commits).toHaveLength(1);
                expect((await git('log', '--format=%s', '-3')).split('\n')).toEqual([
                    'fix: tag the late a line',
                    'feat: add new',
                    'feat: first a hunk and b',
                ]);
                expect(await git('rev-parse', 'HEAD^{tree}')).toBe(stagedTree);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('works on a branch with no commits yet', async () => {
            const repo = await createRepo(false);
            const { dir, git } = repo;
            try {
                await writeFile(path.join(dir, 'one.txt'), 'one\n');
                await writeFile(path.join(dir, 'two.txt'), 'two\n');
                await git('add', '-A');
                const stagedTree = await git('write-tree');
                const units = parseStagedPatch(await readStagedPatch(dir));
                const outcome = await runGitSplit(
                    units.map(unit => ({ message: `feat: add ${unit.path}`, patch: buildPatch([unit]) })),
                    { cwd: dir, stdio: 'pipe' }
                );
                expect(outcome.ok).toBe(true);
                expect(await git('rev-list', '--count', 'HEAD')).toBe('2');
                expect(await git('rev-parse', 'HEAD^{tree}')).toBe(stagedTree);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });
    });
});

/** A second round of changes on top of whatever HEAD is now */
const stageThreeGroupsAgain = async ({ dir, git }: Repo): Promise<{ message: string; patch: string }[]> => {
    await writeFile(path.join(dir, 'c.txt'), 'c\n');
    await writeFile(path.join(dir, 'd.txt'), 'd\n');
    await git('add', 'c.txt', 'd.txt');
    const units = parseStagedPatch(await readStagedPatch(dir));
    return units.map(unit => ({ message: `feat: add ${unit.path}`, patch: buildPatch([unit]) }));
};
