import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

import { BASE_PATH, OUT_DIR } from './build-site.js';
import { listFiles } from './generate.js';
import { SITE_URL, githubSlug } from './site-paths.js';

// pnpm docs:audit checks the built site; pnpm docs:audit --links checks relative links in README.md and docs/**/*.md
const root = process.cwd();
const out = path.join(root, OUT_DIR);

const exists = (file: string): Promise<boolean> =>
    stat(file).then(
        () => true,
        () => false
    );

const htmlFiles = async (dir: string): Promise<string[]> => {
    const entries = await readdir(dir, { withFileTypes: true });
    const nested = await Promise.all(
        entries.map(entry =>
            entry.isDirectory() ? htmlFiles(path.join(dir, entry.name)) : entry.name === 'index.html' ? [path.join(dir, entry.name)] : []
        )
    );
    return nested.flat().sort();
};

const attr = (html: string, pattern: RegExp): string | undefined => html.match(pattern)?.[1]?.trim();

const ids = (html: string): Set<string> => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]));

/** A site path (/aicommit2/x/#y) → the built file and anchor it points at */
const targetOf = (href: string): { file: string; anchor?: string } => {
    const [pathname, anchor] = href.slice(BASE_PATH.length).split('#');
    const file = !pathname || pathname.endsWith('/') ? path.join(out, pathname, 'index.html') : path.join(out, pathname);
    return { file, anchor };
};

const auditSite = async (): Promise<string[]> => {
    const problems: string[] = [];
    const pages = await htmlFiles(out);
    const html = new Map(await Promise.all(pages.map(async file => [file, await readFile(file, 'utf8')] as const)));
    const sitemap = await readFile(path.join(out, 'sitemap.xml'), 'utf8').catch(() => '');

    for (const name of ['robots.txt', 'llms.txt', 'llms-full.txt', 'sitemap.xml']) {
        if (!(await exists(path.join(out, name)))) {
            problems.push(`missing ${name}`);
        }
    }

    for (const [file, page] of html) {
        const route = path.relative(out, path.dirname(file)).split(path.sep).join('/');
        const url = new URL(route ? `${route}/` : '', SITE_URL).href;
        const where = route || '(home)';
        if (!attr(page, /<title>([^<]+)<\/title>/)) {
            problems.push(`${where}: no title`);
        }
        if (!attr(page, /<meta name="description" content="([^"]+)"/)) {
            problems.push(`${where}: no meta description`);
        }
        if (attr(page, /<link rel="canonical" href="([^"]+)"/) !== url) {
            problems.push(`${where}: canonical is not ${url}`);
        }
        if (!attr(page, /<meta property="og:image" content="([^"]+)"/)) {
            problems.push(`${where}: no og:image`);
        }
        const jsonLd = attr(page, /<script type="application\/ld\+json">([^<]+)<\/script>/);
        try {
            const data = JSON.parse(jsonLd ?? '');
            if (!JSON.stringify(data).includes('"SoftwareApplication"')) {
                problems.push(`${where}: JSON-LD has no SoftwareApplication`);
            }
        } catch {
            problems.push(`${where}: JSON-LD missing or not valid JSON`);
        }
        const questions = [...page.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].filter(match =>
            match[1]
                .replace(/<[^>]+>/g, '')
                .trim()
                .endsWith('?')
        );
        if (questions.length === 0) {
            problems.push(`${where}: no question-form H2`);
        }
        if (!sitemap.includes(`<loc>${url}</loc>`)) {
            problems.push(`${where}: not in sitemap.xml`);
        }
        for (const [, href] of page.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
            if (href.startsWith('#')) {
                if (!ids(page).has(href.slice(1))) {
                    problems.push(`${where}: dead anchor ${href}`);
                }
                continue;
            }
            if (/^(https?:|mailto:)/.test(href)) {
                continue;
            }
            if (!href.startsWith(BASE_PATH)) {
                problems.push(`${where}: relative link not rewritten ${href}`);
                continue;
            }
            const target = targetOf(href);
            const targetHtml = html.get(target.file);
            if (!targetHtml && !(await exists(target.file))) {
                problems.push(`${where}: dead link ${href}`);
            } else if (target.anchor && targetHtml && !ids(targetHtml).has(target.anchor)) {
                problems.push(`${where}: dead anchor ${href}`);
            }
        }
    }

    const llms = await readFile(path.join(out, 'llms.txt'), 'utf8').catch(() => '');
    for (const [, href] of llms.matchAll(/\]\((https:\/\/[^)]+)\)/g)) {
        if (href.startsWith(SITE_URL) && !(await exists(targetOf(new URL(href).pathname).file))) {
            problems.push(`llms.txt: ${href} has no built page`);
        }
    }
    if (problems.length === 0) {
        console.log(`audit ok: ${pages.length} pages`);
    }
    return problems;
};

const headingSlugs = (markdown: string): Set<string> => {
    const slugs = new Set<string>();
    const seen = new Map<string, number>();
    let fenced = false;
    for (const line of markdown.split('\n')) {
        if (/^\s*(```|~~~)/.test(line)) {
            fenced = !fenced;
        }
        const heading = !fenced && line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
        if (heading) {
            const base = githubSlug(heading[1]);
            const count = seen.get(base) ?? 0;
            seen.set(base, count + 1);
            slugs.add(count === 0 ? base : `${base}-${count}`);
        }
    }
    [...markdown.matchAll(/<a (?:name|id)="([^"]+)"/g)].forEach(match => slugs.add(match[1]));
    return slugs;
};

/** Relative markdown links that point at a missing file or heading */
const auditLinks = async (): Promise<string[]> => {
    const problems: string[] = [];
    const sources = ['README.md', ...(await listFiles(root, 'docs')).filter(rel => rel.endsWith('.md'))];
    const cache = new Map<string, string>();
    const read = async (rel: string): Promise<string | undefined> => {
        if (!cache.has(rel)) {
            const text = await readFile(path.join(root, rel), 'utf8').catch(() => undefined);
            if (text === undefined) {
                return undefined;
            }
            cache.set(rel, text);
        }
        return cache.get(rel);
    };
    let checked = 0;
    for (const source of sources) {
        const markdown = (await read(source)) ?? '';
        for (const [, href] of markdown.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
            if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(href)) {
                continue;
            }
            checked += 1;
            const [target, anchor] = href.split('#');
            const rel = target ? path.posix.normalize(path.posix.join(path.posix.dirname(source), target)) : source;
            const text = rel.endsWith('.md') ? await read(rel) : undefined;
            if (rel.endsWith('.md') ? text === undefined : !(await exists(path.join(root, rel)))) {
                problems.push(`${source}: ${href} → missing file`);
            } else if (anchor && text !== undefined && !headingSlugs(text).has(anchor)) {
                problems.push(`${source}: ${href} → missing heading`);
            }
        }
    }
    if (problems.length === 0) {
        console.log(`links ok: ${checked} links`);
    }
    return problems;
};

(process.argv.includes('--links') ? auditLinks() : auditSite())
    .then(problems => {
        if (problems.length > 0) {
            console.error(['docs audit failed:', ...problems].join('\n  '));
            process.exitCode = 1;
        }
    })
    .catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
