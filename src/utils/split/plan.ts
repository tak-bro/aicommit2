import { SplitUnit, displayText } from './hunks.js';
import { extractBalancedJson, safeJsonParse } from '../utils.js';

export interface PlanGroup {
    /** Subject, then a blank line and the body when there is one */
    readonly message: string;
    /** Unit ids in diff order */
    readonly unitIds: readonly string[];
}

export interface SplitPlan {
    readonly groups: readonly PlanGroup[];
    /** What validation changed in the answer, for the user to see before committing */
    readonly repairs: readonly string[];
}

export type PlanResult = { readonly ok: true; readonly plan: SplitPlan } | { readonly ok: false; readonly error: string };

/** Message of the group that collects units a plan left out; the user can edit it before committing */
export const FALLBACK_MESSAGE = 'chore: commit the remaining changes';

const reject = (error: string): PlanResult => ({ ok: false, error });

/** The diff as the model sees it: every unit under a "### U<n> <path> (hunk|whole file)" line */
export const renderUnits = (units: readonly SplitUnit[]): string =>
    units
        .map(unit => {
            const kind = unit.whole ? 'whole file' : 'hunk';
            const text = unit.whole ? unit.header + unit.body : unit.body;
            const binary = text.split('\n').some(line => line.startsWith('GIT binary patch') || line.startsWith('Binary files'));
            const shown = binary ? '(binary content not shown)\n' : displayText(text);
            // A file name can hold a newline; keep the unit header on one line
            return `### ${unit.id} ${unit.path.replace(/\s+/g, ' ')} (${kind})\n${shown}`;
        })
        .join('');

const isPlanObject = (value: unknown): boolean => typeof value === 'object' && value !== null && 'groups' in value;

/**
 * The plan object in an answer that may wrap it in prose, a code fence or a reasoning block: the
 * outermost braces first, then every balanced {…} in order, keeping the first that has "groups"
 */
const extractObject = (raw: string): unknown => {
    const text = raw.replace(/<think>[\s\S]*?<\/think>/g, '');
    const outer = safeJsonParse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    if (outer.ok && isPlanObject(outer.data)) {
        return outer.data;
    }
    for (let start = text.indexOf('{'); start >= 0; start = text.indexOf('{', start + 1)) {
        const candidate = extractBalancedJson(text, start, '{', '}');
        const parsed = candidate ? safeJsonParse(candidate) : undefined;
        if (parsed?.ok && isPlanObject(parsed.data)) {
            return parsed.data;
        }
    }
    return undefined;
};

