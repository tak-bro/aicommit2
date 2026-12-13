import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { execa } from 'execa';

import { applyToIndex } from './hunks.js';

export interface SplitGroup {
    readonly message: string;
    /** Patch from buildPatch, applied with git apply --cached */
    readonly patch: string;
}

/** Saved before every commit so a failed or interrupted split can resume with --continue */
interface SplitState {
    readonly version: 1;
    /** HEAD before the pending commit ('' on an unborn branch) */
    readonly head: string;
    /** Index tree holding every remaining group: what a stop restores */
    readonly tree: string;
    /** Index tree holding only the pending group: what an interrupted commit leaves */
    readonly groupTree: string;
    readonly groups: ReadonlyArray<{ readonly message: string; readonly patch: string }>;
}

export type SplitOutcome =
    | { readonly ok: true; readonly commits: readonly string[] }
    | {
          readonly ok: false;
          readonly commits: readonly string[];
          /** Message of the group that did not commit */
          readonly failedMessage: string;
          readonly reason: string;
          readonly remaining: number;
      };

export interface GitSplitOptions {
    readonly cwd?: string;
    /** 'inherit' shows hook output and lets editors and pinentry reach the terminal */
    readonly stdio?: 'inherit' | 'pipe';
    readonly onGroup?: (index: number, total: number, message: string) => void;
}

export const STATE_FILE = 'aicommit2-split.json';

const git = async (args: readonly string[], cwd?: string): Promise<string> => (await execa('git', [...args], { cwd })).stdout.trim();

const headOf = async (cwd?: string): Promise<string> => {
    const { stdout, exitCode } = await execa('git', ['rev-parse', '--verify', '--quiet', 'HEAD'], { cwd, reject: false });
    return exitCode === 0 ? stdout.trim() : '';
};

const resetIndexTo = (tree: string, cwd?: string): Promise<string> => git(tree ? ['read-tree', tree] : ['read-tree', '--empty'], cwd);

export const statePath = async (cwd?: string): Promise<string> => {
    const relative = await git(['rev-parse', '--git-path', STATE_FILE], cwd);
    return path.resolve(cwd ?? process.cwd(), relative);
};

const saveState = async (state: SplitState, cwd?: string): Promise<void> => {
    const file = await statePath(cwd);
    await mkdir(path.dirname(file), { recursive: true });
    // Patches carry raw bytes as latin1 strings; base64 keeps them intact in JSON
    const groups = state.groups.map(group => ({ message: group.message, patch: Buffer.from(group.patch, 'latin1').toString('base64') }));
    // Written aside and renamed, so an interrupt never leaves a half-written plan
    await writeFile(`${file}.tmp`, JSON.stringify({ ...state, groups }, null, 2));
    await rename(`${file}.tmp`, file);
};

const loadState = async (cwd?: string): Promise<SplitState | null> => {
    const file = await statePath(cwd);
    let text: string;
    try {
        text = await readFile(file, 'utf8');
    } catch {
        return null;
    }
    try {
        const saved = JSON.parse(text) as SplitState;
        return {
            ...saved,
            groups: saved.groups.map(group => ({ message: group.message, patch: Buffer.from(group.patch, 'base64').toString('latin1') })),
        };
    } catch {
        throw new Error(
            `The saved split plan ${file} is unreadable. Run "aicommit2 split --abort" to drop it; the staged changes stay as they are.`
        );
    }
};

const clearState = async (cwd?: string): Promise<void> => rm(await statePath(cwd), { force: true });

/** Forget a stopped split. The index keeps what is staged; nothing is undone */
export const abortGitSplit = clearState;

/** Put back every remaining group on top of a HEAD a hook changed; false when one no longer applies */
const restageOnto = async (head: string, groups: readonly SplitGroup[], cwd?: string): Promise<boolean> => {
    await resetIndexTo(head, cwd);
    try {
        for (const group of groups) {
            await applyToIndex(group.patch, cwd);
        }
        return true;
    } catch {
        return false;
    }
};

type GroupStep = { readonly done: true; readonly head: string } | { readonly done: false; readonly outcome: SplitOutcome };

