/**
 * Split eval: for each golden case, builds the mixed staged change, gets a plan from each arm, commits
 * it with the real Git executor in a scratch repo, and scores it.
 *
 * Arms: single (one commit, what aicommit2 does without split), by-file (one commit per file),
 * golden (the intended commits; checks the harness). --ai adds the production split prompt through
 * the local Claude Code CLI (no API keys).
 *
 * Usage: pnpm eval:split [-- --ai] [--model sonnet] [--case <part of a case name>]
 * Prints "coverage 100%" when every plan committed every unit exactly once in every case.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { execa } from 'execa';

import { CASES, SplitCase } from './cases.js';
import { DEFAULT_PROMPT_OPTIONS, generateUserPrompt, splitPlanPrompt } from '../../../../src/utils/prompt.js';
import { runGitSplit } from '../../../../src/utils/split/git-split.js';
import { SplitUnit, buildPatch, parseStagedPatch, readStagedPatch } from '../../../../src/utils/split/hunks.js';
import { PlanGroup, renderUnits, validatePlan } from '../../../../src/utils/split/plan.js';
import { assertClaudeCliAvailable, createClaudeCodeGenerator } from '../providers.js';

const REPORT_PATH = fileURLToPath(new URL('report.md', import.meta.url));
const SOURCE = fileURLToPath(new URL('../../../..', import.meta.url));

type Arm = 'single' | 'by-file' | 'golden' | 'ai';

interface RunResult {
    readonly caseName: string;
    readonly arm: Arm;
    readonly lines: number;
    readonly units: number;
    readonly intended: number;
    readonly commits: number;
    readonly f1: number;
    readonly covered: boolean;
    readonly note: string;
}

const parseArgs = (argv: readonly string[]): { ai: boolean; model: string; only?: string } => {
    const value = (flag: string): string | undefined => {
        const at = argv.indexOf(flag);
        return at >= 0 ? argv[at + 1] : undefined;
    };
    return { ai: argv.includes('--ai'), model: value('--model') ?? process.env.EVAL_MODEL ?? 'sonnet', only: value('--case') };
};

const changedLines = (units: readonly SplitUnit[]): number =>
    units.reduce(
        (total, unit) => total + unit.body.split('\n').filter(line => /^[+-]/.test(line) && !/^(\+\+\+|---) /.test(line)).length,
        0
    );

const groupBy = (units: readonly SplitUnit[], key: (unit: SplitUnit) => string): PlanGroup[] => {
    const groups = new Map<string, string[]>();
    units.forEach(unit => groups.set(key(unit), [...(groups.get(key(unit)) ?? []), unit.id]));
    return [...groups.entries()].map(([name, unitIds]) => ({ message: `chore: ${name}`, unitIds }));
};

/** Pairwise F1: of the unit pairs the plan keeps together, how many the intended commits keep together, and back */
const pairwiseF1 = (groups: readonly PlanGroup[], label: (id: string) => string, ids: readonly string[]): number => {
    const groupOf = new Map(groups.flatMap((group, index) => group.unitIds.map(id => [id, index] as const)));
    let both = 0;
    let planned = 0;
    let intended = 0;
    for (let i = 0; i < ids.length; i += 1) {
        for (let j = i + 1; j < ids.length; j += 1) {
            const together = groupOf.get(ids[i]) === groupOf.get(ids[j]);
            const meant = label(ids[i]) === label(ids[j]);
            both += together && meant ? 1 : 0;
            planned += together ? 1 : 0;
            intended += meant ? 1 : 0;
        }
    }
    if (planned === 0 && intended === 0) {
        return 1;
    }
    const precision = planned === 0 ? 0 : both / planned;
    const recall = intended === 0 ? 0 : both / intended;
    return precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
};

const git = async (dir: string, ...args: string[]): Promise<string> => (await execa('git', args, { cwd: dir })).stdout.trim();

const planFor = async (
    arm: Arm,
    units: readonly SplitUnit[],
    label: (unit: SplitUnit) => string,
    generate?: (system: string, user: string) => Promise<string>
): Promise<{ groups: PlanGroup[]; note: string }> => {
    if (arm === 'single') {
        return { groups: [{ message: 'chore: everything', unitIds: units.map(unit => unit.id) }], note: '' };
    }
    if (arm === 'by-file') {
        return { groups: groupBy(units, unit => unit.path), note: '' };
    }
    if (arm === 'golden') {
        return { groups: groupBy(units, label), note: '' };
    }
    const system = splitPlanPrompt({ ...DEFAULT_PROMPT_OPTIONS, type: 'conventional', locale: 'en', maxLength: 72 });
    const raw = await generate!(system, generateUserPrompt(renderUnits(units), 'review'));
    const result = validatePlan(raw, units);
    if (!result.ok) {
        return { groups: [], note: `plan rejected: ${result.error}` };
    }
    return { groups: [...result.plan.groups], note: result.plan.repairs.join('; ') };
};

