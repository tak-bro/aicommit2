import { command } from 'cleye';
import inquirer from 'inquirer';
import { ReactiveListChoice } from 'inquirer-reactive-list-prompt';
import { map } from 'rxjs';

import { getAvailableAIs } from './get-available-ais.js';
import { editCommitMessage, selectCommitMessage } from './select-message.js';
import { AIRequestManager } from '../managers/ai-request.manager.js';
import { ConsoleManager } from '../managers/console.manager.js';
import { getConfig } from '../utils/config.js';
import { ErrorCode, ErrorMessages } from '../utils/error-messages.js';
import { KnownError, handleCliError } from '../utils/error.js';
import { initializeLogger } from '../utils/logger.js';
import {
    MessageFlagValues,
    buildMessageConfigOverrides,
    forceMessageFlagsOnProviders,
    isPipedDryRun,
    routeConsoleToStderr,
    sharedMessageFlags,
} from '../utils/message-flags.js';
import { DEFAULT_PROMPT_OPTIONS, splitPlanPrompt } from '../utils/prompt.js';
import { SplitGroup, SplitOutcome, abortGitSplit, continueGitSplit, pendingSplit, runGitSplit } from '../utils/split/git-split.js';
import { SplitUnit, buildPatch, parseStagedPatch, readStagedPatch } from '../utils/split/hunks.js';
import { JjSplitOutcome, readJjUnits, runJjSplit, unitPaths, workingCopyDescription } from '../utils/split/jj-split.js';
import { SplitPlan, describePlan, renderUnits, validatePlan } from '../utils/split/plan.js';
import { failOnClosedInput } from '../utils/utils.js';
import { assertGitRepo, getBranchName, getRecentCommits, getVCSName } from '../utils/vcs.js';

const consoleManager = new ConsoleManager();

const subjectOf = (message: string): string => message.split('\n')[0];

const YADM_NOT_SUPPORTED = 'aicommit2 split is not supported for YADM. Commit with aicommit2, or stage and commit the parts one by one.';

/** A provider's raw answer as a picker choice: its plan when it validates, an error line when not */
const toPlanChoice = (
    choice: ReactiveListChoice,
    units: readonly SplitUnit[],
    maxCommits: number | undefined,
    plans: Map<string, SplitPlan>
) => {
    if ('streamKey' in choice || choice.isError || !choice.value) {
        return choice;
    }
    const source = String(choice.name ?? '').replace(/ plan$/, '');
    const result = validatePlan(String(choice.value), units, maxCommits);
    if (!result.ok) {
        return { ...choice, name: `${source} unusable plan: ${result.error}`, value: '', isError: true, disabled: true };
    }
    const key = `plan-${plans.size + 1}`;
    plans.set(key, result.plan);
    const subjects = result.plan.groups.map(group => subjectOf(group.message)).join(' | ');
    const count = result.plan.groups.length;
    return {
        ...choice,
        name: `${source} ${count} ${count === 1 ? 'commit' : 'commits'}: ${subjects}`,
        short: `${count} commits`,
        value: key,
        description: describePlan(result.plan, units),
    };
};

const parseMaxCommits = (value: number | undefined): number | undefined => {
    if (value === undefined) {
        return undefined;
    }
    if (!Number.isInteger(value) || value < 1) {
        throw new KnownError('--max-commits must be a whole number of at least 1.');
    }
    return value;
};

const editMessages = async (messages: readonly string[]): Promise<string[]> => {
    const edited: string[] = [];
    for (const message of messages) {
        edited.push(await editCommitMessage(message, 'Commit'));
    }
    return edited;
};

type ConfirmAction = 'yes' | 'no' | 'edit';

/** 'Commit these N groups?': commit, cancel, or edit every message first */
const confirmMessages = async (messages: string[], describe: (current: readonly string[]) => string): Promise<string[] | null> => {
    let current = messages;
    for (;;) {
        consoleManager.print(`\n${describe(current)}\n`);
        const { action } = await failOnClosedInput(
            inquirer.prompt<{ action: ConfirmAction }>([
                {
                    type: 'expand',
                    name: 'action',
                    message: `Make these ${current.length} commits?`,
                    default: 0,
                    choices: [
                        { key: 'y', name: 'Yes, commit them', value: 'yes' },
                        { key: 'n', name: 'No, cancel', value: 'no' },
                        { key: 'e', name: 'Edit the messages first', value: 'edit' },
                    ],
                },
            ])
        );
        if (action === 'yes') {
            return current;
        }
        if (action === 'no') {
            return null;
        }
        current = await editMessages(current);
    }
};

