import { expect, testSuite } from 'manten';

import { PLAN_GROUPS, createSplitRepo } from './cli-harness.js';

export default testSuite(({ describe }) => {
    describe('aicommit2 split --dry-run (built CLI)', ({ test }) => {
        test('prints the plan and leaves HEAD and the index unchanged', async () => {
            const repo = await createSplitRepo();
            try {
                const result = await repo.split('--dry-run');
                expect(result.exitCode).toBe(0);
                for (const subject of ['feat: tag the first a line and b', 'feat: add new.txt', 'fix: tag the late a line']) {
                    expect(result.stdout).toMatch(subject);
                }
                expect(result.stdout).toMatch('new.txt');
                expect(await repo.git('rev-parse', 'HEAD')).toBe(repo.base);
                expect(await repo.git('write-tree')).toBe(repo.stagedTree);
                expect(repo.server.bodies.length > 0).toBe(true);
            } finally {
                await repo.close();
            }
        });

        test('shows the repairs it made: a capped plan and units a plan left out', async () => {
            const repo = await createSplitRepo(units => JSON.stringify({ groups: PLAN_GROUPS(units).slice(0, 2) }));
            try {
                const capped = await repo.split('--dry-run', '--max-commits', '1');
                expect(capped.exitCode).toBe(0);
                expect(capped.all).toMatch('left out');
                expect(capped.all).toMatch('merged');
                expect(await repo.git('write-tree')).toBe(repo.stagedTree);
            } finally {
                await repo.close();
            }
        });
    });
});
