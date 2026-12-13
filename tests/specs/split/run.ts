import { describe } from 'manten';

// Runs one split spec alone: pnpm tsx tests/specs/split/run.ts <spec>; tests/index.ts runs them all through index.ts
const spec = process.argv[2] ?? 'index';

describe('aicommit2', ({ runTestSuite }) => {
    runTestSuite(import(`./${spec}.js`));
});