interface RawGroup {
    units: string[];
    message: string;
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

const readGroups = (data: unknown): RawGroup[] | string => {
    const groups = (data as { groups?: unknown } | undefined)?.groups;
    if (!Array.isArray(groups) || groups.length === 0) {
        return 'the answer has no "groups" array';
    }
    const read: RawGroup[] = [];
    for (const [index, group] of groups.entries()) {
        const { units, subject, body } = (group ?? {}) as { units?: unknown; subject?: unknown; body?: unknown };
        if (!Array.isArray(units) || !units.every(id => typeof id === 'string')) {
            return `group ${index + 1} has no list of unit ids`;
        }
        if (!isText(subject)) {
            return `group ${index + 1} has no subject`;
        }
        const message = isText(body) ? `${subject.trim()}\n\n${body.trim()}` : subject.trim();
        read.push({ units, message });
    }
    return read;
};

/** Merge every group past the limit into the last allowed one, keeping that group's message */
const capGroups = (groups: PlanGroup[], maxCommits: number, order: Map<string, number>): PlanGroup[] => {
    const kept = groups.slice(0, maxCommits - 1);
    const merged = groups.slice(maxCommits - 1);
    const unitIds = merged.flatMap(group => group.unitIds).sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    return [...kept, { message: merged[0].message, unitIds }];
};

/**
 * Turn a provider's answer into a partition of the units: unknown ids are dropped, a repeated id
 * stays in its first group, units left out go to a final group, and groups past maxCommits merge
 * into the last one. An answer that is not JSON, has a malformed group or names none of the units
 * is rejected as a whole.
 */
export const validatePlan = (raw: string, units: readonly SplitUnit[], maxCommits?: number): PlanResult => {
    if (maxCommits !== undefined && !(Number.isInteger(maxCommits) && maxCommits >= 1)) {
        return reject(`max commits must be a whole number of at least 1, got ${maxCommits}`);
    }
    const data = extractObject(raw);
    if (data === undefined) {
        return reject('the answer has no JSON plan object');
    }
    const read = readGroups(data);
    if (typeof read === 'string') {
        return reject(read);
    }
    const order = new Map(units.map(unit => [unit.id, unit.order]));
    const placed = new Set<string>();
    const unknown = new Set<string>();
    const repeated = new Set<string>();
    const emptied: string[] = [];
    let groups: PlanGroup[] = [];
    for (const group of read) {
        const unitIds: string[] = [];
        for (const id of group.units) {
            if (!order.has(id)) {
                unknown.add(id);
            } else if (placed.has(id)) {
                repeated.add(id);
            } else {
                placed.add(id);
                unitIds.push(id);
            }
        }
        if (unitIds.length > 0) {
            groups.push({ message: group.message, unitIds: unitIds.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)) });
        } else {
            emptied.push(group.message.split('\n')[0]);
        }
    }
    if (groups.length === 0) {
        return reject('the answer names none of the units');
    }
    const repairs: string[] = [];
    if (unknown.size > 0) {
        repairs.push(`dropped unknown unit ids: ${[...unknown].join(', ')}`);
    }
    if (repeated.size > 0) {
        repairs.push(`kept repeated units in their first group only: ${[...repeated].join(', ')}`);
    }
    if (emptied.length > 0) {
        repairs.push(`dropped groups left with no units: ${emptied.map(subject => `"${subject}"`).join(', ')}`);
    }
    const missing = units.filter(unit => !placed.has(unit.id)).map(unit => unit.id);
    if (missing.length > 0) {
        groups.push({ message: FALLBACK_MESSAGE, unitIds: missing });
        repairs.push(`added a final group for units the plan left out: ${missing.join(', ')}`);
    }
    if (maxCommits !== undefined && groups.length > maxCommits) {
        repairs.push(
            `merged ${groups.length - maxCommits + 1} trailing groups to stay within ${maxCommits} commits; the last message describes only its first group`
        );
        groups = capGroups(groups, maxCommits, order);
    }
    return { ok: true, plan: { groups, repairs } };
};

/** A plan as a person reads it: each commit's message and the files it takes, then the repairs */
export const describePlan = (plan: SplitPlan, units: readonly SplitUnit[]): string => {
    const byId = new Map(units.map(unit => [unit.id, unit]));
    const commits = plan.groups.map((group, index) => {
        const files = new Map<string, { hunks: number; whole: boolean }>();
        for (const unit of group.unitIds.map(id => byId.get(id))) {
            if (unit) {
                const entry = files.get(unit.path) ?? { hunks: 0, whole: false };
                files.set(unit.path, unit.whole ? { ...entry, whole: true } : { ...entry, hunks: entry.hunks + 1 });
            }
        }
        const fileList = [...files].map(([file, { hunks, whole }]) =>
            whole ? `${file} (whole file)` : `${file} (${hunks} ${hunks === 1 ? 'hunk' : 'hunks'})`
        );
        const [subject, ...body] = group.message.split('\n');
        return [`${index + 1}. ${subject}`, ...body.filter(Boolean).map(line => `   ${line}`), `   ${fileList.join(', ')}`].join('\n');
    });
    const repairs = plan.repairs.length > 0 ? ['Repaired:', ...plan.repairs.map(repair => `  - ${repair}`)] : [];
    return [`${plan.groups.length} ${plan.groups.length === 1 ? 'commit' : 'commits'}`, ...commits, ...repairs].join('\n');
};
