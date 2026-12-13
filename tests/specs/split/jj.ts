import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { execa } from 'execa';
import { expect, testSuite } from 'manten';

import { createCliRunner, createSplitRepo } from './cli-harness.js';
import { mockProvidersConfig, startMockServer } from './mock-server.js';

const JJ_ENV = { JJ_USER: 'Test', JJ_EMAIL: 'test@example.com' };

const hasJj = (): Promise<boolean> =>
    execa('jj', ['--version']).then(
        () => true,
        () => false
    );

/** Unit ids by path from the rendered units in a request body (JSON-escaped "### U1 a.txt (whole file)") */
const unitIds = (body: string): Map<string, string> =>
    new Map([...body.matchAll(/### (U\d+) (.+?) \((?:whole file|hunk)\)/g)].map(match => [match[2], match[1]]));

export default testSuite(({ describe }) => {
    describe('aicommit2 split on jj and YADM (built CLI)', ({ test }) => {
        test('YADM is refused as not supported', async () => {
            const repo = await createSplitRepo();
            try {
                const result = await repo.run(['-y'], { env: { FORCE_YADM: 'true' } });
                expect(result.exitCode).toBe(1);
                expect(result.all).toMatch('not supported');
                expect(repo.server.bodies).toHaveLength(0);
            } finally {
                await repo.close();
            }
        });

        test('jj: one commit per group of whole files, the last group describing the working copy', async () => {
            // CI has no jj
            if (!(await hasJj())) {
                return;
            }
            const dir = await mkdtemp(path.join(tmpdir(), 'aic2-split-jj-'));
            const home = await mkdtemp(path.join(tmpdir(), 'aic2-split-jj-home-'));
            const jj = async (...args: string[]): Promise<string> => (await execa('jj', args, { cwd: dir, env: JJ_ENV })).stdout;
            const server = await startMockServer(body => {
                if (!body.includes('atomic commits')) {
                    return '{}';
                }
                const ids = unitIds(body);
                return JSON.stringify({
                    groups: [
                        { units: [ids.get('a.txt'), ids.get('new.txt'), ids.get('renamed.txt')], subject: 'feat: tag a and add new' },
                        { units: [ids.get('sub dir/c d.txt')], subject: 'feat: add c' },
                        { units: [ids.get('b.txt')], subject: 'fix: tag b' },
                    ],
                });
            });
            try {
                await jj('git', 'init');
                await writeFile(path.join(dir, 'a.txt'), 'a1\na2\na3\na4\na5\na6\na7\na8\na9\na10\na11\na12\n');
                await writeFile(path.join(dir, 'b.txt'), 'b1\n');
                await writeFile(path.join(dir, 'old.txt'), Array.from({ length: 20 }, (_, index) => `old ${index}\n`).join(''));
                await jj('commit', '-m', 'base');
                const base = await jj('log', '--no-graph', '-r', '@-', '-T', 'commit_id');
                await writeFile(path.join(dir, 'a.txt'), 'a1 tagged\na2\na3\na4\na5\na6\na7\na8\na9\na10\na11\na12 tagged\n');
                await writeFile(path.join(dir, 'b.txt'), 'b1 tagged\n');
                await writeFile(path.join(dir, 'new.txt'), 'new\n');
                await rename(path.join(dir, 'old.txt'), path.join(dir, 'renamed.txt'));
                await writeFile(
                    path.join(dir, 'renamed.txt'),
                    Array.from({ length: 20 }, (_, index) => `old ${index}\n`).join('') + 'one more\n'
                );
                await mkdir(path.join(dir, 'sub dir'));
                await writeFile(path.join(dir, 'sub dir', 'c d.txt'), 'c\n');
                const before = await jj('diff', '--git', '--from', base, '--to', '@');
                const config = path.join(home, 'config');
                await writeFile(config, `useStats=false\nlogging=false\n${mockProvidersConfig(server.url)}`);
                const run = createCliRunner(dir, home, config);

                const gitOnly = await run(['--continue'], { env: JJ_ENV });
                expect(gitOnly.exitCode).toBe(1);
                expect(gitOnly.all).toMatch('Git only');

                const result = await run(['-y'], { env: JJ_ENV });
                expect(result.exitCode).toBe(0);
                // a.txt's two hunks reach the model as one whole file
                expect(server.bodies.some(body => body.includes('(hunk)'))).toBe(false);
                const log = await jj(
                    'log',
                    '--no-graph',
                    '-r',
                    `${base}..@`,
                    '-T',
                    'description.first_line() ++ "|" ++ self.diff().files().map(|f| f.path()).join(",") ++ "\\n"'
                );
                const [last, middle, first] = log.trim().split('\n');
                expect([last, middle]).toEqual(['fix: tag b|b.txt', 'feat: add c|sub dir/c d.txt']);
                expect(first.startsWith('feat: tag a and add new|')).toBe(true);
                // The rename moves whole: its old path leaves with it, nothing of it is left in the last commit
                expect(first).toMatch('a.txt');
                expect(first).toMatch('renamed.txt');
                expect(await jj('diff', '--summary', '-r', '@')).not.toMatch('old.txt');
                expect(await jj('diff', '--git', '--from', base, '--to', '@')).toBe(before);

                // A description the user already gave the working copy stays on the last commit
                await jj('new');
                await writeFile(path.join(dir, 'a.txt'), 'a1 again\n');
                await writeFile(path.join(dir, 'b.txt'), 'b1 again\n');
                await writeFile(path.join(dir, 'new.txt'), 'new again\n');
                await writeFile(path.join(dir, 'sub dir', 'c d.txt'), 'c again\n');
                await writeFile(path.join(dir, 'renamed.txt'), 'renamed again\n');
                await jj('describe', '-m', 'my own notes');
                const kept = await run(['-y'], { env: JJ_ENV });
                expect(kept.exitCode).toBe(0);
                expect(kept.all).toMatch('keeps');
                expect(await jj('log', '--no-graph', '-r', '@', '-T', 'description')).toMatch('my own notes');
            } finally {
                await server.close();
                await rm(dir, { recursive: true, force: true });
                await rm(home, { recursive: true, force: true });
            }
        });
    });
});
