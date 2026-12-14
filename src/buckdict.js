import defaultReadFile from './filereader.browser.js';

const BUCK_TO_UNI = {
    "'": '\u0621', '|': '\u0622', '>': '\u0623', '&': '\u0624', '<': '\u0625', '}': '\u0626',
    A: '\u0627', b: '\u0628', p: '\u0629', t: '\u062A', v: '\u062B', j: '\u062C',
    H: '\u062D', x: '\u062E', d: '\u062F', '*': '\u0630', r: '\u0631', z: '\u0632',
    s: '\u0633', $: '\u0634', S: '\u0635', D: '\u0636', T: '\u0637', Z: '\u0638',
    E: '\u0639', g: '\u063A', _: '\u0640', f: '\u0641', q: '\u0642', k: '\u0643',
    l: '\u0644', m: '\u0645', n: '\u0646', h: '\u0647', w: '\u0648', Y: '\u0649',
    y: '\u064A', F: '\u064B', N: '\u064C', K: '\u064D', a: '\u064E', u: '\u064F',
    i: '\u0650', '~': '\u0651', o: '\u0652', '`': '\u0670', '{': '\u0671', P: '\u067E',
    J: '\u0686', V: '\u06A4', G: '\u06AF',
};

const UNI_TO_BUCK = {
    ...Object.fromEntries(Object.entries(BUCK_TO_UNI).map(([k, v]) => [v, k])),
    '\u06CC': 'y', // Persian/Farsi Yeh (ی)
    '\u06A9': 'k', // Persian/Farsi Kaf (ک)
};
const HARAKAT = ['F', 'N', 'K', 'a', 'u', 'i', '~', 'o', '`'];
const HARAKAT_SET = new Set(HARAKAT);
const HARAKAT_RE = /[FNKaui~o`]/g;
const STRIP_MODS = { '|': 'A', '>': 'A', '<': 'A', '{': 'A', '&': 'w', Y: 'y', p: 'h' };

function parseMorphTable(text) {
    const map = new Map();
    for (const raw of text.split('\n')) {
        if (!raw || raw.startsWith(';')) continue;
        const [a, b] = raw.trim().split(/\s+/);
        if (!a || !b) continue;
        let set = map.get(a);
        if (!set) {
            set = new Set();
            map.set(a, set);
        }
        set.add(b);
    }
    return map;
}

function parseDictTable(text) {
    const map = new Map();
    let root = '';
    for (const raw of text.split('\n')) {
        const line = raw.replace(/\r$/, '');
        if (!line) continue;
        if (line.startsWith(';')) {
            if (line.startsWith(';--- ')) root = line.split(' ')[1] || '';
            continue;
        }
        const [key, harakat, morph, gloss] = line.split('\t');
        if (key === undefined || gloss === undefined) continue;
        const entry = { harakat, morph, def: gloss.split(/\[|</)[0].trim(), root };
        let list = map.get(key);
        if (!list) {
            list = [];
            map.set(key, list);
        }
        list.push(entry);
    }
    return map;
}

export class BuckDict {
    constructor(readFile = defaultReadFile) {
        this.readFile = readFile;
        this.harakat = HARAKAT;
        this.tableAB = new Map();
        this.tableAC = new Map();
        this.tableBC = new Map();
        this.dictPref = new Map();
        this.dictStem = new Map();
        this.dictSuff = new Map();
    }

    async init() {
        const [ab, ac, bc, pref, stem, suff] = await Promise.all([
            this.readFile('src/data/tableab'),
            this.readFile('src/data/tableac'),
            this.readFile('src/data/tablebc'),
            this.readFile('src/data/dictprefixes'),
            this.readFile('src/data/dictstems'),
            this.readFile('src/data/dictsuffixes'),
        ]);
        this.tableAB = parseMorphTable(ab);
        this.tableAC = parseMorphTable(ac);
        this.tableBC = parseMorphTable(bc);
        this.dictPref = parseDictTable(pref);
        this.dictStem = parseDictTable(stem);
        this.dictSuff = parseDictTable(suff);
    }

    isArabicChar(c) {
        return c in UNI_TO_BUCK;
    }

    transliterate(uniWord) {
        let out = '';
        for (const c of uniWord) out += UNI_TO_BUCK[c] ?? c;
        return out;
    }

    detransliterate(buckWord) {
        let out = '';
        for (const c of buckWord) out += BUCK_TO_UNI[c] ?? c;
        return out;
    }

    removeHarakat(buckWord) {
        return buckWord.replace(HARAKAT_RE, '');
    }

    removeLetterMods(buckWord) {
        return buckWord.replace(/[|><{&Yp]/g, (m) => STRIP_MODS[m]);
    }

    translateArabicWord(uniWord) {
        const cleaned = uniWord.replace(/ /g, '');
        if (!cleaned || ![...cleaned].every((c) => c in UNI_TO_BUCK)) {
            throw new Error('Attempt translate non-arabic word');
        }
        const buckWord = this.transliterate(cleaned);
        let candidates = this._segment(this.removeHarakat(buckWord));
        candidates = this._filterHarakatConflicts(candidates, buckWord);
        candidates = this._mergeDuplicates(candidates);

        return candidates.map((t) => ({
            word: this.detransliterate(t.word),
            root: this.detransliterate(t.root),
            def:
                (t.prefList.length > 0 ? `[${t.prefList.join('/')}] ` : '') +
                t.stemList.join(';') +
                (t.suffList.length > 0 ? ` [${t.suffList.join('/')}]` : ''),
        }));
    }

    _checkMorph(a, b, c) {
        return Boolean(
            this.tableAB.get(a)?.has(b) &&
            this.tableBC.get(b)?.has(c) &&
            this.tableAC.get(a)?.has(c)
        );
    }

    _segment(bareBuck) {
        const results = [];
        for (let i = 0; i <= bareBuck.length; i++) {
            const prefs = this.dictPref.get(bareBuck.slice(0, i));
            if (!prefs) continue;
            for (let j = i; j <= bareBuck.length; j++) {
                const stems = this.dictStem.get(bareBuck.slice(i, j));
                if (!stems) continue;
                const suffs = this.dictSuff.get(bareBuck.slice(j));
                if (!suffs) continue;

                for (const p of prefs) {
                    for (const st of stems) {
                        for (const sf of suffs) {
                            if (!this._checkMorph(p.morph, st.morph, sf.morph)) continue;
                            results.push({
                                word: p.harakat + st.harakat + sf.harakat,
                                root: st.root,
                                prefList: p.def ? p.def.split('/') : [],
                                stemList: st.def ? st.def.split(';') : [],
                                suffList: sf.def ? sf.def.split('/') : [],
                            });
                        }
                    }
                }
            }
        }
        return results;
    }

    _getLetters(w) {
        const letters = [];
        let i = 0;
        while (i < w.length) {
            const start = i++;
            while (i < w.length && HARAKAT_SET.has(w[i])) i++;
            letters.push(w.slice(start, i));
        }
        return letters;
    }

    _matchWord(w1, w2) {
        const ls1 = this._getLetters(this.removeLetterMods(w1));
        const ls2 = this._getLetters(this.removeLetterMods(w2));
        if (ls1.length !== ls2.length) return false;

        for (let i = 0; i < ls1.length - 1; i++) {
            const sub1 = [...ls1[i]].every((c) => ls2[i].includes(c));
            const sub2 = [...ls2[i]].every((c) => ls1[i].includes(c));
            if (!sub1 && !sub2) return false;
        }
        for (let i = 0; i < ls1.length; i++) {
            if (ls1[i].includes('~') !== ls2[i].includes('~')) {
                if (i >= 2 && ls1[i - 2][0] === 'A' && ls1[i - 1][0] === 'l') continue;
                return false;
            }
        }
        return true;
    }

    _filterHarakatConflicts(transList, buckWord) {
        const matched = transList.filter((t) => this._matchWord(t.word, buckWord));
        return matched.length > 0 ? matched : transList;
    }

    _mergeDuplicates(transList) {
        const map = new Map();
        for (const item of transList) {
            const key = `${item.word}|${item.root}|${[...item.stemList].sort().join(',')}`;
            const existing = map.get(key);
            if (!existing) {
                map.set(key, {
                    ...item,
                    prefList: [...item.prefList],
                    stemList: [...item.stemList],
                    suffList: [...item.suffList],
                });
            } else {
                existing.prefList = [...new Set([...existing.prefList, ...item.prefList])];
                existing.suffList = [...new Set([...existing.suffList, ...item.suffList])];
            }
        }
        return [...map.values()];
    }
}

export default BuckDict;
