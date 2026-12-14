import BuckDict from './buckdict.js';
import Scanner from './scanner.js';

export const TransMode = {
    RAWGTRANSLATE: 0,
    GTRANSLATE: 1,
};

export class Translator {
    constructor({ readFile } = {}) {
        this.buckDict = new BuckDict(readFile);
        this.transMode = TransMode.GTRANSLATE;
        this.harakat = this.buckDict.harakat;
        this.transliterate = this.buckDict.transliterate.bind(this.buckDict);
        this.detransliterate = this.buckDict.detransliterate.bind(this.buckDict);
    }

    async init() {
        await this.buckDict.init();
    }

    isArabicChar(c) {
        return this.buckDict.isArabicChar(c);
    }

    translateArabicWord(uniWord) {
        return this.buckDict.translateArabicWord(uniWord);
    }

    async gTranslateText(s) {
        const params = new URLSearchParams({
            client: 'gtx',
            sl: 'ar',
            tl: 'en',
            dt: 't',
            dj: '1',
            tk: '435555.435555',
            q: s,
        });
        const url = `https://translate.googleapis.com/translate_a/single?${params}`;

        let body;
        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
            const res = await new Promise((resolve) => {
                chrome.runtime.sendMessage({ contentScriptQuery: 'gtranslate', url }, resolve);
            });
            if (!res?.ok) return null;
            body = res.body;
        } else {
            const response = await fetch(url, { method: 'GET' });
            if (!response.ok) return null;
            body = await response.json();
        }

        return (body.sentences ?? []).map((item) => item.trans);
    }

    async gTranslateRaw(s) {
        const cleaned = s.replace(/[\n\t]/g, '').replace(/ +/g, ' ').trim();
        const tList = await this.gTranslateText(cleaned);
        return tList ? tList.join('') : '';
    }

    async gTranslateWord(s) {
        const tList = await this.gTranslateText(s);
        return tList?.[0] ?? '';
    }

    async gTranslatePhrase(s) {
        const cleaned = s.replace(/\s+/g, ' ').replace(/[«»]/g, '').trim();
        const tList = await this.gTranslateText(cleaned);
        return tList ? tList.join('') : '';
    }

    concatGTransList(slist) {
        if (!slist || slist.length === 0) return '';
        const list = slist.map((s) => s.trim()).filter(Boolean);
        for (let i = 1; i < list.length; i++) {
            const isLower = list[i][0] === list[i][0].toLowerCase();
            list[i - 1] = list[i - 1].slice(0, -1) + (isLower ? ',' : '.');
        }
        return list.join(' ');
    }

    async gTranslateSentence(s) {
        const normalized = s
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/([،:])([^ ])/g, '$1 $2');

        const s1 = normalized.replace(/[«»]/g, '');
        const s2 = normalized;
        const [tList1, tList2] = await Promise.all([
            this.gTranslateText(s1),
            s1 === s2 ? Promise.resolve(null) : this.gTranslateText(s2),
        ]);

        const t1 = this.concatGTransList(tList1);
        const t2 = tList2 ? this.concatGTransList(tList2) : t1;

        const pt1 = new Scanner(t1, false);
        pt1.scanChunks();
        const pt2 = new Scanner(t2, false);
        pt2.scanChunks();

        if (pt1.firstMidPeriodChunk !== -1) {
            return this.spliceAtPeriodThenReTranslate(s1, pt1);
        }
        if (pt2.firstMidPeriodChunk !== -1) {
            return this.spliceAtPeriodThenReTranslate(s2, pt2);
        }

        let colonNum = 0;
        let breakColonFound = false;
        for (let i = 0; i < t1.length; i++) {
            if (t1[i] === ':') {
                colonNum++;
                if (i < t1.length - 2 && t1[i + 2] === t1[i + 2].toUpperCase() && t1[i + 2] !== t1[i + 2].toLowerCase()) {
                    breakColonFound = true;
                    break;
                }
            }
        }

        if (breakColonFound) {
            const breakColonIndex = normalized.split(':', colonNum).join(':').length;
            const modS = (normalized.slice(0, breakColonIndex + 1) + '\n' + normalized.slice(breakColonIndex + 1)).replace(/[«»]/g, '');
            return this.concatGTransList(await this.gTranslateText(modS));
        }

        return t1;
    }

    async spliceAtPeriodThenReTranslate(s, pt) {
        let breakChunk = pt.firstMidPeriodChunk;
        if (pt.chunks[breakChunk]?.endsWith('.') && breakChunk < pt.chunks.length - 1) {
            breakChunk++;
        }

        const pa = new Scanner(s, true);
        pa.scanChunks();

        const arClauses = [];
        let clauseChunks = [];
        let breakClause = -1;
        for (let i = 0; i < pa.chunks.length; i++) {
            clauseChunks.push(pa.chunks[i]);
            if (pa.chunks[i].endsWith('،') || i === pa.chunks.length - 1) {
                arClauses.push(clauseChunks.join(' '));
                clauseChunks = [];
                if (breakClause === -1 && i >= breakChunk) {
                    breakClause = arClauses.length - 1;
                }
            }
        }

        if (arClauses.length < 2) {
            return this.gTranslateRaw(s);
        }

        let lastLongClause = arClauses.length - 1;
        for (let i = arClauses.length - 1; i >= 0; i--) {
            if (arClauses[i].split(' ').length > 3) {
                lastLongClause = i;
                break;
            }
        }

        breakClause = Math.max(1, Math.min(breakClause === -1 ? 1 : breakClause, lastLongClause));

        const s1 = arClauses.slice(0, breakClause).join(' ').replace(/،$/, '') + '.';
        const s2 = arClauses.slice(breakClause).join(' ');
        const tList = await this.gTranslateText(`${s1}\n${s2}`);
        return this.concatGTransList(tList);
    }

    async translateArabicSentence(s) {
        if (this.transMode === TransMode.RAWGTRANSLATE) {
            return this.gTranslateRaw(s);
        }
        return this.gTranslateSentence(s);
    }

    async translateArabicPhrase(s) {
        return this.gTranslatePhrase(s);
    }
}

export default Translator;
