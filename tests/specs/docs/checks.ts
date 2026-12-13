import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { expect, testSuite } from 'manten';

import { auditLinks, auditSite } from '../../../scripts/docs/checks.js';
import { SITE_URL } from '../../../scripts/docs/site-paths.js';

const page = (route: string, { canonical = true, body = '' } = {}): string =>
    [
        '<html lang="en"><head><title>T</title><meta name="description" content="D">',
        canonical ? `<link rel="canonical" href="${SITE_URL}${route}">` : '',
        '<meta property="og:image" content="https://example.com/og.png">',
        '<script type="application/ld+json">{"@graph":[{"@type":"SoftwareApplication"}]}</script></head>',
        `<body><h2 id="how">How do I use it?</h2>${body}</body></html>`,
    ].join('');

const withDir = async (run: (dir: string) => Promise<void>): Promise<void> => {
    const dir = await mkdtemp(path.join(tmpdir(), 'aic2-audit-'));
    try {
        await run(dir);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
};

const write = async (dir: string, rel: string, content: string): Promise<void> => {
    await mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await writeFile(path.join(dir, rel), content);
};

export default testSuite(({ describe }) => {
    describe('docs audits', ({ test }) => {
        test('the site audit passes a good site and reports each planted flaw', async () => {
            await withDir(async out => {
                const sitemap = (routes: string[]): string => routes.map(route => `<loc>${SITE_URL}${route}</loc>`).join('');
                await write(out, 'index.html', page('', { body: '<a href="#how">ok</a><a href="/aicommit2/good/#how">ok</a>' }));
                await write(out, 'good/index.html', page('good/'));
                for (const name of ['robots.txt', 'llms-full.txt']) {
                    await write(out, name, 'x');
                }
                await write(out, 'llms.txt', `- [Good](${SITE_URL}good/)`);
                await write(out, 'sitemap.xml', sitemap(['', 'good/']));
                expect(await auditSite(out)).toEqual({ problems: [], count: 2 });

                await write(
                    out,
                    'bad/index.html',
                    page('bad/', { canonical: false, body: '<a href="#nope">x</a><a href="../good/">x</a>' })
                );
                await write(out, 'llms.txt', `- [Gone](${SITE_URL}gone/)`);
                const { problems } = await auditSite(out);
                expect(problems).toEqual([
                    `bad: canonical is not ${SITE_URL}bad/`,
                    'bad: not in sitemap.xml',
                    'bad: dead anchor #nope',
                    'bad: relative link not rewritten ../good/',
                    `llms.txt: ${SITE_URL}gone/ has no built page`,
                ]);
            });
        });

        test('the link audit reports a missing file and a missing heading', async () => {
            await withDir(async root => {
                await write(root, 'docs/a.md', '# A\n\n## Setup steps\n');
                await write(root, 'README.md', '[ok](docs/a.md#setup-steps) [ok](https://example.com)\n');
                expect(await auditLinks(root)).toEqual({ problems: [], count: 1 });

                await write(root, 'README.md', '[x](docs/a.md#nope) [y](docs/missing.md)\n');
                expect((await auditLinks(root)).problems).toEqual([
                    'README.md: docs/a.md#nope → missing heading',
                    'README.md: docs/missing.md → missing file',
                ]);
            });
        });
    });
});
