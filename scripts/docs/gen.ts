import { captureHelp, findDrift, renderDocs, writeDocs } from './generate.js';

// pnpm docs:gen writes the generated docs; pnpm docs:check (--check) fails when the committed ones differ
const root = process.cwd();
const check = process.argv.includes('--check');

const run = async (): Promise<void> => {
    const rendered = await renderDocs(root, captureHelp(root));
    if (!check) {
        await writeDocs(root, rendered);
        console.log(`docs:gen wrote ${rendered.size} files`);
        return;
    }
    const drift = await findDrift(root, rendered);
    if (drift.length > 0) {
        console.error(['Generated docs are out of date. Run pnpm docs:gen and commit the result:', ...drift].join('\n  '));
        process.exitCode = 1;
        return;
    }
    console.log(`docs:check ok (${rendered.size} files)`);
};

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
