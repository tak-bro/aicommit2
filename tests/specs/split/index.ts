import { testSuite } from 'manten';

export default testSuite(({ describe }) => {
    describe('split', ({ runTestSuite }) => {
        runTestSuite(import('./plumbing.js'));
    });
});
