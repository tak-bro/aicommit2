import path from 'node:path';

// DOCS_SITE_URL is only for scripts/docs/lighthouse.sh, which serves the site locally: Lighthouse fails a canonical URL
// on another origin than the page
export const SITE_URL = process.env.DOCS_SITE_URL ?? 'https://tak-bro.github.io/aicommit2/';

// Only these pages are published and listed for answer engines; any other file under docs/ stays internal
const PUBLISHED = [/^docs\/index\.md$/, /^docs\/(guide|providers|reference)\/.+\.md$/, /^docs\/(settings|compare)\.md$/];

export const isPublished = (rel: string): boolean => PUBLISHED.some(pattern => pattern.test(rel));

/** docs/providers/openai.md → providers/openai/ · docs/index.md → '' (site root) */
export const docRoute = (rel: string): string => {
    const withoutDocs = rel.replace(/^docs\//, '').replace(/\.md$/, '');
    if (withoutDocs === 'index') {
        return '';
    }
    return `${withoutDocs.replace(/\/index$/, '')}/`;
};

export const routeUrl = (route: string): string => new URL(route, SITE_URL).href;

export const docUrl = (rel: string): string => routeUrl(docRoute(rel));

export const providerDocPath = (service: string): string =>
    path.posix.join('docs/providers', `${service.toLowerCase().replace(/_/g, '-')}.md`);

export const docTitle = (markdown: string, fallback: string): string => {
    const heading = markdown.split('\n').find(line => line.startsWith('# '));
    return heading ? stripInline(heading.slice(2)) : fallback;
};

export const stripInline = (text: string): string =>
    text
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[`*_]/g, '')
        .replace(/<[^>]+>/g, '')
        .trim();

/** The first prose paragraph: no heading, table, list, quote, fence, HTML comment or image-only line */
export const docDescription = (markdown: string, maxLength = 160): string => {
    const paragraphs = markdown.split(/\n\s*\n/).map(block => block.trim());
    const prose = paragraphs.find(block => block && !/^(#|\||-|\*|>|```|<|!\[|\d+\.)/.test(block));
    const text = prose ? stripInline(prose.replace(/\s+/g, ' ')) : '';
    if (text.length <= maxLength) {
        return text;
    }
    // Cut at a word boundary so a description never ends in half a word
    const cut = text.slice(0, maxLength - 1);
    const space = cut.lastIndexOf(' ');
    return `${(space > 0 ? cut.slice(0, space) : cut).replace(/[,;:]$/, '')}…`;
};

/** GitHub's heading anchor: lower case, punctuation and emoji dropped, each space becomes a hyphen */
export const githubSlug = (heading: string): string =>
    heading
        .replace(/<[^>]+>/g, '')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[`*]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .replace(/\s/g, '-');

/** GitHub-style unique heading ids for one document: a repeated heading gets -1, -2, … */
export const createSlugger = (): ((heading: string) => string) => {
    const seen = new Map<string, number>();
    return heading => {
        const base = githubSlug(heading);
        const count = seen.get(base) ?? 0;
        seen.set(base, count + 1);
        return count === 0 ? base : `${base}-${count}`;
    };
};
