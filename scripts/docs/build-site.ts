import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import MarkdownIt from 'markdown-it';

import { listFiles } from './generate.js';
import { SITE_URL, createSlugger, docDescription, docRoute, docTitle, isPublished, routeUrl, stripInline } from './site-paths.js';
import pkg from '../../package.json';

import type Token from 'markdown-it/lib/token.mjs';

export const OUT_DIR = 'site-dist';
const REPO_URL = 'https://github.com/tak-bro/aicommit2';
export const BASE_PATH = new URL(SITE_URL).pathname;
// The repository's custom social preview (gh repo view --json openGraphImageUrl), so the site ships no image of its own
const OG_IMAGE = 'https://repository-images.githubusercontent.com/750368232/d229c21b-3e0c-4051-b5b5-457a6833daec';

export interface Page {
    /** repo-relative markdown path, or "(index) <prefix>" for a generated section index */
    readonly source: string;
    readonly route: string;
    readonly markdown: string;
}

export interface Faq {
    readonly question: string;
    readonly answer: string;
    readonly commands: string[];
}

const escapeHtml = (text: string): string =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// "<" inside JSON-LD would let a string close the script element; JSON allows the escaped form
const safeJson = (value: object): string => JSON.stringify(value).replace(/</g, '\\u003c');

const pageUrl = routeUrl;

/** A relative link in a markdown file: a published doc goes to its site route, any other repo file to GitHub */
export const resolveHref = (href: string, source: string, routes: Map<string, string>): string => {
    if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href) || source.startsWith('(index)')) {
        return href;
    }
    const [target, anchor] = href.split('#');
    const suffix = anchor ? `#${anchor}` : '';
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(source), target));
    const route = routes.get(resolved);
    if (route !== undefined) {
        return `${BASE_PATH}${route}${suffix}`;
    }
    const kind = /\.(png|gif|jpe?g|svg|webp)$/i.test(resolved) ? 'raw' : 'blob';
    return `${REPO_URL}/${kind}/main/${resolved}${suffix}`;
};

const createRenderer = (source: string, routes: Map<string, string>): MarkdownIt => {
    // html: true — every source is a markdown file committed to this repository; no outside input reaches the renderer
    const md = new MarkdownIt({ html: true, linkify: false });
    md.core.ruler.push('heading_ids', state => {
        const slug = createSlugger();
        state.tokens.forEach((token, index) => {
            if (token.type === 'heading_open') {
                token.attrSet('id', slug(state.tokens[index + 1]?.content ?? ''));
            }
        });
    });
    // Raw HTML (README-style <img>, <a>) carries its own href/src; send those through the same rewrite
    const rewriteRawHtml = (html: string): string =>
        html.replace(/\b(href|src)="([^"]+)"/g, (_match, name: string, value: string) => `${name}="${resolveHref(value, source, routes)}"`);
    md.renderer.rules.html_block = (tokens, idx) => rewriteRawHtml(tokens[idx].content);
    md.renderer.rules.html_inline = (tokens, idx) => rewriteRawHtml(tokens[idx].content);
    const rewriteAttr = (token: Token, attr: string): void => {
        const value = token.attrGet(attr);
        if (value) {
            token.attrSet(attr, resolveHref(value, source, routes));
        }
    };
    // Tables: the first cell of each body row is its row header, and every cell carries its column name so narrow
    // screens can stack rows (site.css); explicit ARIA roles keep the table semantics when CSS changes display
    md.core.ruler.push('table_cells', state => {
        let headers: string[] = [];
        let column = 0;
        state.tokens.forEach((token, index) => {
            switch (token.type) {
                case 'table_open':
                    headers = [];
                    token.attrSet('role', 'table');
                    break;
                case 'thead_open':
                case 'tbody_open':
                    token.attrSet('role', 'rowgroup');
                    break;
                case 'tr_open':
                    column = 0;
                    token.attrSet('role', 'row');
                    break;
                case 'th_open':
                    headers.push(plainText(state.tokens[index + 1]?.content ?? ''));
                    token.attrSet('role', 'columnheader');
                    break;
                case 'td_open':
                    if (column === 0) {
                        token.tag = 'th';
                        token.attrSet('scope', 'row');
                        token.attrSet('role', 'rowheader');
                    } else {
                        token.attrSet('role', 'cell');
                        token.attrSet('data-label', headers[column] ?? '');
                    }
                    column += 1;
                    break;
                case 'td_close':
                    if (column === 1) {
                        token.tag = 'th';
                    }
                    break;
                default:
            }
        });
    });
    // A wide table scrolls inside a region the keyboard can reach, named by the heading above it
    md.renderer.rules.table_open = (tokens, idx, options, _env, self) => {
        const heading = tokens
            .slice(0, idx)
            .reverse()
            .findIndex(token => token.type === 'heading_open');
        const label = heading < 0 ? 'Table' : plainText(tokens[idx - heading]?.content ?? '') || 'Table';
        return `<div class="table-scroll" role="region" tabindex="0" aria-label="${escapeHtml(label)}">${self.renderToken(tokens, idx, options)}`;
    };
    md.renderer.rules.table_close = (tokens, idx, options, _env, self) => `${self.renderToken(tokens, idx, options)}</div>\n`;
    // Every code block gets a copy button; the bar stays hidden until COPY_SCRIPT runs
    const renderFence = md.renderer.rules.fence;
    md.renderer.rules.fence = (tokens, idx, options, env, self) =>
        `<div class="code-block"><div class="code-bar"><button type="button" class="copy" aria-live="polite">Copy</button></div>${
            renderFence ? renderFence(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options)
        }</div>\n`;
    md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
        rewriteAttr(tokens[idx], 'href');
        return self.renderToken(tokens, idx, options);
    };
    // The default image rule fills alt from the token's children, so it stays in the chain
    const renderImage = md.renderer.rules.image;
    md.renderer.rules.image = (tokens, idx, options, env, self) => {
        rewriteAttr(tokens[idx], 'src');
        return renderImage ? renderImage(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options);
    };
    return md;
};

