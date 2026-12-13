import { testSuite } from 'manten';

export default testSuite(({ describe }) => {
    describe('split', ({ runTestSuite }) => {
        runTestSuite(import('./plumbing.js'));
        runTestSuite(import('./hunks.js'));
        runTestSuite(import('./plan.js'));
        runTestSuite(import('./git-split.js'));
    });
});
