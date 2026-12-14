import { describe, expect, it } from 'bun:test';
import Scanner from '../src/scanner.js';

describe('Scanner', () => {
    it('splits English text on commas and conjunctions and tracks mid-sentence periods', () => {
        const s = new Scanner('He went home. Then he ate, and slept.', false);
        const chunks = s.scanChunks();
        expect(chunks.length).toBeGreaterThanOrEqual(2);
        expect(s.firstMidPeriodChunk).toBe(0);
    });

    it('ignores ellipses and trailing period as mid-sentence period', () => {
        const s = new Scanner('Wait... I am ready.', false);
        s.scanChunks();
        expect(s.firstMidPeriodChunk).toBe(-1);
    });

    it('splits Arabic text on Arabic commas and conjunctions', () => {
        const s = new Scanner('ذهبت إلى المكتبة، وقرأت كتاباً جديداً.', true);
        const chunks = s.scanChunks();
        expect(chunks).toEqual(['ذهبت إلى المكتبة،', 'وقرأت كتاباً جديداً.']);
    });
});
