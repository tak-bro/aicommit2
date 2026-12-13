import { expect, testSuite } from 'manten';

import { DEFAULT_PROMPT_OPTIONS, splitPlanPrompt } from '../../../src/utils/prompt.js';
import { SplitUnit } from '../../../src/utils/split/hunks.js';
import { FALLBACK_MESSAGE, renderUnits, validatePlan } from '../../../src/utils/split/plan.js';

const unit = (index: number, extra: Partial<SplitUnit> = {}): SplitUnit => ({
    id: `U${index + 1}`,
    path: `file${index % 3}.ts`,
    header: `diff --git a/file${index % 3}.ts b/file${index % 3}.ts\n`,
    body: `@@ -${index},1 +${index},1 @@\n-old ${index}\n+new ${index}\n`,
    whole: false,
    order: index,
    ...extra,
});

const UNITS = Array.from({ length: 6 }, (_, index) => unit(index));

const answer = (groups: unknown): string => JSON.stringify({ groups });

// Deterministic pseudo-random numbers so a failing plan can be replayed
const seeded = (seed: number): (() => number) => {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

export default testSuite(({ describe }) => {
    describe('split plans', ({ test }) => {
        test('a complete plan is used as given, in its group order', () => {
            const result = validatePlan(
                answer([
                    { units: ['U3', 'U1'], subject: 'feat(a): add a', body: 'Why a.' },
                    { units: ['U2', 'U4', 'U5', 'U6'], subject: 'test(a): cover a', body: '' },
                ]),
                UNITS
            );
            expect(result).toEqual({
                ok: true,
                plan: {
                    groups: [
                        { message: 'feat(a): add a\n\nWhy a.', unitIds: ['U1', 'U3'] },
                        { message: 'test(a): cover a', unitIds: ['U2', 'U4', 'U5', 'U6'] },
                    ],
                    repairs: [],
                },
            });
        });

        test('JSON inside a code fence and prose is found', () => {
            const raw = `Here is the plan:\n\`\`\`json\n${answer([{ units: UNITS.map(u => u.id), subject: 'chore: all' }])}\n\`\`\`\nDone.`;
            const result = validatePlan(raw, UNITS);
            expect(result.ok && result.plan.groups.map(group => group.message)).toEqual(['chore: all']);
        });

        test('missing units go to a final group, duplicates stay in their first group, unknown ids are dropped', () => {
            const result = validatePlan(
                answer([
                    { units: ['U1', 'U2', 'U99'], subject: 'feat: one' },
                    { units: ['U2'], subject: 'feat: only a duplicate' },
                    { units: ['U3', 'U1', 'U4'], subject: 'fix: two' },
                ]),
                UNITS
            );
            if (!result.ok) {
                throw new Error(result.error);
            }
            expect(result.plan.groups).toEqual([
                { message: 'feat: one', unitIds: ['U1', 'U2'] },
                { message: 'fix: two', unitIds: ['U3', 'U4'] },
                { message: FALLBACK_MESSAGE, unitIds: ['U5', 'U6'] },
            ]);
            expect(result.plan.repairs.join('\n')).toMatch('U99');
            expect(result.plan.repairs.join('\n')).toMatch('U5, U6');
            expect(result.plan.repairs.join('\n')).toMatch('U2');
        });

        test('an answer that is not a usable plan is rejected, never used in part', () => {
            const rejected = [
                'not json at all',
                '{"groups": "U1"}',
                answer([]),
                answer([{ units: ['U1'] }]),
                answer([{ units: 'U1', subject: 'feat: x' }]),
                answer([{ units: ['U1', 2], subject: 'feat: x' }]),
                answer([{ units: ['U1'], subject: '   ' }]),
                answer([{ units: ['U98', 'U99'], subject: 'feat: x' }]),
                answer([
                    { units: ['U1'], subject: 'feat: good' },
                    { units: ['U2'], subject: 42 },
                ]),
            ];
            for (const raw of rejected) {
                const result = validatePlan(raw, UNITS);
                expect(result.ok).toBe(false);
            }
        });

        test('--max-commits merges the trailing groups into the last allowed one', () => {
            const groups = UNITS.map((item, index) => ({ units: [item.id], subject: `feat: step ${index + 1}` }));
            const result = validatePlan(answer(groups), UNITS, 3);
            if (!result.ok) {
                throw new Error(result.error);
            }
            expect(result.plan.groups).toEqual([
                { message: 'feat: step 1', unitIds: ['U1'] },
                { message: 'feat: step 2', unitIds: ['U2'] },
                { message: 'feat: step 3', unitIds: ['U3', 'U4', 'U5', 'U6'] },
            ]);
            expect(result.plan.repairs.join('\n')).toMatch('3');
            const single = validatePlan(answer(groups), UNITS, 1);
            expect(single.ok && single.plan.groups.map(group => group.unitIds)).toEqual([UNITS.map(item => item.id)]);
        });

        test('every accepted plan is a partition of the units (random answers)', () => {
            const random = seeded(20261213);
            const units = Array.from({ length: 25 }, (_, index) => unit(index));
            const ids = [...units.map(item => item.id), 'U404', 'X', ''];
            let accepted = 0;
            for (let round = 0; round < 300; round += 1) {
                const groupCount = Math.floor(random() * 8);
                const groups = Array.from({ length: groupCount }, (_, index) => ({
                    units: Array.from({ length: Math.floor(random() * 10) }, () => ids[Math.floor(random() * ids.length)]),
                    subject: `feat: group ${index}`,
                }));
                const maxCommits = random() < 0.3 ? 1 + Math.floor(random() * 4) : undefined;
                const result = validatePlan(answer(groups), units, maxCommits);
                if (!result.ok) {
                    continue;
                }
                accepted += 1;
                const placed = result.plan.groups.flatMap(group => group.unitIds);
                expect([...placed].sort()).toEqual(units.map(item => item.id).sort());
                expect(result.plan.groups.every(group => group.unitIds.length > 0 && group.message.trim().length > 0)).toBe(true);
                if (maxCommits !== undefined) {
                    expect(result.plan.groups.length <= maxCommits).toBe(true);
                }
            }
            expect(accepted > 100).toBe(true);
        });

        test('the plan is found past a reasoning block and prose that hold braces', () => {
            const plan = answer([{ units: UNITS.map(item => item.id), subject: 'chore: all' }]);
            for (const raw of [
                `<think>maybe {"groups": "U1"} or {x}</think>\nNote {draft}: ${plan}`,
                `I weighed {a, b} first.\n${plan}\nSee {done}.`,
            ]) {
                const result = validatePlan(raw, UNITS);
                expect(result.ok && result.plan.groups.map(group => group.message)).toEqual(['chore: all']);
            }
        });

        test('a max commits value that is not a whole number of at least 1 is rejected', () => {
            const plan = answer([{ units: UNITS.map(item => item.id), subject: 'chore: all' }]);
            for (const maxCommits of [0, -1, 1.5, Number.NaN]) {
                expect(validatePlan(plan, UNITS, maxCommits).ok).toBe(false);
            }
        });

        test('a group left with no units is reported, and a capped merge says its message is partial', () => {
            const result = validatePlan(
                answer([
                    { units: UNITS.map(item => item.id), subject: 'feat: all' },
                    { units: [], subject: 'docs: nothing' },
                    { units: ['U404'], subject: 'fix: ghost' },
                ]),
                UNITS
            );
            expect(result.ok && result.plan.repairs.join('\n')).toMatch(/"docs: nothing", "fix: ghost"/);
            const capped = validatePlan(answer(UNITS.map((item, index) => ({ units: [item.id], subject: `feat: ${index}` }))), UNITS, 2);
            expect(capped.ok && capped.plan.repairs.join('\n')).toMatch('only its first group');
        });

        test('unit headers stay one line per unit, and a lone carriage return does not hide a hunk as binary', () => {
            const units = [unit(0, { path: 'x\n### U2 y' }), unit(1, { body: '@@ -1 +1 @@\n-a\n+b\rBinary files look-alike\n' })];
            const rendered = renderUnits(units);
            expect(rendered.split('\n').filter(line => line.startsWith('### '))).toEqual([
                '### U1 x ### U2 y (hunk)',
                '### U2 file1.ts (hunk)',
            ]);
            expect(rendered).toMatch('+b');
        });

        test('the prompt lists every unit id once and states the limits and commit format', () => {
            const units = [
                ...UNITS,
                unit(6, {
                    path: 'docs/ü.md',
                    whole: true,
                    header: 'diff --git a/docs/\xc3\xbc.md b/docs/\xc3\xbc.md\nnew file mode 100644\n',
                }),
            ];
            const rendered = renderUnits(units);
            for (const item of units) {
                expect(rendered.split(`### ${item.id} `).length).toBe(2);
            }
            expect(rendered).toMatch('### U7 docs/ü.md (whole file)');
            expect(rendered).toMatch('+new 3');
            const prompt = splitPlanPrompt({ ...DEFAULT_PROMPT_OPTIONS, type: 'conventional', locale: 'en', maxLength: 50 }, 4);
            expect(prompt).toMatch('at most 4');
            expect(prompt).toMatch('50');
            expect(prompt).toMatch('feat');
            expect(prompt).toMatch('"groups"');
            expect(splitPlanPrompt(DEFAULT_PROMPT_OPTIONS)).not.toMatch('at most');
        });
    });
});
