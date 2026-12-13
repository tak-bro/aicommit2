import { chmod, mkdir, mkdtemp, readFile, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { execa } from 'execa';
import { expect, testSuite } from 'manten';

import { SplitUnit, applyToIndex, buildPatch, parseStagedPatch, readStagedPatch } from '../../../src/utils/split/hunks.js';

const LATIN1_E = String.fromCharCode(0xe9);
// Git C-quotes this name (a quote and a tab) even with core.quotePath=false
const QUOTED = 'q"t\tab.txt';

const lines = (count: number, tag: string): string =>
    Array.from({ length: count }, (_, index) => `${tag} line ${index + 1}`).join('\n') + '\n';

const edit = (text: string, at: number[], tag: string): string =>
    text
        .split('\n')
        .map((line, index) => (at.includes(index) ? `${line} ${tag}` : line))
        .join('\n');

// Deterministic pseudo-random numbers so a failing partition can be replayed
const seeded = (seed: number): (() => number) => {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

const randomPartition = (units: SplitUnit[], random: () => number): SplitUnit[][] => {
    const groupCount = 1 + Math.floor(random() * units.length);
    const groups: SplitUnit[][] = Array.from({ length: groupCount }, () => []);
    units.forEach(unit => groups[Math.floor(random() * groupCount)].push(unit));
    return groups.filter(group => group.length > 0).sort(() => random() - 0.5);
};

/** A repo whose staged diff has every unit kind, plus an unstaged edit and diff config that would change the diff text */
const createRepo = async (): Promise<{ dir: string; git: (...args: string[]) => Promise<string> }> => {
    const dir = await mkdtemp(path.join(tmpdir(), 'aic2-hunks-'));
    const git = async (...args: string[]): Promise<string> => (await execa('git', args, { cwd: dir })).stdout;
    await git('init', '-q', '-b', 'main');
    await git('config', 'user.email', 'test@example.com');
    await git('config', 'user.name', 'Test');
    await git('config', 'commit.gpgsign', 'false');
    const a = lines(60, 'a');
    const b = lines(30, 'b');
    const spaced = lines(20, 'u');
    // Text that is not UTF-8, and a lone carriage return followed by what looks like a hunk header
    const latin1 = lines(30, 'l').replace('l line 3', `caf${LATIN1_E} line 3`);
    const carriage = lines(30, 'c').replace('c line 3\n', 'c line 3\r@@ -1 +1 @@\n');
    await mkdir(path.join(dir, 'dir with space'));
    await Promise.all([
        writeFile(path.join(dir, 'a.txt'), a),
        writeFile(path.join(dir, 'b.txt'), b),
        writeFile(path.join(dir, 'dir with space', 'ünï.txt'), spaced),
        writeFile(path.join(dir, 'del.txt'), lines(5, 'd')),
        writeFile(path.join(dir, 'ren-old.txt'), lines(20, 'r')),
        writeFile(path.join(dir, 'bin.dat'), Buffer.from([0, 1, 2, 3, 255, 0, 7])),
        writeFile(path.join(dir, 'mode.sh'), 'echo hi\n'),
        writeFile(path.join(dir, 'latin1.txt'), Buffer.from(latin1, 'latin1')),
        writeFile(path.join(dir, 'cr.txt'), carriage),
        writeFile(path.join(dir, 'link'), 'a regular file that becomes a symlink\n'),
        writeFile(path.join(dir, QUOTED), lines(10, 'q')),
        writeFile(path.join(dir, 'noeol.txt'), 'n1\nn2\nn3'),
        writeFile(path.join(dir, 'crlf.txt'), lines(20, 'w').split('\n').join('\r\n')),
    ]);
    await git('add', '-A');
    await git('commit', '-q', '-m', 'base');

    await writeFile(path.join(dir, 'a.txt'), edit(a, [2, 25, 50], 'staged'));
    await writeFile(path.join(dir, 'b.txt'), edit(b, [1, 20], 'staged'));
    await writeFile(path.join(dir, 'dir with space', 'ünï.txt'), edit(spaced, [10], 'staged'));
    await unlink(path.join(dir, 'del.txt'));
    await git('mv', 'ren-old.txt', 'ren-new.txt');
    await writeFile(path.join(dir, 'ren-new.txt'), edit(lines(20, 'r'), [18], 'staged'));
    await writeFile(path.join(dir, 'bin.dat'), Buffer.from([0, 9, 9, 9, 255, 0, 7, 1]));
    await chmod(path.join(dir, 'mode.sh'), 0o755);
    await writeFile(path.join(dir, 'new.txt'), lines(4, 'n'));
    await writeFile(path.join(dir, 'latin1.txt'), Buffer.from(edit(latin1, [2, 25], `st${LATIN1_E}`), 'latin1'));
    await writeFile(path.join(dir, 'cr.txt'), edit(carriage, [2, 25], 'staged'));
    await unlink(path.join(dir, 'link'));
    await symlink('a.txt', path.join(dir, 'link'));
    await symlink('b.txt', path.join(dir, 'newlink'));
    await writeFile(path.join(dir, QUOTED), edit(lines(10, 'q'), [5], 'staged'));
    await writeFile(path.join(dir, 'noeol.txt'), 'n1\nn2\nn3 staged');
    await writeFile(path.join(dir, 'crlf.txt'), lines(20, 'w').replace('w line 4\n', 'w line 4 staged\n').split('\n').join('\r\n'));
    await writeFile(path.join(dir, 'empty.txt'), '');
    await git('add', '-A');
    // Unstaged on top of a staged file: rebuilding the index must never touch it
    await writeFile(path.join(dir, 'a.txt'), edit(edit(a, [2, 25, 50], 'staged'), [40], 'unstaged'));
    await git('config', 'diff.noprefix', 'true');
    await git('config', 'diff.mnemonicPrefix', 'true');
    await git('config', 'color.ui', 'always');
    await git('config', 'diff.context', '0');
    await git('config', 'diff.interHunkContext', '30');
    return { dir, git };
};

export default testSuite(({ describe }) => {
    describe('split units', ({ test }) => {
        test('every unit kind parses: hunks of modified text files, whole new/deleted/renamed/binary/mode/type-changed files', async () => {
            const { dir } = await createRepo();
            try {
                const units = parseStagedPatch(await readStagedPatch(dir));
                const byPath = (file: string): SplitUnit[] => units.filter(unit => unit.path === file);
                expect(byPath('a.txt')).toHaveLength(3);
                expect(byPath('b.txt')).toHaveLength(2);
                expect(byPath('dir with space/ünï.txt')).toHaveLength(1);
                expect(byPath('latin1.txt')).toHaveLength(2);
                expect(byPath('cr.txt')).toHaveLength(2);
                expect(byPath(QUOTED)).toHaveLength(1);
                expect(byPath('noeol.txt')).toHaveLength(1);
                expect(byPath('crlf.txt')).toHaveLength(1);
                // A type change is one unit: its delete and create sections only apply together
                for (const whole of ['del.txt', 'ren-new.txt', 'bin.dat', 'mode.sh', 'new.txt', 'empty.txt', 'newlink', 'link']) {
                    expect(byPath(whole).map(unit => unit.whole)).toEqual([true]);
                }
                expect(units.map(unit => unit.id)).toEqual(units.map((_, index) => `U${index + 1}`));
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('any partition, applied group by group, rebuilds the staged tree and leaves the working tree alone', async () => {
            const { dir, git } = await createRepo();
            try {
                const units = parseStagedPatch(await readStagedPatch(dir));
                const stagedTree = await git('write-tree');
                const base = await git('rev-parse', 'HEAD');
                const worktreeBefore = await readFile(path.join(dir, 'a.txt'), 'utf8');
                const random = seeded(20261213);
                for (let round = 0; round < 15; round += 1) {
                    const groups = randomPartition(units, random);
                    await git('reset', '-q');
                    for (const [index, group] of groups.entries()) {
                        await applyToIndex(buildPatch(group), dir);
                        await git('commit', '-q', '--no-verify', '--allow-empty', '-m', `group ${index}`);
                    }
                    expect(await git('rev-parse', 'HEAD^{tree}')).toBe(stagedTree);
                    expect(await readFile(path.join(dir, 'a.txt'), 'utf8')).toBe(worktreeBefore);
                    await git('reset', '-q', '--soft', base);
                    await git('read-tree', stagedTree);
                }
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });

        test('a partition missing one unit does not rebuild the staged tree (the check can fail)', async () => {
            const { dir, git } = await createRepo();
            try {
                const units = parseStagedPatch(await readStagedPatch(dir));
                const stagedTree = await git('write-tree');
                await git('reset', '-q');
                await applyToIndex(buildPatch(units.slice(1)), dir);
                expect(await git('write-tree')).not.toBe(stagedTree);
            } finally {
                await rm(dir, { recursive: true, force: true });
            }
        });
    });
});
