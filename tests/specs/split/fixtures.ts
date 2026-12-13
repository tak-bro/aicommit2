/** n lines "<tag> line 1" … "<tag> line n", newline-terminated */
export const lines = (count: number, tag: string): string =>
    Array.from({ length: count }, (_, index) => `${tag} line ${index + 1}`).join('\n') + '\n';

/** Append tag to the lines at the given 0-based indexes */
export const edit = (text: string, at: number[], tag: string): string =>
    text
        .split('\n')
        .map((line, index) => (at.includes(index) ? `${line} ${tag}` : line))
        .join('\n');

/** Deterministic pseudo-random numbers in [0, 1), so a failing case can be replayed */
export const seeded = (seed: number): (() => number) => {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};
