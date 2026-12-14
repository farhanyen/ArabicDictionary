export const Mode = {
    WORD: 0,
    PHRASE: 1,
    SENTENCE: 2,
};

export const TransType = {
    TEXT: 0,
    TRANSLIST: 1,
};

const SENTENCE_END_PUNC = ['.', '!', '؟'];
const PHRASE_END_PUNC = ['.', '!', '؟', ':', '،', ',', '—', '؛'];

export class Selector {
    constructor(controller, translator, toolTip) {
        this.controller = controller;
        this.translator = translator;
        this.toolTip = toolTip;
        this.selectedRange = null;
        this.targetRange = null;
    }

    withinRect(x, y, rect) {
        return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    }

    selectRange(r) {
        const doc = r.startContainer.ownerDocument;
        const selection = doc.getSelection();
        selection.removeAllRanges();
        doc.documentElement.style.setProperty('--selection-bg-color', 'yellow', 'important');
        selection.addRange(r);
        this.selectedRange = r;
    }

    unSelectRange() {
        if (!this.selectedRange) return;
        const doc = this.selectedRange.startContainer.ownerDocument;
        const selection = doc.getSelection();
        if (selection) selection.removeAllRanges();
        doc.documentElement.style.setProperty('--selection-bg-color', '#ACCEF7');
        this.selectedRange = null;
    }

    unSelectTarget() {
        this.unSelectRange();
        this.toolTip.hideToolTip();
    }

    currentRange() {
        return this.selectedRange;
    }

    currentText() {
        return this.selectedRange ? this.selectedRange.toString() : '';
    }

    wordUnderPoint(el, x, y) {
        return this.getWordRangeUnderPoint(el, x, y)?.toString() ?? null;
    }

    sentenceUnderPoint(el, x, y) {
        return this.getSentenceRangeUnderPoint(el, x, y)?.toString() ?? null;
    }

    getTextNodeUnderPoint(n, x, y) {
        if (!n) return null;
        if (n.nodeType === Node.TEXT_NODE) return n;

        const r = n.ownerDocument.createRange();
        for (let i = 0; i < n.childNodes.length; i++) {
            const c = n.childNodes[i];
            r.selectNode(c);
            if (this.withinRect(x, y, r.getBoundingClientRect())) {
                return this.getTextNodeUnderPoint(c, x, y);
            }
        }
        return null;
    }

    getCharRangeUnderPoint(el, x, y) {
        const doc = el?.ownerDocument ?? document;
        let node = null;
        let offset = 0;

        if (typeof doc.caretRangeFromPoint === 'function') {
            const caret = doc.caretRangeFromPoint(x, y);
            if (caret) {
                node = caret.startContainer;
                offset = caret.startOffset;
            }
        } else if (typeof doc.caretPositionFromPoint === 'function') {
            const pos = doc.caretPositionFromPoint(x, y);
            if (pos) {
                node = pos.offsetNode;
                offset = pos.offset;
            }
        }

        if (!node || node.nodeType !== Node.TEXT_NODE) return null;
        const text = node.nodeValue ?? '';
        if (!text) return null;

        let idx = Math.min(offset, text.length - 1);
        if (idx < 0) return null;
        if (!this.translator.isArabicChar(text[idx]) && idx > 0 && this.translator.isArabicChar(text[idx - 1])) {
            idx--;
        }

        const r = doc.createRange();
        r.setStart(node, idx);
        r.setEnd(node, idx + 1);
        const rect = r.getBoundingClientRect();
        const pad = 4;
        if (
            rect.width === 0 ||
            rect.height === 0 ||
            x < rect.left - pad ||
            x > rect.right + pad ||
            y < rect.top - pad ||
            y > rect.bottom + pad
        ) {
            return null;
        }
        return r;
    }

    getWordRangeUnderPoint(el, x, y) {
        const r = this.getCharRangeUnderPoint(el, x, y);
        if (!r) return null;

        const s = r.startContainer.nodeValue;
        let i = r.startOffset;
        let j = r.endOffset;
        if (!this.translator.isArabicChar(s[i])) return null;

        while (i > 0 && this.translator.isArabicChar(s[i - 1])) i--;
        while (j < s.length && this.translator.isArabicChar(s[j])) j++;

        r.setStart(r.startContainer, i);
        r.setEnd(r.startContainer, j);
        return r;
    }

    getSentenceRangeUnderPoint(el, x, y) {
        const r = this.getCharRangeUnderPoint(el, x, y);
        if (!r) return null;

        const s = r.startContainer.nodeValue;
        let i = r.startOffset;
        let j = r.endOffset;
        while (i > 0 && !SENTENCE_END_PUNC.includes(s[i - 1])) i--;
        while (j < s.length - 1 && !SENTENCE_END_PUNC.includes(s[j])) j++;
        j = Math.min(s.length, j + 1);

        r.setStart(r.startContainer, i);
        r.setEnd(r.startContainer, j);
        return r;
    }

    getPhraseRangeUnderPoint(el, x, y) {
        const r = this.getCharRangeUnderPoint(el, x, y);
        if (!r) return null;

        const s = r.startContainer.nodeValue;
        let i = r.startOffset;
        let j = r.endOffset;
        while (i > 0 && !PHRASE_END_PUNC.includes(s[i - 1])) i--;
        while (j < s.length && !PHRASE_END_PUNC.includes(s[j])) j++;

        r.setStart(r.startContainer, i);
        r.setEnd(r.startContainer, j);
        return r;
    }

    getTargetRange(el, x, y) {
        switch (this.controller.mode) {
            case Mode.WORD:
                return this.getWordRangeUnderPoint(el, x, y);
            case Mode.PHRASE:
                return this.getPhraseRangeUnderPoint(el, x, y);
            case Mode.SENTENCE:
                return this.getSentenceRangeUnderPoint(el, x, y);
            default:
                return null;
        }
    }

    checkTargetLanguage() {
        const s = this.targetRange?.toString() ?? '';
        return [...s].some((c) => this.translator.isArabicChar(c));
    }

    async translateWord(s) {
        const transList = this.translator.translateArabicWord(s);
        if (transList.length > 0) {
            return { transType: TransType.TRANSLIST, transContent: transList };
        }
        const transWord = await this.translator.gTranslateWord(s);
        return { transType: TransType.TEXT, transContent: transWord };
    }

    async translateTarget() {
        const s = this.targetRange.toString();
        switch (this.controller.mode) {
            case Mode.WORD:
                return this.translateWord(s);
            case Mode.PHRASE:
                return { transType: TransType.TEXT, transContent: await this.translator.translateArabicPhrase(s) };
            case Mode.SENTENCE:
                return { transType: TransType.TEXT, transContent: await this.translator.translateArabicSentence(s) };
            default:
                return { transType: TransType.TEXT, transContent: '' };
        }
    }

    displayTranslation(el, { transType, transContent }) {
        if (!this.selectedRange) return;
        const rects = this.selectedRange.getClientRects();
        if (transType === TransType.TRANSLIST) {
            this.toolTip.displayTransListTooltip(el, rects, transContent);
        } else {
            this.toolTip.displayTextTooltip(el, rects, transContent);
        }
    }

    async selectTargetAndPopupTranslate(el, x, y) {
        this.targetRange = this.getTargetRange(el, x, y);
        if (!this.targetRange || !this.checkTargetLanguage()) return;

        this.selectRange(this.targetRange);
        const transData = await this.translateTarget();
        this.displayTranslation(el, transData);
    }
}

export default Selector;
