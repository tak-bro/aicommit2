import { execa } from 'execa';
import { ReactiveListChoice } from 'inquirer-reactive-list-prompt';
import { expect, testSuite } from 'manten';
import { Observable, of } from 'rxjs';

import { AIResponse, AIService, AIServiceParams } from '../../../src/services/ai/ai.service.js';
import { DEFAULT_PROMPT_OPTIONS, codeReviewPrompt } from '../../../src/utils/prompt.js';

class TestService extends AIService {
    constructor(params: AIServiceParams) {
        super(params);
    }

    generateCommitMessage$(): Observable<ReactiveListChoice> {
        return of();
    }

    generateCodeReview$(): Observable<ReactiveListChoice> {
        return of();
    }

    parse = (text: string): AIResponse[] => this.parseCodeReview(text);

    reviewPrompt = (): string => codeReviewPrompt(this.buildPromptOptions());
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- minimal stub: only the fields these methods read
const params = (extra: Partial<AIServiceParams> = {}): AIServiceParams =>
    ({ config: { model: 'm', locale: 'en' }, stagedDiff: { diff: '', files: [] }, keyName: 'OPENAI', ...extra }) as any;

const REVIEW_JSON = JSON.stringify({ summary: 'Looks fine', items: [] });
const PLAN_MARKER = 'SPLIT-PLAN-PROMPT-MARKER';

export default testSuite(({ describe }) => {
    describe('structured requests on the review path', ({ test }) => {
        test('the override replaces the review system prompt, and only when set', () => {
            expect(codeReviewPrompt({ ...DEFAULT_PROMPT_OPTIONS, reviewPromptOverride: PLAN_MARKER })).toBe(PLAN_MARKER);
            expect(codeReviewPrompt(DEFAULT_PROMPT_OPTIONS)).not.toMatch(PLAN_MARKER);
            expect(new TestService(params({ structuredRequest: { systemPrompt: PLAN_MARKER } })).reviewPrompt()).toBe(PLAN_MARKER);
            expect(new TestService(params()).reviewPrompt()).toBe(codeReviewPrompt(DEFAULT_PROMPT_OPTIONS));
        });

        test('a structured request returns the answer unparsed; a review still parses', () => {
            const raw = '{"groups": [{"units": ["U1"]}]}';
            expect(new TestService(params({ structuredRequest: { systemPrompt: 'x' } })).parse(raw)).toEqual([
                { title: 'plan', value: raw },
            ]);
            const [review] = new TestService(params()).parse(REVIEW_JSON);
            expect(review.title).toMatch('Looks fine');
            expect(review.value).toMatch('## Summary');
        });

        test('split plan requests fan out to every provider with the override, review requests do not get it', async () => {
            // A child process: other suites stub global fetch while they run, and this request goes through it
            const { stdout } = await execa('node_modules/.bin/tsx', ['tests/specs/split/fanout-probe.ts'], { reject: false });
            const result = JSON.parse(stdout.trim().split('\n').pop() ?? '{}');
            expect(result.plans).toEqual(['RAW PLAN ANSWER', 'RAW PLAN ANSWER']);
            expect(result.reviewsFormatted).toBe(true);
            expect(result.planRequests).toBe(2);
            expect(result.planDiffWhole).toBe(true);
        });
    });
});
