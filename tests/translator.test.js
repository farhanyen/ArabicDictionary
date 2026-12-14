import { beforeAll, describe, expect, it } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Translator from '../src/translator.js';

const ROOT = resolve(import.meta.dir, '..');
const nodeRead = (fp) => readFile(resolve(ROOT, fp), 'utf8');

describe('Translator (live Google Translate + BuckDict)', () => {
    const translator = new Translator({ readFile: nodeRead });

    beforeAll(async () => {
        await translator.init();
    });

    it('concatenates translated segments with punctuation matching case', () => {
        expect(translator.concatGTransList(['Hello.', 'world.'])).toBe('Hello, world.');
        expect(translator.concatGTransList(['Hello.', 'World.'])).toBe('Hello. World.');
    });

    it('translates Arabic word, phrase, and sentence via live Google Translate', async () => {
        const word = await translator.gTranslateWord('مكتبة');
        expect(word.toLowerCase()).toContain('library');

        const phrase = await translator.translateArabicPhrase('ذهبتُ إلى المكتبة');
        expect(phrase.toLowerCase()).toContain('library');

        const sentence = await translator.translateArabicSentence('ذهبتُ إلى المكتبة، ثم قرأتُ كتاباً جديداً.');
        expect(sentence.toLowerCase()).toContain('library');
        expect(sentence.toLowerCase()).toContain('book');
    }, 15_000);
});
