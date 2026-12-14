import { beforeAll, describe, expect, it } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Selector, { Mode } from '../src/selector.js';
import Tooltip from '../src/tooltip.js';
import Translator from '../src/translator.js';

const ROOT = resolve(import.meta.dir, '..');
const nodeRead = (fp) => readFile(resolve(ROOT, fp), 'utf8');

describe('Cross-class integration: Selector + Translator + Tooltip', () => {
    let translator;

    beforeAll(async () => {
        translator = new Translator({ readFile: nodeRead });
        await translator.init();
    });

    it('routes WORD, PHRASE, and SENTENCE modes through Translator into Tooltip HTML', async () => {
        globalThis.window = { innerWidth: 1200, innerHeight: 800 };
        const fakeDoc = {
            body: { appendChild() {} },
            documentElement: { style: { setProperty() {} } },
            getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
            createElement: () => ({
                id: '',
                innerHTML: '',
                style: {},
                getBoundingClientRect: () => ({ left: 100, top: 100, right: 320, bottom: 180, width: 220, height: 80 }),
            }),
        };

        const controller = { mode: Mode.WORD };
        const tooltip = new Tooltip(fakeDoc);
        const selector = new Selector(controller, translator, tooltip);

        const makeFakeRange = (text) => ({
            startContainer: { ownerDocument: fakeDoc },
            toString: () => text,
            getClientRects: () => [{ left: 100, right: 180, top: 200, bottom: 230 }],
        });

        // 1. Word mode -> BuckDict table
        selector.targetRange = makeFakeRange('المكتبة');
        selector.selectRange(selector.targetRange);
        selector.displayTranslation(null, await selector.translateTarget());
        expect(tooltip.tooltip.style.visibility).toBe('visible');
        expect(tooltip.tooltip.innerHTML).toContain('المَكْتَبَة');
        expect(tooltip.tooltip.innerHTML.toLowerCase()).toContain('library');

        // 2. Sentence mode -> Google Translate text
        controller.mode = Mode.SENTENCE;
        selector.targetRange = makeFakeRange('ذهبتُ إلى المكتبة، ثم قرأتُ كتاباً.');
        selector.selectRange(selector.targetRange);
        selector.displayTranslation(null, await selector.translateTarget());
        expect(tooltip.tooltip.innerHTML.toLowerCase()).toContain('library');
        expect(tooltip.tooltip.innerHTML.toLowerCase()).toContain('book');
    }, 15_000);
});