const runCase = async (
    splitCase: SplitCase,
    arm: Arm,
    generate?: (system: string, user: string) => Promise<string>
): Promise<RunResult> => {
    const dir = await mkdtemp(path.join(tmpdir(), 'aic2-eval-split-'));
    try {
        const label = await splitCase.build(dir, SOURCE);
        const units = parseStagedPatch(await readStagedPatch(dir));
        const stagedTree = await git(dir, 'write-tree');
        const base = await git(dir, 'rev-parse', 'HEAD');
        const byId = new Map(units.map(unit => [unit.id, unit]));
        const { groups, note } = await planFor(arm, units, label, generate);
        const scores = { lines: changedLines(units), units: units.length, intended: splitCase.intended };
        if (groups.length === 0) {
            return { caseName: splitCase.name, arm, ...scores, commits: 0, f1: 0, covered: false, note };
        }
        const outcome = await runGitSplit(
            groups.map(group => ({ message: group.message, patch: buildPatch(group.unitIds.map(id => byId.get(id)!)) })),
            { cwd: dir, stdio: 'pipe' }
        );
        const commits = Number(await git(dir, 'rev-list', '--count', `${base}..HEAD`));
        // Every unit in exactly one commit: one commit per group, together exactly the staged tree, nothing left staged
        const covered =
            outcome.ok &&
            commits === groups.length &&
            (await git(dir, 'rev-parse', 'HEAD^{tree}')) === stagedTree &&
            (await git(dir, 'diff', '--cached', '--name-only')) === '';
        const f1 = pairwiseF1(
            groups,
            id => label(byId.get(id)!),
            units.map(unit => unit.id)
        );
        return { caseName: splitCase.name, arm, ...scores, commits, f1, covered, note: outcome.ok ? note : outcome.reason };
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
};

const table = (results: readonly RunResult[]): string =>
    [
        '| case | changed lines | units | intended | arm | commits | pairwise F1 | covered | note |',
        '|---|---:|---:|---:|---|---:|---:|---|---|',
        ...results.map(
            result =>
                `| ${result.caseName} | ${result.lines} | ${result.units} | ${result.intended} | ${result.arm} | ${result.commits} | ${result.f1.toFixed(2)} | ${result.covered ? 'yes' : 'NO'} | ${result.note} |`
        ),
    ].join('\n');

const mean = (values: readonly number[]): number =>
    values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

const main = async (): Promise<void> => {
    const options = parseArgs(process.argv.slice(2));
    const arms: Arm[] = ['single', 'by-file', 'golden'];
    let generate: ((system: string, user: string) => Promise<string>) | undefined;
    if (options.ai) {
        await assertClaudeCliAvailable();
        generate = createClaudeCodeGenerator(options.model, 300_000);
        arms.push('ai');
    }
    const cases = CASES.filter(splitCase => !options.only || splitCase.name.includes(options.only));
    const results: RunResult[] = [];
    for (const splitCase of cases) {
        const unavailable = await splitCase.unavailable?.(SOURCE);
        if (unavailable) {
            console.log(`skip ${splitCase.name}: ${unavailable}`);
            continue;
        }
        for (const arm of arms) {
            const result = await runCase(splitCase, arm, generate);
            results.push(result);
            console.log(
                `${result.covered ? 'ok ' : 'NO '} ${splitCase.name} · ${arm} · ${result.commits} commits · F1 ${result.f1.toFixed(2)}${result.note ? ` · ${result.note}` : ''}`
            );
        }
    }
    const largest = Math.max(...results.map(result => result.lines));
    const coverage = (100 * results.filter(result => result.covered).length) / results.length;
    const summary = arms
        .map(arm => `${arm}: mean F1 ${mean(results.filter(result => result.arm === arm).map(result => result.f1)).toFixed(2)}`)
        .join(' · ');
    const report = [
        `# Split eval (${new Date().toISOString().slice(0, 10)})`,
        '',
        table(results),
        '',
        summary,
        `largest case: ${largest} changed lines`,
        `coverage ${Math.floor(coverage)}%`,
    ].join('\n');
    await writeFile(REPORT_PATH, `${report}\n`);
    console.log(`\n${summary}\nlargest case: ${largest} changed lines\ncoverage ${Math.floor(coverage)}%`);
    if (largest < 2000) {
        throw new Error(`the largest case has ${largest} changed lines; the eval needs one of at least 2,000`);
    }
    if (coverage < 100) {
        process.exitCode = 1;
    }
};

main().catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
