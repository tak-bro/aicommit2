import { expect, testSuite } from 'manten';

import { getConfigParsers } from '../../src/utils/config.js';
import { PROVIDER_INFO } from '../../src/utils/provider-info.js';

const runtimeDefault = (service: string): string | undefined => {
    const parsers = getConfigParsers(service) as Record<string, (value?: unknown) => unknown>;
    const models = parsers.model?.(undefined);
    return Array.isArray(models) ? models[0] : undefined;
};

export default testSuite(({ describe }) => {
    describe('provider defaults', ({ test }) => {
        test('setup wizard suggests the model the CLI uses when none is set', () => {
            for (const service of ['OPENAI', 'ANTHROPIC', 'GEMINI']) {
                expect(PROVIDER_INFO[service].defaultModel).toBe(runtimeDefault(service));
            }
        });

        test('Anthropic default is not a retired Claude 3 or first Claude 4 release', () => {
            const model = runtimeDefault('ANTHROPIC') ?? '';
            expect(model).not.toMatch(/^claude-(3|2|instant)|-20250514$/);
        });
    });
});