const plainText = stripInline;

/** Every H2 phrased as a question, with the prose and commands under it until the next H1/H2 */
export const extractFaqs = (tokens: Token[]): Faq[] => {
    const faqs: Faq[] = [];
    let current: { question: string; answer: string[]; commands: string[] } | undefined;
    const close = (): void => {
        if (current && current.answer.length > 0) {
            faqs.push({ question: current.question, answer: current.answer.join(' ').trim(), commands: current.commands });
        }
    };
    tokens.forEach((token, index) => {
        if (token.type === 'heading_open' && (token.tag === 'h1' || token.tag === 'h2')) {
            close();
            const text = plainText(tokens[index + 1]?.content ?? '');
            current = token.tag === 'h2' && text.endsWith('?') ? { question: text, answer: [], commands: [] } : undefined;
            return;
        }
        if (!current) {
            return;
        }
        if (token.type === 'inline' && tokens[index - 1]?.type !== 'heading_open' && token.content.trim()) {
            current.answer.push(plainText(token.content));
        }
        if (token.type === 'fence') {
            const lines = token.content.split('\n').filter(line => line.trim() && !line.trim().startsWith('#'));
            current.commands.push(...lines);
            current.answer.push(lines.join('; '));
        }
    });
    close();
    return faqs;
};

/** The maintainer, by the same @id as taklabs.dev, so engines tie this site to the rest of their work */
const AUTHOR = {
    '@type': 'Person',
    '@id': 'https://taklabs.dev/#tak',
    name: 'tak',
    url: 'https://taklabs.dev/',
    sameAs: ['https://github.com/tak-bro'],
} as const;

/** IndexNow key: served at /<key>.txt; the docs workflow names it when it tells Bing and Naver the pages changed */
const INDEXNOW_KEY = '9d80510f7cd77896ab2fec4719e65d27';

/** Naver Search Advisor ownership file: Naver fetches it from the site root; deleting it unverifies the site */
const NAVER_VERIFICATION = 'navera7d378c17066ef5f8f997c9652b92829.html';

