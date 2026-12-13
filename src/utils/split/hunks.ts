import { execa } from 'execa';

/**
 * One indivisible piece of a staged diff. A modified text file gives one unit per hunk; a new,
 * deleted, renamed, copied, mode-changed or binary file is a single unit.
 */
export interface SplitUnit {
    readonly id: string;
    readonly path: string;
    /** The file's header lines (diff --git … +++ b/…), shared by every unit of that file */
    readonly header: string;
    /** The hunk (or, for a whole-file unit, the rest of the file section) */
    readonly body: string;
    readonly whole: boolean;
    /** Position in the original diff, so a patch keeps hunks in order */
    readonly order: number;
}

const WHOLE_FILE_LINE = /^(new file mode|deleted file mode|rename from|copy from|old mode|Binary files|GIT binary patch)/;

// Fixed flags so user config (noprefix, color, external diff drivers, mnemonic prefixes, context) cannot change the text we parse
export const STAGED_DIFF_ARGS = [
    '-c',
    'core.quotePath=false',
    '-c',
    'diff.noprefix=false',
    '-c',
    'diff.mnemonicPrefix=false',
    'diff',
    '--cached',
    '--binary',
    '--no-color',
    '--no-ext-diff',
    // diff.context and diff.interHunkContext would change hunk shapes; zero-context hunks do not apply
    '--unified=3',
    '--inter-hunk-context=0',
    '--src-prefix=a/',
    '--dst-prefix=b/',
];

/**
 * Patch text is carried as latin1, one char per byte, so content that is not UTF-8 reaches
 * `git apply` byte for byte. Use displayText for anything a person or a model reads.
 */
export const displayText = (raw: string): string => Buffer.from(raw, 'latin1').toString('utf8');

export const readStagedPatch = async (cwd?: string): Promise<string> => {
    const { stdout } = await execa('git', STAGED_DIFF_ARGS, { cwd, encoding: 'buffer', stripFinalNewline: false });
    return Buffer.from(stdout).toString('latin1');
};

const C_ESCAPES: Record<string, string> = {
    a: String.fromCharCode(7),
    b: '\b',
    t: '\t',
    n: '\n',
    v: '\v',
    f: '\f',
    r: '\r',
    '"': '"',
    '\\': '\\',
};

/** Git quotes a name with a tab, quote, backslash or control byte in C style: "a\tb\303\274" */
const unquote = (quoted: string): string =>
    quoted
        .slice(1, -1)
        .replace(/\\([0-7]{3}|.)/g, (_, escape: string) =>
            escape.length === 3 ? String.fromCharCode(parseInt(escape, 8)) : (C_ESCAPES[escape] ?? escape)
        );

/** A path field from a ---, +++ or rename line, without git's trailing tab, quotes or a/ b/ prefix */
const pathField = (field: string, prefix: string): string => {
    const bare = field.endsWith('\t') ? field.slice(0, -1) : field;
    const name = bare.startsWith('"') ? unquote(bare) : bare;
    return name.startsWith(prefix) ? name.slice(prefix.length) : name;
};

const lineValue = (header: string, prefix: string): string | undefined =>
    header
        .split('\n')
        .find(line => line.startsWith(prefix))
        ?.slice(prefix.length);

/** The old path of a renamed file, from its header; undefined when the section is no rename */
export const renameSource = (header: string): string | undefined => {
    const from = lineValue(header, 'rename from ');
    return from === undefined ? undefined : displayText(pathField(from, ''));
};

const pathOf = (header: string): string => {
    const plus = lineValue(header, '+++ ');
    if (plus !== undefined && plus !== '/dev/null') {
        return displayText(pathField(plus, 'b/'));
    }
    const renamed = lineValue(header, 'rename to ') ?? lineValue(header, 'copy to ');
    if (renamed !== undefined) {
        return displayText(pathField(renamed, ''));
    }
    const minus = lineValue(header, '--- ');
    if (minus !== undefined && minus !== '/dev/null') {
        return displayText(pathField(minus, 'a/'));
    }
    // diff --git a/<p> b/<p> (mode-only or binary): take the b side
    const names = header.slice('diff --git '.length, header.indexOf('\n'));
    if (names.endsWith('"')) {
        return displayText(pathField(names.slice(names.lastIndexOf(' "b/') + 1), 'b/'));
    }
    return displayText(names.slice((names.length + 1) / 2 + 2));
};

interface Draft {
    path: string;
    header: string;
    body: string;
    whole: boolean;
}

const hasLine = (header: string, prefix: string): boolean => lineValue(header, prefix) !== undefined;

/**
 * Split a staged diff (from readStagedPatch) into units with ids U1, U2, … in diff order. Sections and
 * hunks start only after a newline: a lone carriage return inside a content line never splits one.
 */
export const parseStagedPatch = (patch: string): SplitUnit[] => {
    const sections = patch.split(/(?<=\n)(?=diff --git )/).filter(section => section.startsWith('diff --git '));
    const drafts: Draft[] = [];
    for (const section of sections) {
        const text = section.endsWith('\n') ? section : `${section}\n`;
        const hunkAt = text.indexOf('\n@@ ');
        const header = hunkAt < 0 ? text : text.slice(0, hunkAt + 1);
        const body = hunkAt < 0 ? '' : text.slice(hunkAt + 1);
        const path = pathOf(header);
        const previous = drafts.at(-1);
        // A type change (file to symlink or back) is a delete and a create of one path: they only apply together
        if (
            previous?.whole &&
            previous.path === path &&
            hasLine(previous.header, 'deleted file mode') &&
            hasLine(header, 'new file mode')
        ) {
            previous.body += text;
            continue;
        }
        if (hunkAt < 0 || header.split('\n').some(line => WHOLE_FILE_LINE.test(line))) {
            drafts.push({ path, header, body, whole: true });
            continue;
        }
        for (const hunk of body.split(/(?<=\n)(?=@@ )/)) {
            drafts.push({ path, header, body: hunk, whole: false });
        }
    }
    return drafts.map((draft, index) => ({ ...draft, id: `U${index + 1}`, order: index }));
};

/** A patch with exactly these units: one header per file, its hunks in diff order */
export const buildPatch = (units: readonly SplitUnit[]): string => {
    const byFile = new Map<string, SplitUnit[]>();
    for (const unit of [...units].sort((a, b) => a.order - b.order)) {
        byFile.set(unit.header, [...(byFile.get(unit.header) ?? []), unit]);
    }
    return [...byFile.entries()].map(([header, fileUnits]) => header + fileUnits.map(unit => unit.body).join('')).join('');
};

export const applyToIndex = async (patch: string, cwd?: string): Promise<void> => {
    if (!patch) {
        return;
    }
    await execa('git', ['apply', '--cached', '--binary', '--whitespace=nowarn', '-'], { cwd, input: Buffer.from(patch, 'latin1') });
};