/** Commit one group with the index restored to tree on every exit but success; HEAD moving is what counts as committed */
const commitGroup = async (
    group: SplitGroup,
    remaining: readonly SplitGroup[],
    commits: readonly string[],
    head: string,
    tree: string,
    options: GitSplitOptions,
    position: number,
    total: number
): Promise<GroupStep> => {
    const { cwd, stdio = 'inherit', onGroup } = options;
    const stop = (reason: string): GroupStep => ({
        done: false,
        outcome: { ok: false, commits, failedMessage: group.message, reason, remaining: remaining.length },
    });
    // Saved before the index changes, so an interrupt at any point below can be resumed
    await saveState({ version: 1, head, tree, groupTree: tree, groups: remaining }, cwd);
    try {
        await resetIndexTo(head, cwd);
        try {
            await applyToIndex(group.patch, cwd);
        } catch (error) {
            await resetIndexTo(tree, cwd);
            const detail = error instanceof Error ? error.message.split('\n').pop() : String(error);
            return stop(`the group no longer applies on top of HEAD (${detail})`);
        }
        const groupTree = await git(['write-tree'], cwd);
        await saveState({ version: 1, head, tree, groupTree, groups: remaining }, cwd);
        onGroup?.(position, total, group.message);
        const result = await execa('git', ['commit', '-m', group.message], { cwd, stdio, reject: false });
        const newHead = await headOf(cwd);
        if (newHead === head) {
            await resetIndexTo(tree, cwd);
            return stop(`git commit exited with ${result.exitCode}`);
        }
        const rest = remaining.slice(1);
        if ((await git(['rev-parse', 'HEAD^{tree}'], cwd)) === groupTree) {
            // The commit holds exactly the group: the saved tree is the new HEAD plus the rest
            await resetIndexTo(tree, cwd);
        } else if (!(await restageOnto(newHead, rest, cwd))) {
            await resetIndexTo(tree, cwd);
            await saveState({ version: 1, head: newHead, tree, groupTree: tree, groups: rest }, cwd);
            return {
                done: false,
                outcome: {
                    ok: false,
                    commits: [...commits, newHead],
                    failedMessage: rest[0]?.message ?? group.message,
                    reason: 'a hook changed the last commit and the remaining groups no longer apply on top of it; they are staged as before',
                    remaining: rest.length,
                },
            };
        }
        return { done: true, head: newHead };
    } catch (error) {
        // Whatever failed, the index goes back to holding every remaining group
        await resetIndexTo(tree, cwd);
        throw error;
    }
};

/**
 * Commit the groups one by one, with hooks. The index always ends holding everything not yet
 * committed: on a failed commit the pending and later groups are staged again and the plan is
 * saved for continueGitSplit. The working tree is never touched.
 */
const commitGroups = async (groups: readonly SplitGroup[], options: GitSplitOptions): Promise<SplitOutcome> => {
    const commits: string[] = [];
    for (const [index, group] of groups.entries()) {
        const head = await headOf(options.cwd);
        const tree = await git(['write-tree'], options.cwd);
        const step = await commitGroup(group, groups.slice(index), commits, head, tree, options, index, groups.length);
        if (!step.done) {
            return step.outcome;
        }
        commits.push(step.head);
    }
    await clearState(options.cwd);
    return { ok: true, commits };
};

export const runGitSplit = async (groups: readonly SplitGroup[], options: GitSplitOptions = {}): Promise<SplitOutcome> => {
    if (await loadState(options.cwd)) {
        throw new Error('A split is already in progress. Run "aicommit2 split --continue", or "aicommit2 split --abort" to drop it.');
    }
    return commitGroups(groups, options);
};

/**
 * The saved groups still to commit. When the pending commit landed right before an interrupt
 * (HEAD is its commit, on top of the saved HEAD), that group is done and drops out.
 */
const remainingGroups = async (state: SplitState, cwd?: string): Promise<{ groups: readonly SplitGroup[]; headMoved: boolean }> => {
    if ((await headOf(cwd)) === state.head) {
        return { groups: state.groups, headMoved: false };
    }
    const parent = await execa('git', ['rev-parse', '--verify', '--quiet', 'HEAD^'], { cwd, reject: false });
    const landed = parent.stdout.trim() === state.head && (await git(['rev-parse', 'HEAD^{tree}'], cwd)) === state.groupTree;
    return landed ? { groups: state.groups.slice(1), headMoved: false } : { groups: state.groups, headMoved: true };
};

/**
 * Resume a stopped split from the group that did not commit. Refuses when HEAD moved or the index
 * changed since it stopped, since the saved patches would no longer describe what is staged.
 * messages[i] replaces the message of the i-th group pendingSplit returns.
 */
export const continueGitSplit = async (options: GitSplitOptions = {}, messages?: readonly string[]): Promise<SplitOutcome> => {
    const state = await loadState(options.cwd);
    if (!state) {
        throw new Error('No split to continue.');
    }
    const { groups, headMoved } = await remainingGroups(state, options.cwd);
    if (headMoved) {
        throw new Error('HEAD moved since the split stopped. Run "aicommit2 split --abort", then split again.');
    }
    const index = await git(['write-tree'], options.cwd);
    if (index !== state.tree && index !== state.groupTree) {
        throw new Error('The staged changes differ from when the split stopped. Run "aicommit2 split --abort", then split again.');
    }
    await resetIndexTo(state.tree, options.cwd);
    return commitGroups(
        groups.map((group, position) => ({ ...group, message: messages?.[position] ?? group.message })),
        options
    );
};

/** The groups a stopped split still has to commit, for showing or editing before --continue */
export const pendingSplit = async (cwd?: string): Promise<readonly SplitGroup[] | null> => {
    const state = await loadState(cwd);
    return state ? (await remainingGroups(state, cwd)).groups : null;
};