export const structuredData = (page: Page, title: string, description: string, faqs: Faq[]): object => {
    const graph: object[] = [
        {
            '@type': 'SoftwareApplication',
            '@id': `${SITE_URL}#software`,
            name: 'aicommit2',
            description: pkg.description,
            applicationCategory: 'DeveloperApplication',
            operatingSystem: 'macOS, Linux, Windows',
            url: SITE_URL,
            downloadUrl: 'https://www.npmjs.com/package/aicommit2',
            license: 'https://opensource.org/licenses/MIT',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
            author: AUTHOR,
            codeRepository: REPO_URL,
        },
        {
            '@type': 'TechArticle',
            headline: title,
            description,
            url: pageUrl(page.route),
            about: { '@id': `${SITE_URL}#software` },
            author: { '@id': AUTHOR['@id'] },
        },
    ];
    if (faqs.length > 0) {
        graph.push({
            '@type': 'FAQPage',
            mainEntity: faqs.map(faq => ({
                '@type': 'Question',
                name: faq.question,
                acceptedAnswer: { '@type': 'Answer', text: faq.answer.slice(0, 1000) },
            })),
        });
    }
    faqs.filter(faq => faq.question.startsWith('How do I') && faq.commands.length >= 2).forEach(faq =>
        graph.push({
            '@type': 'HowTo',
            name: faq.question.replace(/\?$/, ''),
            step: faq.commands.map((command, index) => ({ '@type': 'HowToStep', position: index + 1, text: command })),
        })
    );
    return { '@context': 'https://schema.org', '@graph': graph };
};

const NAV = [
    { label: 'Guides', route: 'guide/' },
    { label: 'Providers', route: 'providers/' },
    { label: 'CLI', route: 'reference/cli/' },
    { label: 'Config', route: 'reference/config/' },
    { label: 'Compare', route: 'compare/' },
];

/** The pages of one nav section, listed beside each page in that section */
export interface Desk {
    readonly label: string;
    readonly route: string;
    readonly items: { route: string; title: string }[];
}

// Fills each code block's copy button; without JavaScript the bar stays hidden (site.css .code-bar)
const COPY_SCRIPT = `<script>
document.querySelectorAll('.code-block .copy').forEach(button => {
    const code = button.parentElement.nextElementSibling.textContent.replace(/\\n$/, '');
    const first = code.split('\\n').find(line => line.trim() && !line.trim().startsWith('#')) ?? '';
    const label = 'Copy: ' + (first.length > 48 ? first.slice(0, 47) + '…' : first.trim());
    const show = (text, name) => { button.textContent = text; button.setAttribute('aria-label', name); };
    show('Copy', label);
    button.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(code);
            show('Copied', 'Copied');
        } catch {
            show('Copy failed, select the text', 'Copy failed, select the text');
        }
        setTimeout(() => show('Copy', label), 2000);
    });
});
</script>`;

// The home page's demonstration: one staged diff and what three providers might file for it (example output, not a benchmark)
const STORY = `<figure class="story" aria-labelledby="story-caption">
<p class="story-slug">The story · <span class="slug-wide">staged diff · src/auth/client.ts</span><span class="slug-phone">one staged diff, three providers</span></p>
<pre class="story-diff" aria-label="Staged diff"><code><span class="del">- if (res.status === 401) throw new AuthError()</span>
<span class="add">+ if (res.status === 401) {</span>
<span class="add">+     await refreshToken()</span>
<span class="add">+     return retry(req)</span>
<span class="add">+ }</span></code></pre>
<ol class="slips">
<li class="slip"><span class="slip-head">Slip 1 · OpenAI</span><code>feat(auth): add token refresh on 401</code></li>
<li class="slip slip-kept"><span class="slip-head">Slip 2 · Anthropic</span><code>fix(auth): retry request after refreshing the token</code><svg class="pencil" viewBox="0 0 64 40" role="img" aria-label="Kept"><path d="M4 22 L22 36 L60 4" /></svg></li>
<li class="slip"><span class="slip-head">Slip 3 · Gemini</span><code>feat: refresh expired tokens automatically</code></li>
</ol>
<figcaption id="story-caption">Example output. aicommit2 sends the staged diff to every provider you configure at the same time; you keep one message.</figcaption>
</figure>`;

