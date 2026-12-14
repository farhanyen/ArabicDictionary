import { beforeAll, describe, expect, it } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import BuckDict from '../src/buckdict.js';

const ROOT = resolve(import.meta.dir, '..');
const nodeRead = (fp) => readFile(resolve(ROOT, fp), 'utf8');

describe('BuckDict (real dictionary tables)', () => {
    const dict = new BuckDict(nodeRead);

    beforeAll(async () => {
        await dict.init();
    });

    it('resolves simple and prefixed/suffixed Arabic words with roots and vowelling', () => {
        const book = dict.translateArabicWord('كتاب');
        expect(book.some((e) => e.def.toLowerCase().includes('book') && e.root === 'كتب')).toBe(true);

        const lib = dict.translateArabicWord('والمكتبة');
        expect(lib.some((e) => e.def.toLowerCase().includes('library'))).toBe(true);
    });

    it('filters conflicting harakat when vowelled input is given', () => {
        const vowelled = dict.translateArabicWord('كِتَاب');
        expect(vowelled.length).toBeGreaterThan(0);
        expect(vowelled.every((e) => e.word.includes('كِ'))).toBe(true);
    });

    it('normalizes Persian/Farsi Yeh (ی) and Kaf (ک) so words do not split', () => {
        expect(dict.isArabicChar('ی')).toBe(true);
        expect(dict.isArabicChar('ک')).toBe(true);
        const bookFarsiKaf = dict.translateArabicWord('کتاب');
        expect(bookFarsiKaf.some((e) => e.def.toLowerCase().includes('book'))).toBe(true);
        expect(() => dict.translateArabicWord('مافیا')).not.toThrow();
    });

    it('rejects non-Arabic words', () => {
        expect(() => dict.translateArabicWord('hello')).toThrow();
    });
});