/** -e edits every message, then the y/n/e question unless -y; null when the user cancels */
const reviewMessages = async (
    messages: readonly string[],
    { edit, confirm }: Pick<SplitFlags, 'edit' | 'confirm'>,
    describe: (current: readonly string[]) => string
): Promise<string[] | null> => {
    const edited = edit ? await editMessages(messages) : [...messages];
    return confirm ? edited : confirmMessages(edited, describe);
};

/** "Created N commits", or the stop: which group, why, and what the user has now (detail) */
const reportSplit = (made: number, stop?: { readonly message: string; readonly reason: string; readonly detail: string }): void => {
    if (!stop) {
        consoleManager.printSuccess(`Created ${made} ${made === 1 ? 'commit' : 'commits'}.`);
        return;
    }
    throw new KnownError([`Stopped at "${subjectOf(stop.message)}": ${stop.reason}.`, stop.detail].join('\n'));
};

const report = (outcome: SplitOutcome): void =>
    reportSplit(
        outcome.commits.length,
        outcome.ok
            ? undefined
            : {
                  message: outcome.failedMessage,
                  reason: outcome.reason,
                  detail: [
                      `Committed ${outcome.commits.length} of ${outcome.commits.length + outcome.remaining}; the other ${outcome.remaining} stay staged.`,
                      'Fix the problem, then run "aicommit2 split --continue", or "aicommit2 split --abort" to stop here.',
                  ].join('\n'),
              }
    );

const progress = (index: number, total: number, message: string): void =>
    consoleManager.printInfo(`[${index + 1}/${total}] ${subjectOf(message)}`);

const RESUME_HINT =
    'The groups not yet committed stay staged. Run "aicommit2 split --continue" to finish, or "aicommit2 split --abort" to stop here.';

/** Executor errors are plain Errors; when a split is left pending, say how to resume it */
const asKnown = async <T>(work: Promise<T>, root: string): Promise<T> => {
    try {
        return await work;
    } catch (error) {
        if (error instanceof KnownError) {
            throw error;
        }
        const message = error instanceof Error ? error.message : String(error);
        const pending = await pendingSplit(root).catch(() => null);
        throw new KnownError(
            pending && !message.includes('--continue') && !message.includes('--abort') ? `${message}\n${RESUME_HINT}` : message
        );
    }
};

const reportJj = (outcome: JjSplitOutcome, total: number): void =>
    reportSplit(
        outcome.commits,
        outcome.ok
            ? undefined
            : {
                  message: outcome.failedMessage,
                  reason: outcome.reason,
                  detail: `Split off ${outcome.commits} of ${total}; the rest stay in the working-copy commit (@).`,
              }
    );

/** What differs between Git and jj: where the units come from and how a group becomes a commit */
interface SplitBackend {
    readonly vcs: string;
    /** Said when only one unit is found */
    readonly nothingToSplit: string;
    readonly readUnits: () => Promise<SplitUnit[]>;
    /** Shown with the plan: what the split will do beyond the plan itself */
    readonly note: () => string | undefined;
    readonly commit: (groups: ReadonlyArray<{ readonly message: string; readonly units: readonly SplitUnit[] }>) => Promise<void>;
}

const gitBackend = (root: string): SplitBackend => ({
    vcs: 'git',
    nothingToSplit: 'Only one change is staged, so there is nothing to split. Run aicommit2 to commit it.',
    note: () => undefined,
    readUnits: async () => parseStagedPatch(await readStagedPatch(root)),
    commit: async groups => {
        const patches: SplitGroup[] = groups.map(group => ({ message: group.message, patch: buildPatch(group.units) }));
        report(await asKnown(runGitSplit(patches, { cwd: root, onGroup: progress }), root));
    },
});