const layout = (
    page: Page,
    title: string,
    description: string,
    body: string,
    jsonLd: object,
    routes: Set<string>,
    desks: Map<string, Desk>
): string => {
    const url = pageUrl(page.route);
    const home = page.route === '';
    const fullTitle = home ? `aicommit2: AI commit messages for Git, Jujutsu and YADM` : `${title} | aicommit2`;
    const section = NAV.find(item => page.route.startsWith(item.route));
    const nav = NAV.filter(item => routes.has(item.route))
        .map(item => {
            const current = page.route === item.route ? ' aria-current="page"' : item === section ? ' aria-current="true"' : '';
            return `<a href="${BASE_PATH}${item.route}"${current}>${item.label}</a>`;
        })
        .join('');
    const crumbs = [
        `<li><a href="${BASE_PATH}">aicommit2 docs</a></li>`,
        ...(section && page.route !== section.route ? [`<li><a href="${BASE_PATH}${section.route}">${section.label}</a></li>`] : []),
        ...(home ? [] : [`<li aria-current="page">${escapeHtml(section && page.route === section.route ? section.label : title)}</li>`]),
    ].join('');
    const desk = section ? desks.get(section.route) : undefined;
    const deskNav = desk
        ? [
              `<nav class="desk-list" aria-label="${desk.label} pages">`,
              `<p class="desk-head"><a href="${BASE_PATH}${desk.route}"${page.route === desk.route ? ' aria-current="page"' : ''}>${desk.label}</a></p>`,
              '<ul>',
              ...desk.items.map(
                  item =>
                      `<li><a href="${BASE_PATH}${item.route}"${item.route === page.route ? ' aria-current="page"' : ''}>${escapeHtml(item.title)}</a></li>`
              ),
              '</ul>',
              '</nav>',
          ].join('\n')
        : '';
    const edit = page.source.endsWith('.md') ? `<a href="${REPO_URL}/blob/main/${page.source}">Edit this page on GitHub</a>` : '';
    const main = home
        ? ['<main id="main" class="front">', `<div class="front-copy">${body}</div>`, STORY, '</main>']
        : [`<div class="desk${desk ? '' : ' desk-solo'}">`, '<main id="main">', body, '</main>', deskNav, '</div>'];
    return [
        '<!doctype html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        `<title>${escapeHtml(fullTitle)}</title>`,
        `<meta name="description" content="${escapeHtml(description)}">`,
        `<link rel="canonical" href="${url}">`,
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="aicommit2">',
        `<meta property="og:title" content="${escapeHtml(title)}">`,
        `<meta property="og:description" content="${escapeHtml(description)}">`,
        `<meta property="og:url" content="${url}">`,
        `<meta property="og:image" content="${OG_IMAGE}">`,
        '<meta name="twitter:card" content="summary_large_image">',
        `<link rel="icon" href="${BASE_PATH}favicon.svg" type="image/svg+xml">`,
        `<link rel="preload" href="${BASE_PATH}fonts/ibm-plex-sans-latin.woff2" as="font" type="font/woff2" crossorigin>`,
        "<script>document.documentElement.classList.add('js')</script>",
        `<link rel="stylesheet" href="${BASE_PATH}site.css">`,
        `<script type="application/ld+json">${safeJson(jsonLd)}</script>`,
        '</head>',
        '<body>',
        '<a class="skip" href="#main">Skip to content</a>',
        '<header class="masthead">',
        `<div class="slugline"><nav aria-label="Breadcrumb"><ol>${crumbs}</ol></nav><p>Every configured AI, asked at once</p></div>`,
        `<div class="flag"><a class="brand" href="${BASE_PATH}">aicommit2</a><nav class="sections" aria-label="Main">${nav}<a href="${REPO_URL}">GitHub</a></nav></div>`,
        '</header>',
        ...main,
        `<footer><p><a class="brand" href="${BASE_PATH}">aicommit2</a> writes commit messages with AI. MIT License. By <a href="${AUTHOR.url}" rel="author">${AUTHOR.name}</a>.</p><p>${edit}${edit ? ' · ' : ''}<a href="${BASE_PATH}llms.txt">llms.txt</a> · <a href="${REPO_URL}">GitHub</a></p></footer>`,
        COPY_SCRIPT,
        '</body>',
        '</html>',
        '',
    ].join('\n');
};

const SECTIONS = [
    {
        route: 'guide/',
        prefix: 'docs/guide/',
        title: 'aicommit2 guides',
        question: 'What can I do with aicommit2?',
        intro: 'Guides for each part of aicommit2, from installation to hooks and integrations.',
    },
    {
        route: 'providers/',
        prefix: 'docs/providers/',
        title: 'AI providers',
        question: 'Which AI providers does aicommit2 support?',
        intro: 'aicommit2 sends your staged diff to every provider you configure at the same time and lets you pick a message.',
    },
    {
        route: 'reference/cli/',
        prefix: 'docs/reference/cli/',
        title: 'CLI reference',
        question: 'Which commands does aicommit2 have?',
        intro: 'Every aicommit2 command with its flags, generated from the CLI help.',
    },
];

