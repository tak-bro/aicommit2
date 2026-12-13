import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { lastValueFrom, toArray } from 'rxjs';

import { mockProvidersConfig, startMockServer } from './mock-server.js';
import { AIRequestManager } from '../../../src/managers/ai-request.manager.js';
import { ModelName, getConfig } from '../../../src/utils/config.js';

// Run by plumbing.ts in its own process; prints one JSON line with what the request manager returned
const PLAN_MARKER = 'SPLIT-PLAN-PROMPT-MARKER';
const REVIEW_JSON = JSON.stringify({ summary: 'Looks fine', items: [] });

const run = async (): Promise<void> => {
    const server = await startMockServer(body => (body.includes(PLAN_MARKER) ? 'RAW PLAN ANSWER' : REVIEW_JSON));
    const dir = await mkdtemp(path.join(tmpdir(), 'aic2-split-'));
    try {
        await writeFile(path.join(dir, 'config'), `useStats=false\nlogging=false\n${mockProvidersConfig(server.url)}`);
        process.env.AICOMMIT_CONFIG_PATH = path.join(dir, 'config');
        // Far past the 100KB auto-compression threshold: a split request must still send every line
        const lines = Array.from({ length: 4000 }, (_, index) => `+line ${index} ${'x'.repeat(40)}`);
        const diff = `diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -0,0 +1,4000 @@\n${lines.join('\n')}\n`;
        const manager = new AIRequestManager(await getConfig({}, []), { diff, files: ['x'] });
        const providers = ['MOCK', 'MOCK2'] as ModelName[];
        const plans = await lastValueFrom(manager.createSplitPlanRequests$(providers, PLAN_MARKER).pipe(toArray()));
        const reviews = await lastValueFrom(manager.createCodeReviewRequests$(providers).pipe(toArray()));
        console.log(
            JSON.stringify({
                plans: plans.map(choice => choice.value),
                reviewsFormatted: reviews.every(choice => String(choice.value).includes('## Summary')),
                planRequests: server.bodies.filter(body => body.includes(PLAN_MARKER)).length,
                planDiffWhole: server.bodies.filter(body => body.includes(PLAN_MARKER)).every(body => body.includes('+line 3999')),
            })
        );
    } finally {
        await server.close();
        await rm(dir, { recursive: true, force: true });
    }
};

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
