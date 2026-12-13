import path from 'node:path';

import { OUT_DIR } from './build-site.js';
import { auditLinks, auditSite } from './checks.js';

// pnpm docs:audit checks the built site; pnpm docs:audit --links checks relative links in README.md and docs/**/*.md
const root = process.cwd();
const links = process.argv.includes('--links');

(links ? auditLinks(root) : auditSite(path.join(root, OUT_DIR)))
    .then(({ problems, count }) => {
        if (problems.length > 0) {
            console.error(['docs audit failed:', ...problems].join('\n  '));
            process.exitCode = 1;
            return;
        }
        console.log(links ? `links ok: ${count} links` : `audit ok: ${count} pages`);
    })
    .catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
