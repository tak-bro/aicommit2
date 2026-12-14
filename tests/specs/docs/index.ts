import { describe } from 'manten';

// Runs the docs specs alone: pnpm tsx tests/specs/docs/index.ts (tests/index.ts runs them with the rest)
describe('aicommit2', ({ runTestSuite }) => {
    runTestSuite(import('./generate.js'));
    runTestSuite(import('./site.js'));
    runTestSuite(import('./checks.js'));
});
