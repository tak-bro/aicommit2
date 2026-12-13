// Suppress Node.js ExperimentalWarning (e.g., node:sqlite from Copilot SDK)
// Setting this env var before module loading prevents the C++ layer from emitting warnings to stderr
if (!process.env.NODE_NO_WARNINGS) {
    process.env.NODE_NO_WARNINGS = '1';
}

import { cli } from 'cleye';

import pkg from '../package.json';
import aicommit2, { retryCommit } from './commands/aicommit2.js';
import configCommand from './commands/config.js';
import { doctorCommand } from './commands/doctor.js';
import githubLoginCommand from './commands/github-login.js';
import hookCommand, { isCalledFromGitHook } from './commands/hook.js';
import logCommand from './commands/log.js';
import preCommitHook from './commands/pre-commit-hook.js';
import prepareCommitMessageHook from './commands/prepare-commit-msg-hook.js';
import rewriteCommand from './commands/rewrite.js';
import setupCommand from './commands/setup.js';
import splitCommand from './commands/split.js';
import { statsCommand } from './commands/stats.js';
import { watchGit } from './commands/watch-git.js';
import { ConsoleManager } from './managers/console.manager.js';
import { RawConfig, ValidConfig, getConfig } from './utils/config.js';
import { handleCliError } from './utils/error.js';
import { renderGroupedHelp } from './utils/help-renderer.js';
import { initializeLogger, logger } from './utils/logger.js';
import { isPipedDryRun, routeConsoleToStderr, sharedMessageFlags } from './utils/message-flags.js';

const rawArgv = process.argv.slice(2);
const { version, description } = pkg;

cli(
    {
        name: 'aicommit2',
        version,
        /**
         * Since this is a wrapper around `git commit`,
         * flags should not overlap with it
         * https://git-scm.com/docs/git-commit
         */
        flags: {
            ...sharedMessageFlags,
            exclude: {
                type: [String],
                description: 'Files to exclude from AI analysis (they are still staged and committed)',
                alias: 'x',
            },
            'include-generated': {
                type: Boolean,
                description: 'Send generated-file diffs too (default: false, only their names are sent; lockfiles stay name-only)',
                default: false,
            },
            all: {
                type: Boolean,
                description: 'Automatically stage changes in tracked files for the commit',
                alias: 'a',
                default: false,
            },
            'add-all': {
                type: Boolean,
                description: 'Stage all changes, including untracked files, like git add -A (Git only)',
                alias: 'A',
                default: false,
            },
            confirm: {
                type: Boolean,
                description: 'Skip confirmation when committing after message generation (default: false)',
                alias: 'y',
                default: false,
            },
            clipboard: {
                type: Boolean,
                description: 'Copy the selected message to the clipboard',
                alias: 'c',
                default: false,
            },
            'watch-commit': {
                type: Boolean,
                default: false,
            },
            'hook-mode': {
                type: Boolean,
                description: 'Run in git hook mode, allowing chaining with other hooks',
                default: false,
            },
            'pre-commit': {
                type: Boolean,
                description: 'Run in pre-commit Framework, allowing chaining with other hooks',
                default: false,
            },
            git: {
                type: Boolean,
                description: 'Force use Git (overrides auto-detection)',
                default: false,
            },
            yadm: {
                type: Boolean,
                description: 'Force use YADM (overrides auto-detection)',
                default: false,
            },
            jj: {
                type: Boolean,
                description: 'Force use Jujutsu (overrides auto-detection)',
                default: false,
            },
            'jj-auto-new': {
                type: Boolean,
                description: 'Run jj new after jj describe (default: false, only describe)',
                default: false,
            },
            'dry-run': {
                type: Boolean,
                description: 'Generate commit message without committing (output only)',
                alias: 'd',
                default: false,
            },
            retry: {
                type: Boolean,
                description: 'Commit the message a failed commit saved, without generating a new one',
                default: false,
            },
            output: {
                type: String,
                description: 'Output format for non-interactive mode (json). For LazyGit integration',
                alias: 'o',
            },
        },

        commands: [
            configCommand,
            doctorCommand,
            githubLoginCommand,
            hookCommand,
            logCommand,
            rewriteCommand,
            setupCommand,
            splitCommand,
            statsCommand,
        ],

        help: {
            description,
            render: renderGroupedHelp,
        },

        ignoreArgv: type => type === 'unknown-flag' || type === 'argument',
    },
    async argv => {
        // Before anything prints, including the config error below: `$(aicommit2 -d)` must
        // capture the message alone, never an error text that git would commit
        if (isPipedDryRun(argv.flags['dry-run'], argv.flags.output === 'json')) {
            routeConsoleToStderr();
        }

        // Needs no provider, so it runs before the config that a retry must not depend on
        if (argv.flags.retry) {
            // --retry always commits, so a flag that promises no commit must not be silently ignored
            if (argv.flags['dry-run'] || argv.flags.clipboard) {
                new ConsoleManager().printError('--retry cannot be combined with --dry-run or --clipboard: it always commits.');
                process.exit(1);
            }
            await retryCommit(rawArgv);
            return;
        }

        const cliOverrides: RawConfig = {};
        if (argv.flags.verbose) {
            cliOverrides.logLevel = 'verbose';
        }

        // Nothing above catches here, so an unreadable or invalid config file would surface
        // as a raw unhandled rejection instead of the message it carries.
        let config: ValidConfig;
        try {
            config = await getConfig(cliOverrides, rawArgv);
        } catch (error) {
            const consoleManager = new ConsoleManager();
            consoleManager.printError((error as Error).message);
            // Parsing stops at the first bad value, so point at the command that reports all of them
            consoleManager.printInfo('Run `aicommit2 config validate` to check the whole configuration file.');
            handleCliError(error);
            process.exit(1);
        }

        await initializeLogger(config);
        logger.info(`aicommit2 version: ${version}`);
        if (argv.flags['pre-commit']) {
            preCommitHook(
                argv.flags.locale,
                argv.flags.generate,
                argv.flags.exclude,
                argv.flags.type,
                argv.flags.prompt,
                argv.flags['include-body'],
                argv.flags.verbose
            );
            return;
        }

        if (argv.flags['hook-mode'] || isCalledFromGitHook) {
            prepareCommitMessageHook(
                argv.flags.locale,
                argv.flags.generate,
                argv.flags.exclude,
                argv.flags.type,
                argv.flags.prompt,
                argv.flags['include-body'],
                argv.flags.verbose
            );
            return;
        }

        if (argv.flags['watch-commit']) {
            watchGit(argv.flags.locale, argv.flags.generate, argv.flags.exclude, argv.flags.prompt, argv.flags.verbose, rawArgv);
            return;
        }

        aicommit2(
            argv.flags.locale,
            argv.flags.generate,
            argv.flags.exclude,
            // `-A` is a superset of `-a`, so it wins when both are given
            argv.flags['add-all'] ? 'all' : argv.flags.all ? 'tracked' : 'none',
            argv.flags.type,
            argv.flags.confirm,
            argv.flags.clipboard,
            argv.flags.prompt,
            argv.flags['include-body'],
            argv.flags['auto-select'],
            argv.flags.edit,
            argv.flags['disable-lowercase'],
            argv.flags.verbose,
            argv.flags['dry-run'],
            argv.flags['jj-auto-new'],
            argv.flags.output,
            argv.flags['include-generated'],
            rawArgv
        );
    },
    rawArgv
);
