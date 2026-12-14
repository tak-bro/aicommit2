import { expect, testSuite } from 'manten';
import MarkdownIt from 'markdown-it';

import { extractFaqs, renderPage, resolveHref } from '../../../scripts/docs/build-site.js';
import { githubSlug } from '../../../scripts/docs/site-paths.js';

const routes = new Map([
    ['docs/providers/openai.md', 'providers/openai/'],
    ['docs/settings.md', 'settings/'],
]);

export default testSuite(({ describe }) => {
    describe('docs site', ({ test }) => {
        test('relative links go to site routes, other repo files to GitHub', () => {
            expect(resolveHref('./openai.md#setup', 'docs/providers/anthropic.md', routes)).toBe('/aicommit2/providers/openai/#setup');
            expect(resolveHref('../settings.md', 'docs/providers/anthropic.md', routes)).toBe('/aicommit2/settings/');
            expect(resolveHref('../../README.md#configuration', 'docs/providers/openai.md', routes)).toBe(
                'https://github.com/tak-bro/aicommit2/blob/main/README.md#configuration'
            );
            expect(resolveHref('../img/demo.gif', 'docs/index.md', routes)).toBe(
                'https://github.com/tak-bro/aicommit2/raw/main/img/demo.gif'
            );
            expect(resolveHref('https://example.com/x.md', 'docs/index.md', routes)).toBe('https://example.com/x.md');
            expect(resolveHref('#local', 'docs/index.md', routes)).toBe('#local');
        });

        test('heading anchors match GitHub', () => {
            expect(githubSlug('Project Configuration')).toBe('project-configuration');
            expect(githubSlug('Contributors ✨')).toBe('contributors-');
            expect(githubSlug('How do I use `aicommit2 rewrite`?')).toBe('how-do-i-use-aicommit2-rewrite');
            expect(githubSlug('<a href="https://openai.com/">OpenAI</a>')).toBe('openai');
        });

        test('relative links in raw HTML are rewritten too', () => {
            const html = renderPage(
                {
                    source: 'docs/guide/x.md',
                    route: 'guide/x/',
                    markdown:
                        '# X\n\n<p align="center"><img src="../../img/demo.gif" alt="demo"></p>\n\nSee <a href="../settings.md">settings</a>.\n',
                },
                routes
            );
            expect(html).toMatch('src="https://github.com/tak-bro/aicommit2/raw/main/img/demo.gif"');
            expect(html).toMatch('href="/aicommit2/settings/"');
        });

        test('tables scroll inside a focusable region named by their heading', () => {
            const html = renderPage(
                { source: 'docs/x.md', route: 'x/', markdown: '# X\n\n## Config keys\n\n| a | b |\n|---|---|\n| 1 | 2 |\n' },
                routes
            );
            expect(html).toMatch('<div class="table-scroll" role="region" tabindex="0" aria-label="Config keys"><table role="table">');
            expect(html).toMatch('<th scope="row" role="rowheader">1</th>\n<td role="cell" data-label="b">2</td>');
            expect(html).toMatch('</table>\n</div>');
        });

        test('code blocks carry a copy button', () => {
            const html = renderPage({ source: 'docs/x.md', route: 'x/', markdown: '# X\n\n```sh\nnpm i -g x\n```\n' }, routes);
            expect(html).toMatch(
                '<div class="code-block"><div class="code-bar"><button type="button" class="copy" aria-live="polite">Copy</button></div><pre>'
            );
        });

        test('question H2s become FAQ entries with their commands', () => {
            const tokens = new MarkdownIt().parse(
                '# T\n\n## How do I install it?\n\nRun:\n\n```sh\nnpm i -g x\nx setup\n```\n\n## Not a question\n\ntext\n',
                {}
            );
            expect(extractFaqs(tokens)).toEqual([
                { question: 'How do I install it?', answer: 'Run: npm i -g x; x setup', commands: ['npm i -g x', 'x setup'] },
            ]);
        });
    });
});