// jj split moves whole files, so jj units are files and a plan groups files. Like jj split itself,
// a description already on the working-copy commit stays with what remains there: the last commit
const jjBackend = (root: string): SplitBackend => {
    let description = '';
    return {
        vcs: 'jj',
        nothingToSplit: 'Only one file changed, so there is nothing to split. Run aicommit2 to describe it.',
        readUnits: async () => {
            description = await workingCopyDescription(root);
            return readJjUnits(root);
        },
        note: () => (description ? `The last commit keeps the working copy's description: "${subjectOf(description)}"` : undefined),
        commit: async groups => {
            const byFiles = groups.map(group => ({ message: group.message, paths: unitPaths(group.units) }));
            reportJj(await runJjSplit(byFiles, { cwd: root, onGroup: progress, keepDescription: description !== '' }), groups.length);
        },
    };
};

interface SplitFlags {
    readonly confirm: boolean;
    readonly dryRun: boolean;
    readonly edit: boolean;
    readonly autoSelect: boolean;
    readonly maxCommits?: number;
    readonly messageFlags: MessageFlagValues;
}

const continueSplit = async ({ confirm, edit }: SplitFlags, root: string): Promise<void> => {
    const pending = await asKnown(pendingSplit(root), root);
    if (!pending) {
        throw new KnownError('No stopped split to continue.');
    }
    const messages = pending.map(group => group.message);
    // The last group landed before an interrupt: only the saved plan is left to clear
    if (messages.length === 0) {
        report(await asKnown(continueGitSplit({ cwd: root, onGroup: progress }), root));
        return;
    }
    const reviewed = await reviewMessages(messages, { edit, confirm }, current =>
        current.map((message, index) => `${index + 1}. ${subjectOf(message)}`).join('\n')
    );
    if (!reviewed) {
        consoleManager.printCancelledCommit();
        return;
    }
    report(await asKnown(continueGitSplit({ cwd: root, onGroup: progress }, reviewed), root));
};

const startSplit = async (flags: SplitFlags, pipedDryRun: boolean, root: string, backend: SplitBackend): Promise<void> => {
    if (backend.vcs === 'git' && (await asKnown(pendingSplit(root), root))) {
        throw new KnownError(
            'A split stopped earlier. Run "aicommit2 split --continue" to finish it, or "aicommit2 split --abort" to drop it.'
        );
    }
    const units = await backend.readUnits();
    if (units.length === 0) {
        throw new KnownError(ErrorMessages.noStagedChanges(backend.vcs), { code: ErrorCode.NO_STAGED_CHANGES });
    }
    if (units.length === 1) {
        throw new KnownError(backend.nothingToSplit);
    }

    const config = await getConfig(buildMessageConfigOverrides(flags.messageFlags), []);
    await initializeLogger(config);
    forceMessageFlagsOnProviders(config, flags.messageFlags);
    const availableAIs = getAvailableAIs(config, 'commit');
    if (availableAIs.length === 0) {
        throw new KnownError(ErrorMessages.noApiKeysConfigured(), { code: ErrorCode.MISSING_API_KEY });
    }

    const files = [...new Set(units.map(unit => unit.path))];
    consoleManager.printInfo(`Splitting ${units.length} changes in ${files.length} ${files.length === 1 ? 'file' : 'files'}`);
    const manager = new AIRequestManager(config, { diff: renderUnits(units), files }, await getBranchName(), await getRecentCommits(5));
    const prompt = splitPlanPrompt(
        { ...DEFAULT_PROMPT_OPTIONS, locale: config.locale, type: config.type, maxLength: config.maxLength },
        flags.maxCommits
    );
    const plans = new Map<string, SplitPlan>();
    const requests$ = manager
        .createSplitPlanRequests$(availableAIs, prompt)
        .pipe(map(choice => toPlanChoice(choice, units, flags.maxCommits, plans)));
    const picked = await selectCommitMessage(manager, availableAIs, flags.autoSelect || flags.confirm || pipedDryRun, requests$);
    const plan = plans.get(picked.value);
    if (!plan) {
        throw new KnownError('No usable split plan was generated.');
    }

    const note = backend.note();
    if (flags.dryRun) {
        process.stdout.write(`${describePlan(plan, units)}${note ? `\n${note}` : ''}\n`);
        return;
    }

    const messages = await reviewMessages(
        plan.groups.map(group => group.message),
        flags,
        current => {
            const shown = describePlan(
                { ...plan, groups: plan.groups.map((group, index) => ({ ...group, message: current[index] })) },
                units
            );
            return note ? `${shown}\n${note}` : shown;
        }
    );
    if (!messages) {
        consoleManager.printCancelledCommit();
        return;
    }
    if (flags.confirm && note) {
        consoleManager.printInfo(note);
    }
    await backend.commit(
        plan.groups.map((group, index) => {
            const ids = new Set(group.unitIds);
            return { message: messages[index], units: units.filter(unit => ids.has(unit.id)) };
        })
    );
};

