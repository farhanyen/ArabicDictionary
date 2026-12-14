(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  function __accessProp(key) {
    return this[key];
  }
  var __toCommonJS = (from) => {
    var entry = (__moduleCache ??= new WeakMap).get(from), desc;
    if (entry)
      return entry;
    entry = __defProp({}, "__esModule", { value: true });
    if (from && typeof from === "object" || typeof from === "function") {
      for (var key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(entry, key))
          __defProp(entry, key, {
            get: __accessProp.bind(from, key),
            enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
          });
    }
    __moduleCache.set(from, entry);
    return entry;
  };
  var __moduleCache;
  var __returnValue = (v) => v;
  function __exportSetter(name, newValue) {
    this[name] = __returnValue.bind(null, newValue);
  }
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, {
        get: all[name],
        enumerable: true,
        configurable: true,
        set: __exportSetter.bind(all, name)
      });
  };

  // src/content.js
  var exports_content = {};
  __export(exports_content, {
    InputManager: () => InputManager
  });

  // src/anki.js
  class Anki {
    constructor(translator) {
      this.translator = translator;
    }
    async invoke(action, version, params = {}) {
      const response = await fetch("http://127.0.0.1:8765", {
        method: "POST",
        body: JSON.stringify({ action, version, params })
      });
      if (!response.ok)
        return null;
      return response.json();
    }
    async addNote(word, sentence, imgURL = null) {
      const sentenceTrans = await this.translator.gTranslateSentence(sentence);
      const transList = this.translator.translateArabicWord(word);
      const wordTrans = transList[0]?.def ?? await this.translator.gTranslateWord(word);
      const makeTtsUrl = (q) => `https://translate.google.com/translate_tts?${new URLSearchParams({
        client: "tw-ob",
        ie: "UTF-8",
        tl: "ar",
        q
      })}`;
      const noteParams = {
        note: {
          deckName: "ArabicDict",
          modelName: imgURL ? "TextVocabCardsImg" : "TextVocabCards",
          fields: {
            Word: word,
            Sentence: sentence,
            WordTrans: wordTrans,
            SentenceTrans: sentenceTrans
          },
          options: {
            allowDuplicate: false,
            duplicateScope: "deck",
            duplicateScopeOptions: {
              deckName: "Default",
              checkChildren: false,
              checkAllModels: false
            }
          },
          tags: ["ArabicDict"],
          audio: [
            { url: makeTtsUrl(sentence), filename: `${sentence}.mp3`, fields: ["SentenceAudio"] },
            { url: makeTtsUrl(word), filename: `${word}.mp3`, fields: ["WordAudio"] }
          ],
          ...imgURL ? { picture: [{ data: imgURL, filename: `${sentence}.png`, fields: ["Image"] }] } : {}
        }
      };
      return this.invoke("addNote", 6, noteParams);
    }
  }
  var anki_default = Anki;

  // src/selector.js
  var Mode = {
    WORD: 0,
    PHRASE: 1,
    SENTENCE: 2
  };
  var TransType = {
    TEXT: 0,
    TRANSLIST: 1
  };
  var SENTENCE_END_PUNC = [".", "!", "؟"];
  var PHRASE_END_PUNC = [".", "!", "؟", ":", "،", ",", "—", "؛"];

  class Selector {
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
      doc.documentElement.style.setProperty("--selection-bg-color", "yellow", "important");
      selection.addRange(r);
      this.selectedRange = r;
    }
    unSelectRange() {
      if (!this.selectedRange)
        return;
      const doc = this.selectedRange.startContainer.ownerDocument;
      const selection = doc.getSelection();
      if (selection)
        selection.removeAllRanges();
      doc.documentElement.style.setProperty("--selection-bg-color", "#ACCEF7");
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
      return this.selectedRange ? this.selectedRange.toString() : "";
    }
    wordUnderPoint(el, x, y) {
      return this.getWordRangeUnderPoint(el, x, y)?.toString() ?? null;
    }
    sentenceUnderPoint(el, x, y) {
      return this.getSentenceRangeUnderPoint(el, x, y)?.toString() ?? null;
    }
    getTextNodeUnderPoint(n, x, y) {
      if (!n)
        return null;
      if (n.nodeType === Node.TEXT_NODE)
        return n;
      const r = n.ownerDocument.createRange();
      for (let i = 0;i < n.childNodes.length; i++) {
        const c = n.childNodes[i];
        r.selectNode(c);
        if (this.withinRect(x, y, r.getBoundingClientRect())) {
          return this.getTextNodeUnderPoint(c, x, y);
        }
      }
      return null;
    }
    getCharRangeUnderPoint(el, x, y) {
      const t = this.getTextNodeUnderPoint(el, x, y);
      if (!t)
        return null;
      const r = t.ownerDocument.createRange();
      r.selectNodeContents(t);
      const n = r.endOffset;
      for (let i = 0;i < n; i++) {
        r.setStart(t, i);
        r.setEnd(t, i + 1);
        if (this.withinRect(x, y, r.getBoundingClientRect())) {
          return r;
        }
      }
      return null;
    }
    getWordRangeUnderPoint(el, x, y) {
      const r = this.getCharRangeUnderPoint(el, x, y);
      if (!r)
        return null;
      const s = r.startContainer.nodeValue;
      let i = r.startOffset;
      let j = r.endOffset;
      if (!this.translator.isArabicChar(s[i]))
        return null;
      while (i > 0 && this.translator.isArabicChar(s[i - 1]))
        i--;
      while (j < s.length && this.translator.isArabicChar(s[j]))
        j++;
      r.setStart(r.startContainer, i);
      r.setEnd(r.startContainer, j);
      return r;
    }
    getSentenceRangeUnderPoint(el, x, y) {
      const r = this.getCharRangeUnderPoint(el, x, y);
      if (!r)
        return null;
      const s = r.startContainer.nodeValue;
      let i = r.startOffset;
      let j = r.endOffset;
      while (i > 0 && !SENTENCE_END_PUNC.includes(s[i - 1]))
        i--;
      while (j < s.length - 1 && !SENTENCE_END_PUNC.includes(s[j]))
        j++;
      j = Math.min(s.length, j + 1);
      r.setStart(r.startContainer, i);
      r.setEnd(r.startContainer, j);
      return r;
    }
    getPhraseRangeUnderPoint(el, x, y) {
      const r = this.getCharRangeUnderPoint(el, x, y);
      if (!r)
        return null;
      const s = r.startContainer.nodeValue;
      let i = r.startOffset;
      let j = r.endOffset;
      while (i > 0 && !PHRASE_END_PUNC.includes(s[i - 1]))
        i--;
      while (j < s.length && !PHRASE_END_PUNC.includes(s[j]))
        j++;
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
      const s = this.targetRange?.toString() ?? "";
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
          return { transType: TransType.TEXT, transContent: "" };
      }
    }
    displayTranslation(el, { transType, transContent }) {
      if (!this.selectedRange)
        return;
      const rects = this.selectedRange.getClientRects();
      if (transType === TransType.TRANSLIST) {
        this.toolTip.displayTransListTooltip(el, rects, transContent);
      } else {
        this.toolTip.displayTextTooltip(el, rects, transContent);
      }
    }
    async selectTargetAndPopupTranslate(el, x, y) {
      this.targetRange = this.getTargetRange(el, x, y);
      if (!this.targetRange || !this.checkTargetLanguage())
        return;
      this.selectRange(this.targetRange);
      const transData = await this.translateTarget();
      this.displayTranslation(el, transData);
    }
  }
  var selector_default = Selector;

  // src/filereader.browser.js
  async function readExtensionFile(fp) {
    const url = chrome.runtime.getURL(fp);
    const response = await fetch(url);
    const text = await response.text();
    return text;
  }
  var filereader_browser_default = readExtensionFile;

  // src/subtitle/subtitle.js
  class VideoSubtitle {
    constructor(yturl, readFile = filereader_browser_default) {
      this.yturl = yturl;
      this.readFile = readFile;
      this.updateID = -1;
      this.timestamps = [];
      this.subDiv = null;
    }
    getVidTime() {
      return document.querySelector("video")?.currentTime ?? 0;
    }
    setVidTime(t) {
      const videoElem = document.querySelector("video");
      if (videoElem)
        videoElem.currentTime = t;
    }
    update() {
      if (!this.subDiv)
        return;
      const vidTime = this.getVidTime();
      for (const curStamp of this.timestamps) {
        if (vidTime < curStamp.end && vidTime >= curStamp.start) {
          this.subDiv.textContent = curStamp.subtext;
          this.subDiv.style.visibility = "visible";
          return;
        }
      }
      this.subDiv.style.visibility = "hidden";
    }
    getTimeStampMatchingText(text) {
      return this.timestamps.find((stamp) => stamp.subtext === text) ?? null;
    }
    parseTime(t) {
      const [hr, min, sec, milli] = t.trim().split(/[:,]/).map((x) => parseInt(x, 10));
      return hr * 3600 + min * 60 + sec + milli / 1000;
    }
    secondsToTimeStamp(s) {
      const hrs = Math.floor(s / 3600);
      const mins = Math.floor(s % 3600 / 60);
      const secs = String(Math.floor(s % 60)).padStart(2, "0");
      if (hrs === 0)
        return `${mins}:${secs}`;
      return `${hrs}:${String(mins).padStart(2, "0")}:${secs}`;
    }
    addTimestamp(subDuration, subText) {
      const [startRaw, endRaw] = subDuration.split(" --> ");
      if (!startRaw || !endRaw)
        return;
      this.timestamps.push({
        id: this.timestamps.length,
        start: this.parseTime(startRaw),
        end: this.parseTime(endRaw),
        subtext: subText
      });
    }
    async initTimestamps() {
      this.timestamps = [];
      const text = await this.readFile("./src/subtitle/ds_arabic.srt");
      const lines = text.replace(/\r\n/g, `
`).split(`
`);
      for (let i = 0;i + 2 < lines.length; i += 4) {
        const subDuration = lines[i + 1];
        const subText = lines[i + 2];
        if (subDuration && subText)
          this.addTimestamp(subDuration, subText);
      }
    }
    appendDiv() {
      const moviePlayer = document.querySelector("#movie_player");
      if (moviePlayer) {
        moviePlayer.appendChild(this.subDiv);
      } else {
        setTimeout(() => this.appendDiv(), 1000);
      }
    }
    initDiv() {
      this.subDiv = document.createElement("div");
      this.subDiv.classList.add("vidSub");
      this.subDiv.textContent = "Loading...";
      this.subDiv.addEventListener("click", () => {
        const curStamp = this.getTimeStampMatchingText(this.subDiv.textContent);
        if (curStamp)
          this.setVidTime(curStamp.start);
      });
      this.appendDiv();
    }
    async onNavigate() {
      this.yturl = location.href;
      clearInterval(this.updateID);
      if (this.subDiv)
        this.subDiv.textContent = "Loading...";
      await this.initTimestamps();
      this.updateID = setInterval(() => this.update(), 500);
    }
    initTranscriptSidebar() {
      const sidebarParent = document.querySelector("#secondary");
      if (!sidebarParent)
        return;
      const sidebar = document.createElement("div");
      sidebar.id = "transcriptBar";
      for (const sub of this.timestamps) {
        const timestampDiv = document.createElement("div");
        timestampDiv.classList.add("timestamp");
        timestampDiv.textContent = `${this.secondsToTimeStamp(sub.start)} - ${sub.subtext}`;
        timestampDiv.onclick = () => this.setVidTime(sub.start);
        sidebar.appendChild(timestampDiv);
      }
      sidebarParent.insertBefore(sidebar, sidebarParent.firstChild);
    }
    async init() {
      this.initDiv();
      await this.initTimestamps();
      this.initTranscriptSidebar();
      this.updateID = setInterval(() => this.update(), 500);
      document.addEventListener("yt-navigate-start", () => void this.onNavigate());
    }
  }
  var subtitle_default = VideoSubtitle;

  // src/tooltip.js
  class Tooltip {
    constructor(doc = document) {
      this.doc = doc;
      this.tooltip = this.doc.createElement("span");
      this.tooltip.id = "transToolTip";
      this.tooltip.style.cssText = "visibility: hidden; position: fixed; z-index: 2147483647;";
      this.doc.body.appendChild(this.tooltip);
    }
    displayTransListTooltip(el, selectRangeList, transList) {
      this.tooltip.innerHTML = this.createTransPopupHTML(transList);
      this.positionTooltip(el, selectRangeList);
      this.tooltip.style.visibility = "visible";
    }
    displayTextTooltip(el, selectRangeList, text) {
      this.tooltip.innerHTML = this.createTextPopupHTML(text);
      this.positionTooltip(el, selectRangeList);
      this.tooltip.style.visibility = "visible";
    }
    createTransPopupHTML(transList) {
      if (!transList || transList.length === 0) {
        return "<table class='tooltip-table'><tr><td>No definition found</td></tr></table>";
      }
      const rows = transList.map((t) => `<tr><td class='arabic-text'>${escapeHtml(t.word)}</td><td>${escapeHtml(t.def)}</td><td class='arabic-text'>${escapeHtml(t.root)}</td></tr>`).join("");
      return `<table class='tooltip-table'><tr><th>Word</th><th>Definition</th><th>Root</th></tr>${rows}</table>`;
    }
    createTextPopupHTML(text) {
      return `<table class='tooltip-table'><tr><td>${escapeHtml(text)}</td></tr></table>`;
    }
    appendHTML(html) {
      this.tooltip.innerHTML += html;
    }
    isOutOfBounds(r) {
      return r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth;
    }
    positionTooltip(el, rangeList) {
      if (!rangeList || rangeList.length === 0)
        return;
      const rT = rangeList[0];
      const rB = rangeList[rangeList.length - 1];
      const corners = {
        tr: { x: rT.right, y: rT.top },
        tl: { x: rT.left, y: rT.top },
        br: { x: rB.right, y: rB.bottom },
        bl: { x: rB.left, y: rB.bottom }
      };
      const ancestorIFrame = el?.ownerDocument?.defaultView?.frameElement;
      if (ancestorIFrame) {
        const ar = ancestorIFrame.getBoundingClientRect();
        Object.values(corners).forEach((c) => {
          c.x += ar.x;
          c.y += ar.y;
        });
      }
      const placements = [
        () => this._place({ bottom: window.innerHeight - corners.tr.y, left: corners.tr.x }),
        () => this._place({ top: corners.br.y, left: corners.br.x }),
        () => this._place({ top: corners.bl.y, right: window.innerWidth - corners.bl.x }),
        () => this._place({ bottom: window.innerHeight - corners.tl.y, right: window.innerWidth - corners.tl.x })
      ];
      for (const apply of placements) {
        apply();
        if (!this.isOutOfBounds(this.tooltip.getBoundingClientRect()))
          return;
      }
      const rect = this.tooltip.getBoundingClientRect();
      const clampedLeft = Math.max(4, Math.min(corners.br.x, window.innerWidth - rect.width - 4));
      const clampedTop = Math.max(4, Math.min(corners.br.y, window.innerHeight - rect.height - 4));
      this._place({ top: clampedTop, left: clampedLeft });
    }
    _place({ top = null, right = null, bottom = null, left = null }) {
      this.tooltip.style.top = top === null ? "auto" : `${top}px`;
      this.tooltip.style.right = right === null ? "auto" : `${right}px`;
      this.tooltip.style.bottom = bottom === null ? "auto" : `${bottom}px`;
      this.tooltip.style.left = left === null ? "auto" : `${left}px`;
    }
    hideToolTip() {
      this.tooltip.style.visibility = "hidden";
    }
  }
  function escapeHtml(str) {
    return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  var tooltip_default = Tooltip;

  // src/buckdict.js
  var BUCK_TO_UNI = {
    "'": "ء",
    "|": "آ",
    ">": "أ",
    "&": "ؤ",
    "<": "إ",
    "}": "ئ",
    A: "ا",
    b: "ب",
    p: "ة",
    t: "ت",
    v: "ث",
    j: "ج",
    H: "ح",
    x: "خ",
    d: "د",
    "*": "ذ",
    r: "ر",
    z: "ز",
    s: "س",
    $: "ش",
    S: "ص",
    D: "ض",
    T: "ط",
    Z: "ظ",
    E: "ع",
    g: "غ",
    _: "ـ",
    f: "ف",
    q: "ق",
    k: "ك",
    l: "ل",
    m: "م",
    n: "ن",
    h: "ه",
    w: "و",
    Y: "ى",
    y: "ي",
    F: "ً",
    N: "ٌ",
    K: "ٍ",
    a: "َ",
    u: "ُ",
    i: "ِ",
    "~": "ّ",
    o: "ْ",
    "`": "ٰ",
    "{": "ٱ",
    P: "پ",
    J: "چ",
    V: "ڤ",
    G: "گ"
  };
  var UNI_TO_BUCK = Object.fromEntries(Object.entries(BUCK_TO_UNI).map(([k, v]) => [v, k]));
  var HARAKAT = ["F", "N", "K", "a", "u", "i", "~", "o", "`"];
  var HARAKAT_SET = new Set(HARAKAT);
  var HARAKAT_RE = /[FNKaui~o`]/g;
  var STRIP_MODS = { "|": "A", ">": "A", "<": "A", "{": "A", "&": "w", Y: "y", p: "h" };
  function parseMorphTable(text) {
    const map = new Map;
    for (const raw of text.split(`
`)) {
      if (!raw || raw.startsWith(";"))
        continue;
      const [a, b] = raw.trim().split(/\s+/);
      if (!a || !b)
        continue;
      let set = map.get(a);
      if (!set) {
        set = new Set;
        map.set(a, set);
      }
      set.add(b);
    }
    return map;
  }
  function parseDictTable(text) {
    const map = new Map;
    let root = "";
    for (const raw of text.split(`
`)) {
      const line = raw.replace(/\r$/, "");
      if (!line)
        continue;
      if (line.startsWith(";")) {
        if (line.startsWith(";--- "))
          root = line.split(" ")[1] || "";
        continue;
      }
      const [key, harakat, morph, gloss] = line.split("\t");
      if (key === undefined || gloss === undefined)
        continue;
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

  class BuckDict {
    constructor(readFile = filereader_browser_default) {
      this.readFile = readFile;
      this.harakat = HARAKAT;
      this.tableAB = new Map;
      this.tableAC = new Map;
      this.tableBC = new Map;
      this.dictPref = new Map;
      this.dictStem = new Map;
      this.dictSuff = new Map;
    }
    async init() {
      const [ab, ac, bc, pref, stem, suff] = await Promise.all([
        this.readFile("src/data/tableab"),
        this.readFile("src/data/tableac"),
        this.readFile("src/data/tablebc"),
        this.readFile("src/data/dictprefixes"),
        this.readFile("src/data/dictstems"),
        this.readFile("src/data/dictsuffixes")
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
      let out = "";
      for (const c of uniWord)
        out += UNI_TO_BUCK[c] ?? c;
      return out;
    }
    detransliterate(buckWord) {
      let out = "";
      for (const c of buckWord)
        out += BUCK_TO_UNI[c] ?? c;
      return out;
    }
    removeHarakat(buckWord) {
      return buckWord.replace(HARAKAT_RE, "");
    }
    removeLetterMods(buckWord) {
      return buckWord.replace(/[|><{&Yp]/g, (m) => STRIP_MODS[m]);
    }
    translateArabicWord(uniWord) {
      const cleaned = uniWord.replace(/ /g, "");
      if (!cleaned || ![...cleaned].every((c) => (c in UNI_TO_BUCK))) {
        throw new Error("Attempt translate non-arabic word");
      }
      const buckWord = this.transliterate(cleaned);
      let candidates = this._segment(this.removeHarakat(buckWord));
      candidates = this._filterHarakatConflicts(candidates, buckWord);
      candidates = this._mergeDuplicates(candidates);
      return candidates.map((t) => ({
        word: this.detransliterate(t.word),
        root: this.detransliterate(t.root),
        def: (t.prefList.length > 0 ? `[${t.prefList.join("/")}] ` : "") + t.stemList.join(";") + (t.suffList.length > 0 ? ` [${t.suffList.join("/")}]` : "")
      }));
    }
    _checkMorph(a, b, c) {
      return Boolean(this.tableAB.get(a)?.has(b) && this.tableBC.get(b)?.has(c) && this.tableAC.get(a)?.has(c));
    }
    _segment(bareBuck) {
      const results = [];
      for (let i = 0;i <= bareBuck.length; i++) {
        const prefs = this.dictPref.get(bareBuck.slice(0, i));
        if (!prefs)
          continue;
        for (let j = i;j <= bareBuck.length; j++) {
          const stems = this.dictStem.get(bareBuck.slice(i, j));
          if (!stems)
            continue;
          const suffs = this.dictSuff.get(bareBuck.slice(j));
          if (!suffs)
            continue;
          for (const p of prefs) {
            for (const st of stems) {
              for (const sf of suffs) {
                if (!this._checkMorph(p.morph, st.morph, sf.morph))
                  continue;
                results.push({
                  word: p.harakat + st.harakat + sf.harakat,
                  root: st.root,
                  prefList: p.def ? p.def.split("/") : [],
                  stemList: st.def ? st.def.split(";") : [],
                  suffList: sf.def ? sf.def.split("/") : []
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
        while (i < w.length && HARAKAT_SET.has(w[i]))
          i++;
        letters.push(w.slice(start, i));
      }
      return letters;
    }
    _matchWord(w1, w2) {
      const ls1 = this._getLetters(this.removeLetterMods(w1));
      const ls2 = this._getLetters(this.removeLetterMods(w2));
      if (ls1.length !== ls2.length)
        return false;
      for (let i = 0;i < ls1.length - 1; i++) {
        const sub1 = [...ls1[i]].every((c) => ls2[i].includes(c));
        const sub2 = [...ls2[i]].every((c) => ls1[i].includes(c));
        if (!sub1 && !sub2)
          return false;
      }
      for (let i = 0;i < ls1.length; i++) {
        if (ls1[i].includes("~") !== ls2[i].includes("~")) {
          if (i >= 2 && ls1[i - 2][0] === "A" && ls1[i - 1][0] === "l")
            continue;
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
      const map = new Map;
      for (const item of transList) {
        const key = `${item.word}|${item.root}|${[...item.stemList].sort().join(",")}`;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            ...item,
            prefList: [...item.prefList],
            stemList: [...item.stemList],
            suffList: [...item.suffList]
          });
        } else {
          existing.prefList = [...new Set([...existing.prefList, ...item.prefList])];
          existing.suffList = [...new Set([...existing.suffList, ...item.suffList])];
        }
      }
      return [...map.values()];
    }
  }
  var buckdict_default = BuckDict;

  // src/scanner.js
  class Scanner {
    constructor(str, isArabic) {
      this.str = str;
      this.isArabic = isArabic;
      this.cur = 0;
      this.chunks = [];
      this.firstMidPeriodChunk = -1;
    }
    isAtEnd() {
      return this.cur >= this.str.length;
    }
    peek() {
      return this.isAtEnd() ? null : this.str[this.cur];
    }
    peekPrev() {
      return this.str[this.cur - 1];
    }
    peekSlice(n) {
      return this.str.slice(this.cur, this.cur + n);
    }
    advance() {
      if (this.isAtEnd())
        throw new Error("Attempt to advance past end");
      this.cur++;
    }
    advanceN(n) {
      for (let i = 0;i < n && !this.isAtEnd(); i++)
        this.advance();
    }
    match(s) {
      if (this.peekSlice(s.length) === s) {
        this.advanceN(s.length);
        return true;
      }
      return false;
    }
    consumeChunk() {
      const chunk = this.str.slice(0, this.cur);
      this.chunks.push(chunk.trim());
      this.str = this.str.slice(this.cur);
      this.cur = 0;
      return chunk;
    }
    scanChunkEnglish() {
      while (!this.isAtEnd()) {
        const ch = this.peek();
        if (ch === ".") {
          this.advance();
          if (this.isAtEnd() || this.match(".."))
            continue;
          if (this.firstMidPeriodChunk === -1) {
            this.firstMidPeriodChunk = this.chunks.length;
          }
        } else if (ch === ",") {
          this.advance();
          const chunk = this.consumeChunk();
          this.match(" and");
          return chunk;
        } else if ((ch === "a" || ch === "A") && this.peekPrev() === " " && this.peekSlice(3).toLowerCase() === "and") {
          const chunk = this.consumeChunk();
          this.advanceN(3);
          return chunk;
        } else {
          this.advance();
        }
      }
      return this.consumeChunk();
    }
    scanChunkArabic() {
      while (!this.isAtEnd()) {
        const ch = this.peek();
        if (ch === "،") {
          this.advance();
          const chunk = this.consumeChunk();
          this.match(" و");
          return chunk;
        }
        if (ch === "و" && this.peekPrev() === " ") {
          return this.consumeChunk();
        }
        this.advance();
      }
      return this.consumeChunk();
    }
    scanChunks() {
      while (!this.isAtEnd()) {
        if (this.isArabic)
          this.scanChunkArabic();
        else
          this.scanChunkEnglish();
      }
      return this.chunks;
    }
  }
  var scanner_default = Scanner;

  // src/translator.js
  var TransMode = {
    RAWGTRANSLATE: 0,
    GTRANSLATE: 1
  };

  class Translator {
    constructor({ readFile } = {}) {
      this.buckDict = new buckdict_default(readFile);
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
        client: "gtx",
        sl: "ar",
        tl: "en",
        dt: "t",
        dj: "1",
        tk: "435555.435555",
        q: s
      });
      const url = `https://translate.googleapis.com/translate_a/single?${params}`;
      let body;
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        const res = await new Promise((resolve) => {
          chrome.runtime.sendMessage({ contentScriptQuery: "gtranslate", url }, resolve);
        });
        if (!res?.ok)
          return null;
        body = res.body;
      } else {
        const response = await fetch(url, { method: "GET" });
        if (!response.ok)
          return null;
        body = await response.json();
      }
      return (body.sentences ?? []).map((item) => item.trans);
    }
    async gTranslateRaw(s) {
      const cleaned = s.replace(/[\n\t]/g, "").replace(/ +/g, " ").trim();
      const tList = await this.gTranslateText(cleaned);
      return tList ? tList.join("") : "";
    }
    async gTranslateWord(s) {
      const tList = await this.gTranslateText(s);
      return tList?.[0] ?? "";
    }
    async gTranslatePhrase(s) {
      const cleaned = s.replace(/\s+/g, " ").replace(/[«»]/g, "").trim();
      const tList = await this.gTranslateText(cleaned);
      return tList ? tList.join("") : "";
    }
    concatGTransList(slist) {
      if (!slist || slist.length === 0)
        return "";
      const list = slist.map((s) => s.trim()).filter(Boolean);
      for (let i = 1;i < list.length; i++) {
        const isLower = list[i][0] === list[i][0].toLowerCase();
        list[i - 1] = list[i - 1].slice(0, -1) + (isLower ? "," : ".");
      }
      return list.join(" ");
    }
    async gTranslateSentence(s) {
      const normalized = s.replace(/\s+/g, " ").trim().replace(/([،:])([^ ])/g, "$1 $2");
      const s1 = normalized.replace(/[«»]/g, "");
      const s2 = normalized;
      const [tList1, tList2] = await Promise.all([
        this.gTranslateText(s1),
        s1 === s2 ? Promise.resolve(null) : this.gTranslateText(s2)
      ]);
      const t1 = this.concatGTransList(tList1);
      const t2 = tList2 ? this.concatGTransList(tList2) : t1;
      const pt1 = new scanner_default(t1, false);
      pt1.scanChunks();
      const pt2 = new scanner_default(t2, false);
      pt2.scanChunks();
      if (pt1.firstMidPeriodChunk !== -1) {
        return this.spliceAtPeriodThenReTranslate(s1, pt1);
      }
      if (pt2.firstMidPeriodChunk !== -1) {
        return this.spliceAtPeriodThenReTranslate(s2, pt2);
      }
      let colonNum = 0;
      let breakColonFound = false;
      for (let i = 0;i < t1.length; i++) {
        if (t1[i] === ":") {
          colonNum++;
          if (i < t1.length - 2 && t1[i + 2] === t1[i + 2].toUpperCase() && t1[i + 2] !== t1[i + 2].toLowerCase()) {
            breakColonFound = true;
            break;
          }
        }
      }
      if (breakColonFound) {
        const breakColonIndex = normalized.split(":", colonNum).join(":").length;
        const modS = (normalized.slice(0, breakColonIndex + 1) + `
` + normalized.slice(breakColonIndex + 1)).replace(/[«»]/g, "");
        return this.concatGTransList(await this.gTranslateText(modS));
      }
      return t1;
    }
    async spliceAtPeriodThenReTranslate(s, pt) {
      let breakChunk = pt.firstMidPeriodChunk;
      if (pt.chunks[breakChunk]?.endsWith(".") && breakChunk < pt.chunks.length - 1) {
        breakChunk++;
      }
      const pa = new scanner_default(s, true);
      pa.scanChunks();
      const arClauses = [];
      let clauseChunks = [];
      let breakClause = -1;
      for (let i = 0;i < pa.chunks.length; i++) {
        clauseChunks.push(pa.chunks[i]);
        if (pa.chunks[i].endsWith("،") || i === pa.chunks.length - 1) {
          arClauses.push(clauseChunks.join(" "));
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
      for (let i = arClauses.length - 1;i >= 0; i--) {
        if (arClauses[i].split(" ").length > 3) {
          lastLongClause = i;
          break;
        }
      }
      breakClause = Math.max(1, Math.min(breakClause === -1 ? 1 : breakClause, lastLongClause));
      const s1 = arClauses.slice(0, breakClause).join(" ").replace(/،$/, "") + ".";
      const s2 = arClauses.slice(breakClause).join(" ");
      const tList = await this.gTranslateText(`${s1}
${s2}`);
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
  var translator_default = Translator;

  // src/content.js
  var PHRASE_END_PUNC2 = [".", "!", "؟", ":", "،", ",", "—"];

  class InputManager {
    constructor() {
      this.mode = Mode.WORD;
      this.isEnabled = true;
      this.ttsProvider = "tts";
      this.lastMouseMoveEvent = null;
      this.mouseStillTimeout = null;
    }
    applySettings(settings) {
      if (!settings)
        return;
      if (typeof settings.enabled === "boolean") {
        this.isEnabled = settings.enabled;
        if (!this.isEnabled)
          this.selector?.unSelectTarget();
      }
      if (typeof settings.mode === "number")
        this.mode = settings.mode;
      if (typeof settings.transMode === "number" && this.translator) {
        this.translator.transMode = settings.transMode;
      }
      if (typeof settings.ttsProvider === "string")
        this.ttsProvider = settings.ttsProvider;
    }
    async init() {
      this.translator = new translator_default;
      await this.translator.init();
      this.toolTip = new tooltip_default;
      this.selector = new selector_default(this, this.translator, this.toolTip);
      this.anki = new anki_default(this.translator);
      if (chrome.storage?.local) {
        chrome.storage.local.get("settings", ({ settings }) => this.applySettings(settings));
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === "local" && changes.settings?.newValue) {
            this.applySettings(changes.settings.newValue);
          }
        });
      }
      if (location.href.includes("youtube")) {
        this.vidSub = new subtitle_default(location.href);
        const observer = new MutationObserver((_mutations, obs) => {
          if (document.querySelector("video")) {
            this.vidSub.init();
            obs.disconnect();
          }
        });
        observer.observe(document, { childList: true, subtree: true });
      }
      document.addEventListener("mouseover", (e) => this.onMouseOver(e));
      document.addEventListener("mousemove", (e) => this.onMouseMove(e));
      document.addEventListener("keydown", (e) => void this.onKeyDown(e));
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg === "toggleExtension") {
          this.isEnabled = !this.isEnabled;
          if (!this.isEnabled)
            this.selector.unSelectTarget();
        }
      });
    }
    onMouseOver(e) {
      if (e.target.tagName !== "IFRAME" || "listenersSet" in e.target.dataset)
        return;
      try {
        const doc = e.target.contentWindow.document;
        doc.addEventListener("mouseover", (ev) => this.onMouseOver(ev));
        doc.addEventListener("mousemove", (ev) => this.onMouseMove(ev));
        doc.addEventListener("keydown", (ev) => void this.onKeyDown(ev));
        e.target.dataset.listenersSet = "true";
      } catch {}
    }
    onMouseMove(e) {
      if (!this.isEnabled)
        return;
      this.lastMouseMoveEvent = e;
      const { clientX: x, clientY: y } = e;
      const curRange = this.selector.currentRange();
      if (curRange && this.withinRange(x, y, curRange))
        return;
      if (curRange)
        this.selector.unSelectTarget();
      clearTimeout(this.mouseStillTimeout);
      if (!(e.buttons & 1)) {
        this.mouseStillTimeout = setTimeout(() => {
          this.selector.selectTargetAndPopupTranslate(e.target, e.clientX, e.clientY);
        }, 100);
      }
    }
    async onKeyDown(e) {
      if (!this.isEnabled || e.metaKey || e.repeat || !this.lastMouseMoveEvent)
        return;
      const m = this.lastMouseMoveEvent;
      switch (e.key) {
        case "a": {
          const word = this.selector.wordUnderPoint(m.target, m.clientX, m.clientY);
          const sentence = this.selector.sentenceUnderPoint(m.target, m.clientX, m.clientY);
          if (!word || !sentence)
            return;
          await this.anki.addNote(word, sentence);
          this.toolTip.appendHTML("<p>Anki Card Created!</p>");
          break;
        }
        case "y": {
          const word = this.selector.wordUnderPoint(m.target, m.clientX, m.clientY);
          const sentence = this.selector.sentenceUnderPoint(m.target, m.clientX, m.clientY);
          const video = document.querySelector(".video-stream");
          if (!word || !sentence || !video)
            return;
          const canvas = document.createElement("canvas");
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageURL = canvas.toDataURL("image/png").slice(22);
          await this.anki.addNote(word, sentence, imageURL);
          this.toolTip.appendHTML("<p>Anki Card Created!</p>");
          break;
        }
        case "w":
          if (this.mode === Mode.WORD)
            return;
          this.mode = Mode.WORD;
          this.selector.unSelectTarget();
          await this.selector.selectTargetAndPopupTranslate(m.target, m.clientX, m.clientY);
          break;
        case "c":
          this.mode = this.mode === Mode.PHRASE ? Mode.WORD : Mode.PHRASE;
          this.selector.unSelectTarget();
          await this.selector.selectTargetAndPopupTranslate(m.target, m.clientX, m.clientY);
          break;
        case "s":
          this.mode = this.mode === Mode.SENTENCE ? Mode.WORD : Mode.SENTENCE;
          this.selector.unSelectTarget();
          await this.selector.selectTargetAndPopupTranslate(m.target, m.clientX, m.clientY);
          break;
        case "g": {
          if (this.mode !== Mode.WORD)
            return;
          const range = this.selector.getTargetRange(m.target, m.clientX, m.clientY);
          if (!range)
            return;
          this.selector.targetRange = range;
          if (!this.selector.checkTargetLanguage())
            return;
          this.selector.selectRange(range);
          const transWord = await this.translator.gTranslateWord(range.toString());
          this.selector.displayTranslation(m.target, { transType: TransType.TEXT, transContent: transWord });
          break;
        }
        case "v":
          await this.voiceCurrentSelection(this.ttsProvider);
          break;
        case "b":
          await this.voiceCurrentSelection("tts_azure");
          break;
      }
    }
    withinRect(x, y, rect) {
      return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    }
    withinRange(x, y, range) {
      for (const r of range.getClientRects()) {
        if (this.withinRect(x, y, r))
          return true;
      }
      return false;
    }
    prepareSpeechText(text) {
      let s = text.replace(/[«»"]/g, "");
      if (this.mode !== Mode.WORD) {
        const harakatUni = this.translator.detransliterate(this.translator.harakat.join(""));
        const sukun = this.translator.detransliterate("o");
        const chars = [...s];
        for (let i = 0;i < chars.length; i++) {
          if (i === chars.length - 1 || PHRASE_END_PUNC2.includes(chars[i + 1])) {
            if (harakatUni.includes(chars[i]))
              chars[i] = sukun;
          }
        }
        s = chars.join("");
      }
      return s;
    }
    async voiceCurrentSelection(query) {
      if (!this.selector.currentRange())
        return;
      const text = this.prepareSpeechText(this.selector.currentText());
      const res = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ contentScriptQuery: query, text }, resolve);
      });
      if (res?.ok && res.audioDataUrl) {
        const audio = new Audio(res.audioDataUrl);
        audio.playbackRate = res.playbackRate || 1;
        await audio.play().catch(() => {});
      }
    }
  }
  var inputManager = new InputManager;
  inputManager.init();
})();
