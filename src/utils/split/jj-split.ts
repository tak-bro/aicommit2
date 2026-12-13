import { execa } from 'execa';

import { SplitUnit, parseStagedPatch, renameSource } from './hunks.js';

export interface JjSplitGroup {
    readonly message: string;
    readonly paths: readonly string[];
}

export type JjSplitOutcome =
    | { readonly ok: true; readonly commits: number }
    | { readonly ok: false; readonly commits: number; readonly failedMessage: string; readonly reason: string };

export interface JjSplitOptions {
    readonly cwd?: string;
    /** Leave the working-copy commit's own description on the last commit instead of the last group's message */
    readonly keepDescription?: boolean;
    readonly stdio?: 'inherit' | 'pipe';
    readonly onGroup?: (index: number, total: number, message: string) => void;
}

/**
 * The working-copy commit's changes, one whole unit per file: jj split moves whole files, so a
 * plan on jj groups files, never hunks of one file
 */
export const readJjUnits = async (cwd?: string): Promise<SplitUnit[]> => {
    const { stdout } = await execa('jj', ['diff', '--git', '--color', 'never'], { cwd, encoding: 'buffer', stripFinalNewline: false });
    const byPath = new Map<string, SplitUnit[]>();
    for (const unit of parseStagedPatch(Buffer.from(stdout).toString('latin1'))) {
        const parts = byPath.get(unit.path) ?? [];
        parts.push(unit);
        byPath.set(unit.path, parts);
    }
    return [...byPath.entries()].map(([path, parts], index) => ({
        id: `U${index + 1}`,
        path,
        header: parts[0].header,
        body: parts.map(part => part.body).join(''),
        whole: true,
        order: index,
    }));
};

/** A fileset naming exactly this path from the workspace root, quoted as a jj string literal */
export const rootFileset = (path: string): string => `root-file:"${path.replace(/[\\"]/g, match => `\\${match}`)}"`;

/**
 * Split the working-copy commit: each group but the last becomes its own commit with jj split, and
 * the last group's message describes what remains in the working copy. jj keeps every change in
 * some commit at each step, so a stop loses nothing: what is not split off stays in @.
 */
export const runJjSplit = async (groups: readonly JjSplitGroup[], options: JjSplitOptions = {}): Promise<JjSplitOutcome> => {
    const { cwd, stdio = 'inherit', onGroup, keepDescription = false } = options;
    for (const [index, group] of groups.entries()) {
        const last = index === groups.length - 1;
        if (last && keepDescription) {
            break;
        }
        onGroup?.(index, groups.length, group.message);
        const args = last ? ['describe', '-m', group.message] : ['split', '-m', group.message, ...group.paths.map(rootFileset)];
        const result = await execa('jj', args, { cwd, stdio, reject: false });
        if (result.exitCode !== 0) {
            return { ok: false, commits: index, failedMessage: group.message, reason: `jj ${args[0]} exited with ${result.exitCode}` };
        }
    }
    return { ok: true, commits: groups.length };
};
/** The paths jj split must name to move a unit: a rename moves its old path too */
export const unitPaths = (units: readonly SplitUnit[]): string[] => [
    ...new Set(units.flatMap(unit => [unit.path, renameSource(unit.header)].filter((path): path is string => path !== undefined))),
];

/** The working-copy commit's description, '' when none is set */
export const workingCopyDescription = async (cwd?: string): Promise<string> =>
    (await execa('jj', ['log', '--no-graph', '--ignore-working-copy', '-r', '@', '-T', 'description'], { cwd })).stdout.trim();