export default command(
    {
        name: 'split',
        help: {
            description: 'Split the staged changes into several commits, one per logical change (Git by hunk, jj by file)',
            examples: ['aicommit2 split', 'aicommit2 split --dry-run', 'aicommit2 split -y --max-commits 4', 'aicommit2 split --continue'],
        },
        flags: {
            ...sharedMessageFlags,
            confirm: {
                type: Boolean,
                description: 'Commit the first usable plan without asking (default: false)',
                alias: 'y',
                default: false,
            },
            'dry-run': {
                type: Boolean,
                description: 'Print the chosen plan without committing',
                alias: 'd',
                default: false,
            },
            'max-commits': {
                type: Number,
                description: 'Most commits a plan may make; extra groups merge into the last one',
            },
            continue: {
                type: Boolean,
                description: 'Finish a split that stopped on a failed commit',
                default: false,
            },
            abort: {
                type: Boolean,
                description: 'Drop a stopped split; the staged changes stay as they are',
                default: false,
            },
        },
    },
    argv => {
        (async () => {
            const dryRun = argv.flags['dry-run'];
            const pipedDryRun = isPipedDryRun(dryRun);
            if (pipedDryRun) {
                routeConsoleToStderr();
            }
            if ([argv.flags.continue, argv.flags.abort, dryRun].filter(Boolean).length > 1) {
                throw new KnownError('--continue, --abort and --dry-run cannot be combined.');
            }
            const flags: SplitFlags = {
                // --auto-select skips the picker and the final confirmation, as it does for aicommit2 itself
                confirm: argv.flags.confirm || argv.flags['auto-select'],
                dryRun,
                edit: argv.flags.edit,
                autoSelect: argv.flags['auto-select'],
                maxCommits: parseMaxCommits(argv.flags['max-commits']),
                messageFlags: {
                    locale: argv.flags.locale,
                    generate: argv.flags.generate,
                    type: argv.flags.type,
                    prompt: argv.flags.prompt,
                    includeBody: argv.flags['include-body'],
                    disableLowerCase: argv.flags['disable-lowercase'],
                    verbose: argv.flags.verbose,
                },
            };

            consoleManager.printTitle();
            // Refused before the repository check, which would otherwise fail on a missing yadm first
            if (process.env.FORCE_YADM === 'true' || process.argv.includes('--yadm')) {
                throw new KnownError(YADM_NOT_SUPPORTED);
            }
            // Every git call runs at the top level: from a subdirectory, git apply --cached skips paths outside it
            const root = await assertGitRepo();
            const vcs = await getVCSName();
            if (vcs === 'yadm') {
                throw new KnownError(YADM_NOT_SUPPORTED);
            }
            if (vcs === 'jujutsu') {
                if (argv.flags.continue || argv.flags.abort) {
                    throw new KnownError(
                        '--continue and --abort apply to Git only: on jj, a split that stops leaves the rest in the working-copy commit (@).'
                    );
                }
                await startSplit(flags, pipedDryRun, root, jjBackend(root));
                return;
            }
            if (vcs !== 'git') {
                throw new KnownError(`aicommit2 split is not supported for ${vcs}.`);
            }

            if (argv.flags.abort) {
                if (!(await pendingSplit(root).catch(() => true))) {
                    consoleManager.printInfo('No stopped split to drop.');
                    return;
                }
                await abortGitSplit(root);
                consoleManager.printSuccess('Dropped the stopped split. The staged changes stay as they are.');
                return;
            }
            if (argv.flags.continue) {
                await continueSplit(flags, root);
                return;
            }
            await startSplit(flags, pipedDryRun, root, gitBackend(root));
        })().catch(error => {
            consoleManager.printError(error.message);
            handleCliError(error);
            process.exit(1);
        });
    }
);