/** Index pages for the nav sections, listing the pages under each one */
const sectionIndexes = (pages: Page[]): Page[] =>
    SECTIONS.flatMap(section => {
        const items = pages.filter(page => page.source.startsWith(section.prefix));
        if (items.length === 0) {
            return [];
        }
        const list = items
            .map(item => `- [${docTitle(item.markdown, item.source)}](${BASE_PATH}${item.route}): ${docDescription(item.markdown)}`)
            .join('\n');
        return [
            {
                source: `(index) ${section.prefix}`,
                route: section.route,
                markdown: `# ${section.title}\n\n${section.intro}\n\n## ${section.question}\n\n${list}\n`,
            },
        ];
    });

/** The HTML body of one page, links rewritten */
export const renderPage = (page: Page, routes: Map<string, string>): string => {
    const md = createRenderer(page.source, routes);
    return md.render(page.markdown);
};

export const loadPages = async (root: string): Promise<Page[]> => {
    const sources = (await listFiles(root, 'docs')).filter(isPublished);
    const pages: Page[] = await Promise.all(
        sources.map(async source => ({ source, route: docRoute(source), markdown: await readFile(path.join(root, source), 'utf8') }))
    );
    return [...pages, ...sectionIndexes(pages)].sort((a, b) => a.route.localeCompare(b.route));
};

/** Each nav section with a generated index, listing its pages by title */
const deskLists = (pages: Page[]): Map<string, Desk> =>
    new Map(
        SECTIONS.map(section => {
            const label = NAV.find(item => item.route === section.route)?.label ?? section.title;
            const items = pages
                .filter(page => page.source.startsWith(section.prefix))
                .map(page => ({ route: page.route, title: docTitle(page.markdown, page.source) }))
                .sort((a, b) => a.title.localeCompare(b.title));
            return [section.route, { label, route: section.route, items }] as const;
        })
    );

const copyFonts = async (root: string, out: string): Promise<void> => {
    const from = path.join(root, 'scripts/docs/fonts');
    await cp(from, path.join(out, 'fonts'), { recursive: true });
};

export const buildSite = async (root: string): Promise<Page[]> => {
    const pages = await loadPages(root);
    const routes = new Map(pages.filter(page => page.source.endsWith('.md')).map(page => [page.source, page.route]));
    const routeSet = new Set(pages.map(page => page.route));
    const desks = deskLists(pages);
    const out = path.join(root, OUT_DIR);
    await rm(out, { recursive: true, force: true });

    await Promise.all(
        pages.map(async page => {
            const md = createRenderer(page.source, routes);
            const tokens = md.parse(page.markdown, {});
            const title = docTitle(page.markdown, 'aicommit2');
            const description = docDescription(page.markdown) || pkg.description;
            const jsonLd = structuredData(page, title, description, extractFaqs(tokens));
            const html = layout(page, title, description, md.renderer.render(tokens, md.options, {}), jsonLd, routeSet, desks);
            const file = path.join(out, page.route, 'index.html');
            await mkdir(path.dirname(file), { recursive: true });
            await writeFile(file, html);
        })
    );

    const sitemap = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...pages.map(page => `  <url><loc>${pageUrl(page.route)}</loc></url>`),
        '</urlset>',
        '',
    ].join('\n');
    await Promise.all([
        writeFile(path.join(out, 'sitemap.xml'), sitemap),
        writeFile(path.join(out, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY),
        writeFile(path.join(out, NAVER_VERIFICATION), `naver-site-verification: ${NAVER_VERIFICATION}`),
        writeFile(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${pageUrl('sitemap.xml')}\n`),
        writeFile(path.join(out, '.nojekyll'), ''),
        copyFile(path.join(root, 'llms.txt'), path.join(out, 'llms.txt')),
        copyFile(path.join(root, 'llms-full.txt'), path.join(out, 'llms-full.txt')),
        copyFile(path.join(root, 'scripts/docs/site.css'), path.join(out, 'site.css')),
        copyFonts(root, out),
        copyFile(path.join(root, 'scripts/docs/favicon.svg'), path.join(out, 'favicon.svg')),
    ]);
    return pages;
};
