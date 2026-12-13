import { testSuite } from 'manten';

export default testSuite(({ describe }) => {
    describe('split', ({ runTestSuite }) => {
        runTestSuite(import('./plumbing.js'));
        runTestSuite(import('./hunks.js'));
        runTestSuite(import('./plan.js'));
        runTestSuite(import('./git-split.js'));
        // Built CLI: tests/index.ts runs after pnpm build
        runTestSuite(import('./e2e.js'));
        runTestSuite(import('./dry-run.js'));
        runTestSuite(import('./jj.js'));
    });
});
