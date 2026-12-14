import { describe, expect, it } from 'bun:test';
import Tooltip from '../src/tooltip.js';

function createFakeDom(viewport = { width: 800, height: 600 }) {
    globalThis.window = { innerWidth: viewport.width, innerHeight: viewport.height };
    const bodyChildren = [];
    const doc = {
        body: { appendChild: (el) => bodyChildren.push(el) },
        createElement: (tag) => ({
            tagName: tag.toUpperCase(),
            id: '',
            innerHTML: '',
            style: {},
            getBoundingClientRect() {
                const left = parseFloat(this.style.left) || 0;
                const top = parseFloat(this.style.top) || 0;
                return { left, top, right: left + 220, bottom: top + 90, width: 220, height: 90 };
            },
        }),
    };
    return { doc, bodyChildren };
}

describe('Tooltip', () => {
    it('renders dictionary entries and escapes HTML', () => {
        const { doc } = createFakeDom();
        const tip = new Tooltip(doc);
        const html = tip.createTransPopupHTML([
            { word: 'كِتاب', def: 'book <script>', root: 'كتب' },
        ]);
        expect(html).toContain('كِتاب');
        expect(html).toContain('book &lt;script&gt;');
        expect(html).toContain('كتب');
    });

    it('clamps gracefully instead of throwing when all 4 corners are out of bounds', () => {
        const { doc } = createFakeDom({ width: 150, height: 60 });
        const tip = new Tooltip(doc);
        const tightRange = [{ left: 50, right: 100, top: 20, bottom: 40 }];
        expect(() => tip.displayTextTooltip(null, tightRange, 'Library')).not.toThrow();
        expect(tip.tooltip.style.visibility).toBe('visible');
    });
});
