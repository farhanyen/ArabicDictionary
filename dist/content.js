(() => {
  // src/filereader.browser.js
  async function readExtensionFile(fp) {
    const url = chrome.runtime.getURL(fp);
    const response = await fetch(url);
    const text = await response.text();
    return text;
  }
  var filereader_browser_default = readExtensionFile;

  // src/buckdict.js
  function MorphTable(fp) {
    this.filePath = fp;
  }
  MorphTable.prototype.init = async function() {
    const text = await filereader_browser_default(this.filePath);
    const lines = text.split(`
`);
    for (let line of lines) {
      if (line.startsWith(";")) {
        continue;
      }
      line = line.trim();
      const fields = line.split(" ");
      this.addEntry(fields[0], fields[1]);
    }
  };
  MorphTable.prototype.contains = function(key) {
    return this.hasOwnProperty(key);
  };
  MorphTable.prototype.get = function(key) {
    if (!this.contains(key)) {
      return null;
    }
    return this.key;
  };
  MorphTable.prototype.addEntry = function(key, value) {
    if (!this.contains(key)) {
      this[key] = [];
    }
    this[key].push(value);
  };
  function DictTable(fp) {
    this.filePath = fp;
  }
  DictTable.prototype.init = async function() {
    const text = await filereader_browser_default(this.filePath);
    const lines = text.split(`
`);
    let root;
    for (let line of lines) {
      line = line.slice(0, -1);
      if (line == "")
        continue;
      if (line.startsWith(";")) {
        if (line.startsWith(";--- "))
          root = line.split(" ")[1];
        continue;
      }
      const fields = line.split("\t");
      const key = fields[0];
      const entry = {
        harakat: fields[1],
        morph: fields[2],
        def: fields[3].split(/\[|</)[0].trim(),
        root
      };
      this.addEntry(key, entry);
    }
  };
  DictTable.prototype.contains = function(key) {
    return this.hasOwnProperty(key);
  };
  DictTable.prototype.addEntry = function(key, value) {
    if (!this.contains(key)) {
      this[key] = [];
    }
    this[key].push(value);
  };
  function BuckDict() {}
  BuckDict.prototype.init = async function() {
    this.initBuck();
    await this.loadDictData();
  };
  BuckDict.prototype.initBuck = function() {
    this.buck2uni = {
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
    this.uni2buck = {};
    for (const key in this.buck2uni) {
      this.uni2buck[this.buck2uni[key]] = key;
    }
    this.harakat = ["F", "N", "K", "a", "u", "i", "~", "o", "`"];
  };
  BuckDict.prototype.loadDictData = async function() {
    this.tableab = new MorphTable("src/data/tableab");
    this.tableac = new MorphTable("src/data/tableac");
    this.tablebc = new MorphTable("src/data/tablebc");
    this.dictPref = new DictTable("src/data/dictprefixes");
    this.dictStem = new DictTable("src/data/dictstems");
    this.dictSuff = new DictTable("src/data/dictsuffixes");
    await Promise.all([this.tableab.init(), this.tablebc.init(), this.tableac.init(), this.dictPref.init(), this.dictStem.init(), this.dictSuff.init()]);
  };
  BuckDict.prototype.checkMorph = function(prefEntry, stemEntry, suffEntry) {
    const a = prefEntry.morph;
    const b = stemEntry.morph;
    const c = suffEntry.morph;
    return this.tableab[a].includes(b) && this.tablebc[b].includes(c) && this.tableac[a].includes(c);
  };
  BuckDict.prototype.getSegmentsTransList = function(pref, stem, suff) {
    const transList = [];
    for (const prefEntry of this.dictPref[pref]) {
      for (const stemEntry of this.dictStem[stem]) {
        for (const suffEntry of this.dictSuff[suff]) {
          if (!this.checkMorph(prefEntry, stemEntry, suffEntry))
            continue;
          const trans = {
            word: prefEntry.harakat + stemEntry.harakat + suffEntry.harakat,
            prefList: prefEntry.def ? prefEntry.def.split("/") : [],
            stemList: stemEntry.def ? stemEntry.def.split(";") : [],
            suffList: suffEntry.def ? suffEntry.def.split("/") : [],
            root: stemEntry.root
          };
          transList.push(trans);
        }
      }
    }
    return transList;
  };
  BuckDict.prototype.getTransList = function(buckWord) {
    const transList = [];
    for (let i = 0;i <= buckWord.length; i++) {
      for (let j = i;j <= buckWord.length; j++) {
        let pref = buckWord.slice(0, i);
        let stem = buckWord.slice(i, j);
        let suff = buckWord.slice(j, buckWord.length);
        if (!this.dictPref.contains(pref) || !this.dictStem.contains(stem) || !this.dictSuff.contains(suff))
          continue;
        const segTransList = this.getSegmentsTransList(pref, stem, suff);
        transList.push(...segTransList);
      }
    }
    return transList;
  };
  BuckDict.prototype.removeHarakat = function(buckWord) {
    return buckWord.replace(new RegExp(this.harakat.join("|"), "g"), "");
  };
  BuckDict.prototype.removeLetterMods = function(buckWord) {
    this.stripMods = {
      "|": "A",
      ">": "A",
      "<": "A",
      "{": "A",
      "&": "w",
      Y: "y",
      p: "h"
    };
    function replacer(match) {
      return this.stripMods[match];
    }
    return buckWord.replace(/\||>|<|\{|&|Y|p/g, replacer.bind(this));
  };
  BuckDict.prototype.getLetters = function(w) {
    let s = 0, i = 0;
    let letters = [];
    while (i < w.length) {
      s = i;
      i++;
      while (this.harakat.includes(w[i])) {
        i++;
      }
      letters.push(w.slice(s, i));
    }
    return letters;
  };
  BuckDict.prototype.matchLettersHarakat = function(l1, l2) {
    let sub1 = l1.split("").every((c) => l2.includes(c));
    let sub2 = l2.split("").every((c) => l1.includes(c));
    return sub1 || sub2;
  };
  BuckDict.prototype.matchLettersShadda = function(l1, l2) {
    return l1.includes("~") == l2.includes("~");
  };
  BuckDict.prototype.matchWord = function(w1, w2) {
    w1 = this.removeLetterMods(w1);
    w2 = this.removeLetterMods(w2);
    let ls1 = this.getLetters(w1);
    let ls2 = this.getLetters(w2);
    if (ls1.length != ls2.length) {
      throw new Error(`Different no of letters: ${ls1} ${ls2}`);
    }
    for (let i = 0;i < ls1.length - 1; i++) {
      if (!this.matchLettersHarakat(ls1[i], ls2[i])) {
        return false;
      }
    }
    for (let i = 0;i < ls1.length; i++) {
      if (!this.matchLettersShadda(ls1[i], ls2[i])) {
        if (i >= 2 && ls1[i - 2][0] == "A" && ls1[i - 1][0] == "l")
          continue;
        return false;
      }
    }
    return true;
  };
  BuckDict.prototype.transListRemoveHarakatConflicts = function(transList, buckWord) {
    let newList = [];
    for (let trans of transList) {
      if (this.matchWord(trans.word, buckWord))
        newList.push(trans);
    }
    if (newList.length > 0)
      return newList;
    return transList;
  };
  BuckDict.prototype.transListMergeDuplicate = function(transList) {
    let tl = transList;
    for (let i = 0;i < tl.length; i++) {
      for (let j = 0;j < tl.length; j++) {
        if (i == j)
          continue;
        let mustMatchKeys = ["word", "root", "stemList"];
        if (mustMatchKeys.some((k) => Array.from(tl[i][k]).sort().join() != Array.from(tl[j][k]).sort().join()))
          continue;
        let mergeKeys = ["prefList", "suffList"];
        let matches = mergeKeys.map((k) => tl[i][k].sort().join() == tl[j][k].sort().join());
        let matchCount = matches.reduce((a, b) => a + b, 0);
        if (matchCount == mergeKeys.length) {
          tl.splice(j, 1);
          return true;
        }
        if (matchCount == mergeKeys.length - 1) {
          let diffKey = mergeKeys.filter((k) => !matches[mergeKeys.indexOf(k)])[0];
          tl[i][diffKey] = Array.from(new Set([...tl[i][diffKey], ...tl[j][diffKey]]));
          tl.splice(j, 1);
          return true;
        }
      }
    }
    return false;
  };
  BuckDict.prototype.transListMergeDuplicates = function(transList) {
    while (this.transListMergeDuplicate(transList)) {}
    return transList;
  };
  BuckDict.prototype.translateBuckWord = function(buckWord) {
    let tl = this.getTransList(this.removeHarakat(buckWord));
    tl = this.transListRemoveHarakatConflicts(tl, buckWord);
    tl = this.transListMergeDuplicates(tl);
    for (let t of tl) {
      t.def = (t.prefList.length > 0 ? `[${t.prefList.join("/")}] ` : "") + t.stemList.join(";") + (t.suffList.length > 0 ? ` [${t.suffList.join("/")}]` : "");
      delete t.prefList;
      delete t.stemList;
      delete t.suffList;
    }
    return tl;
  };
  BuckDict.prototype.transliterate = function(uniWord) {
    return uniWord.replace(new RegExp(Object.keys(this.uni2buck).join("|"), "g"), (c) => this.uni2buck[c]);
  };
  BuckDict.prototype.detransliterate = function(buckWord) {
    const buck = Object.keys(this.buck2uni).map((s) => s.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&"));
    return buckWord.replace(new RegExp(buck.join("|"), "g"), (c) => this.buck2uni[c]);
  };
  BuckDict.prototype.detransliterateTransList = function(transList) {
    for (let trans of transList) {
      trans.word = this.detransliterate(trans.word);
      trans.root = this.detransliterate(trans.root);
    }
  };
  BuckDict.prototype.translateUniWord = function(uniWord) {
    let buckWord = this.transliterate(uniWord);
    let transList = this.translateBuckWord(buckWord);
    this.detransliterateTransList(transList);
    return transList;
  };
  BuckDict.prototype.isArabicChar = function(c) {
    return c in this.uni2buck;
  };
  BuckDict.prototype.translateArabicWord = function(uniWord) {
    uniWord = uniWord.replace(/ /g, "");
    let isArabic = uniWord.split("").every((c) => Object.keys(this.uni2buck).includes(c));
    if (!isArabic) {
      throw new Error("Attempt translate non-arabic word");
    }
    return this.translateUniWord(uniWord);
  };
  var buckdict_default = BuckDict;
  BuckDict.prototype.buckStrip = function(buckWord) {
    buckWord = this.removeLetterMods(buckWord);
    return this.removeHarakat(buckWord);
  };

  // src/scanner.js
  function Scanner(str, isArabic) {
    this.str = str;
    this.isArabic = isArabic;
    this.start = 0;
    this.cur = 0;
    this.chunks = [];
    this.firstMidPeriodChunk = -1;
  }
  Scanner.prototype.isAtEnd = function() {
    return this.cur == this.str.length;
  };
  Scanner.prototype.peek = function() {
    if (this.isAtEnd())
      return null;
    return this.str[this.cur];
  };
  Scanner.prototype.peekPrev = function() {
    return this.str[this.cur - 1];
  };
  Scanner.prototype.peekAhead = function() {
    return this.str[this.cur + 1];
  };
  Scanner.prototype.peekSlice = function(n) {
    return this.str.slice(this.cur, this.cur + n);
  };
  Scanner.prototype.advance = function() {
    if (this.isAtEnd())
      throw new Error("Attempt to advance past end");
    this.cur++;
  };
  Scanner.prototype.advanceN = function(n) {
    for (let i = 0;i < n; i++) {
      this.advance();
    }
  };
  Scanner.prototype.match = function(s) {
    let n = s.length;
    if (this.peekSlice(n) == s) {
      this.advanceN(n);
      return true;
    }
    return false;
  };
  Scanner.prototype.resetStart = function() {
    this.str = this.str.slice(this.cur);
    this.cur = 0;
  };
  Scanner.prototype.consumeChunk = function() {
    let chunk = this.str.slice(0, this.cur);
    this.chunks.push(chunk.trim());
    this.resetStart();
    return chunk;
  };
  Scanner.prototype.scanChunkEnglish = function() {
    while (!this.isAtEnd()) {
      switch (this.peek()) {
        case ".":
          this.advance();
          if (this.isAtEnd() || this.match(".."))
            continue;
          this.firstMidPeriodChunk = this.chunks.length;
          continue;
        case ",":
          this.advance();
          let chunk = this.consumeChunk();
          this.match(" and");
          return chunk;
        case "a":
          if (this.peekPrev() == " " && this.peekSlice(3) == "and") {
            let chunk2 = this.consumeChunk();
            this.advanceN("3");
            return chunk2;
          }
          this.advance();
          continue;
        case "A":
          if (this.peekPrev() == " " && this.peekSlice(3) == "And") {
            let chunk2 = this.consumeChunk();
            this.advanceN("3");
            return chunk2;
          }
          this.advance();
          continue;
        default:
          this.advance();
      }
    }
    return this.consumeChunk();
  };
  Scanner.prototype.scanChunkArabic = function() {
    while (!this.isAtEnd()) {
      switch (this.peek()) {
        case "،":
          this.advance();
          let chunk = this.consumeChunk();
          this.match(" و");
          return chunk;
        case "و":
          if (this.peekPrev() == " ") {
            return this.consumeChunk();
          }
          this.advance();
          continue;
        default:
          this.advance();
      }
    }
    return this.consumeChunk();
  };
  Scanner.prototype.scanChunk = function() {
    if (this.isArabic) {
      return this.scanChunkArabic();
    } else {
      return this.scanChunkEnglish();
    }
  };
  Scanner.prototype.scanChunks = function() {
    while (!this.isAtEnd()) {
      this.scanChunk();
    }
    return this.chunks;
  };
  var scanner_default = Scanner;

  // src/gpt.js
  function Gpt() {
    this.cache = {};
  }
  Gpt.prototype.chatCompletion = async function(messages) {
    let myHeaders = new Headers;
    myHeaders.append("Content-Type", "application/json");
    myHeaders.append("Authorization", "Bearer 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");
    let raw = JSON.stringify({
      model: "gpt-3.5-turbo",
      messages,
      temperature: 0
    });
    let requestOptions = {
      method: "POST",
      headers: myHeaders,
      body: raw
    };
    const response = await fetch("https://api.openai.com/v1/chat/completions", requestOptions);
    if (response.status != 200) {
      throw new Error(`Chat Completion Error response status: ${response.status}: ${response.statusText}`);
    }
    let respBody = await response.json();
    let respMessage = respBody.choices[0].message;
    return respMessage;
  };
  Gpt.prototype.translateText = async function(s) {
    let messages = [
      {
        role: "system",
        content: "You are a professional translation engine. You produce accurate and elegant translations, not in the style of machine translations. You do not interpret, only translate. You translate the meaning fully, you do not summarize. You preserve newline characters without removing them. You check after translating to ensure the number of newline characters and their position match exactly in the original text and translation. "
      },
      {
        role: "user",
        content: `Translate the following text from Arabic to English: ${s}`
      }
    ];
    let assistantMessage = await this.chatCompletion(messages);
    return assistantMessage.content;
  };
  Gpt.prototype.getSentences = function(p) {
    let endPunc = [".", "!", "؟"];
    let sList = [];
    let i = 0, j = 0;
    while (j < p.length) {
      i = j;
      j++;
      while (j < p.length && !endPunc.includes(p[j])) {
        j++;
      }
      if (j < p.length)
        j++;
      if (j < p.length && p[j] == "»")
        j++;
      sList.push(p.slice(i, j).trim());
    }
    return sList;
  };
  Gpt.prototype.translateSentenceInParagraph = async function(s, p) {
    p = p.replace(/[\n\t]/g, "");
    p = p.replace(/ +/g, " ").trim();
    s = s.replace(/[\n\t]/g, "");
    s = s.replace(/ +/g, " ").trim();
    if (this.cache.hasOwnProperty(s))
      return this.cache[s];
    let sList = this.getSentences(p);
    if (!sList.includes(s)) {
      throw new Error(`Gpt trans s not in sList: ${sList} ${s}`);
    }
    await this.translateParagraph(p);
    return this.cache[s];
  };
  Gpt.prototype.translateParagraph = async function(p) {
    p = p.replace(/[\n\t]/g, "");
    p = p.replace(/ +/g, " ").trim();
    let sList = this.getSentences(p);
    for (let i = 0;i < sList.length; i += 3) {
      try {
        await this.translateSList(sList.slice(i, i + 3));
      } catch {
        console.log("Trans length mismatch, trying sequential");
        let prevContext = null;
        if (i >= 3) {
          prevContext = sList.slice(i - 3, i);
        }
        await this.translateSListIndividually(sList.slice(i, i + 3), prevContext);
      }
    }
  };
  Gpt.prototype.translateSListIndividually = async function(sList, prevContext = null) {
    let messages = [
      { role: "system", content: "You are a professional translation engine that translates from Arabic to English." + " You  produce elegant, eloquent translations. You translate text fully, you do not summarize. You only translate, you never interpret.:" }
    ];
    if (prevContext != null) {
      for (let i = 0;i < prevContext.length; i++) {
        messages.push({ role: "user", content: prevContext[i] });
        messages.push({ role: "assistant", content: this.cache[prevContext[i]] });
      }
    }
    for (let i = 0;i < sList.length; i++) {
      messages.push({ role: "user", content: sList[i] });
      let assistantMessage = await this.chatCompletion(messages);
      messages.push(assistantMessage);
      this.cache[sList[i]] = assistantMessage.content;
    }
    let t = sList.map((x) => this.cache[x]).join(`
`);
    return t;
  };
  Gpt.prototype.translateSList = async function(sList) {
    let modS = sList.join(`

`);
    let t = await this.translateText(modS);
    let tList = t.split(/\n+/g);
    if (sList.length != tList.length) {
      throw new Error(`Gpt trans sList.length != tList.length: ${sList} ${tList}`);
    }
    for (let i = 0;i < sList.length; i++) {
      this.cache[sList[i]] = tList[i];
    }
    console.log(t);
    return t;
  };
  Gpt.prototype.translateSentenceInElement = async function(s, el) {
    let p = el.textContent;
    let nextP = "";
    while (p.length + nextP.length < 1000) {
      p += nextP;
      el = el.nextSibling;
      if (el == null || el.tagName != "P")
        break;
      nextP = el.textContent;
    }
    return await this.translateSentenceInParagraph(s, p);
  };
  var gpt_default = Gpt;

  // src/translator.js
  var TransMode = {
    RAWGTRANSLATE: 0,
    GTRANSLATE: 1,
    GPT: 2
  };
  function Translator() {}
  Translator.prototype.init = async function() {
    this.buckDict = new buckdict_default;
    await this.buckDict.init();
    this.harakat = this.buckDict.harakat;
    this.transliterate = this.buckDict.transliterate.bind(this.buckDict);
    this.detransliterate = this.buckDict.detransliterate.bind(this.buckDict);
    this.gpt = new gpt_default;
    this.transMode = TransMode.GTRANSLATE;
  };
  Translator.prototype.isArabicChar = function(c) {
    return this.buckDict.isArabicChar(c);
  };
  Translator.prototype.translateArabicWord = function(uniWord) {
    return this.buckDict.translateArabicWord(uniWord);
  };
  Translator.prototype.gTranslateRaw = async function(s) {
    s = s.replace(/[\n\t]/g, "");
    s = s.replace(/ +/g, " ").trim();
    let tList = await this.gTranslateText(s);
    return tList.join("");
  };
  Translator.prototype.gTranslateText = async function(s) {
    let apiroot = "https://translate.googleapis.com/translate_a/single?";
    let params = {
      client: "gtx",
      sl: "ar",
      tl: "en",
      dt: "t",
      dj: "1",
      tk: "435555.435555",
      q: s
    };
    let paramStr = new URLSearchParams(params);
    let url = apiroot + paramStr;
    let body;
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      const res = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ contentScriptQuery: "gtranslate", url }, resolve);
      });
      if (!res || !res.ok)
        return null;
      body = res.body;
    } else {
      const response = await fetch(url, { method: "GET" });
      if (response.status != 200)
        return null;
      body = await response.json();
    }
    let tlist = body["sentences"].map((s2) => s2["trans"]);
    return tlist;
  };
  Translator.prototype.gTranslateWord = async function(s) {
    let tlist = await this.gTranslateText(s);
    return tlist[0];
  };
  Translator.prototype.gTranslatePhrase = async function(s) {
    s = s.replace(/\s+/g, " ");
    let excludeChars = ["«", "»"];
    s = s.replace(new RegExp(excludeChars.join("|"), "g"), "");
    let tList = await this.gTranslateText(s);
    return tList[0];
  };
  Translator.prototype.concatGTransList = function(slist) {
    slist = slist.map((s) => s.trim());
    for (let i = 1;i < slist.length; i++) {
      if (slist[i][0] == slist[i][0].toLowerCase())
        slist[i - 1] = slist[i - 1].slice(0, -1) + ",";
      else
        slist[i - 1] = slist[i - 1].slice(0, -1) + ".";
    }
    return slist.join(" ");
  };
  Translator.prototype.gTranslateSentence = async function(s) {
    s = s.replace(/\s+/g, " ").trim();
    let ar_end_clause = ["،", ":"];
    s = s.replace(new RegExp(`([${ar_end_clause.join("")}])([^ ])`, "g"), "$1 $2");
    let s1 = s.replace(/«|»/g, ""), s2 = s;
    let [tList1, tList2] = await Promise.all([
      this.gTranslateText(s1),
      this.gTranslateText(s2)
    ]);
    let t1 = this.concatGTransList(tList1);
    let t2 = this.concatGTransList(tList2);
    let pt1 = new scanner_default(t1, false);
    pt1.scanChunks();
    let pt2 = new scanner_default(t2, false);
    pt2.scanChunks();
    if (pt1.firstMidPeriodChunk != -1) {
      return this.spliceAtPeriodThenReTranslate(s1, pt1);
    } else if (pt2.firstMidPeriodChunk != -1) {
      return this.spliceAtPeriodThenReTranslate(s2, pt2);
    }
    let t = t1;
    let colonNum = 0;
    let breakColonFound = false;
    for (let i = 0;i < t.length; i++) {
      if (t[i] == ":") {
        colonNum++;
        if (i < t.length - 2 && t[i + 2] == t[i + 2].toUpperCase()) {
          breakColonFound = true;
          break;
        }
      }
    }
    if (breakColonFound) {
      let breakColonIndex = s.split(":", colonNum).join(":").length;
      let modS = s.slice(0, breakColonIndex + 1) + `
` + s.slice(breakColonIndex + 1);
      modS = modS.replace(/«|»/g, "");
      let tList = await this.gTranslateText(modS);
      let t3 = this.concatGTransList(tList);
      return t3;
    }
    return t;
  };
  Translator.prototype.spliceClausesThenReTranslate = async function(s) {
    let clauses = s.split("،");
    clauses = clauses.map((c) => c + "،");
    clauses[clauses.length - 1] = clauses[clauses.length - 1].slice(0, -1);
    let longClauses = [];
    let clause = "";
    for (let i = 0;i < clauses.length - 1; i++) {
      clause += clauses[i];
      if (clauses[i + 1].split(" ").length > 3) {
        longClauses.push(clause);
        clause = "";
      }
    }
    clause += clauses[clauses.length - 1];
    longClauses.push(clause);
    let modS = longClauses.join(". ");
    let tList = await this.gTranslateText(modS);
    let newT = this.concatGTransList(tList);
    return newT;
  };
  Translator.prototype.spliceAtPeriodThenReTranslate = async function(s, pt) {
    let breakChunk = pt.firstMidPeriodChunk;
    if (pt.chunks[pt.firstMidPeriodChunk].slice(-1) == "." && pt.firstMidPeriodChunk < pt.chunks.length - 1)
      breakChunk++;
    let pa = new scanner_default(s, true);
    pa.scanChunks();
    let arClauses = [];
    let clauseChunks = [];
    let breakClause = -1;
    for (let i = 0;i < pa.chunks.length; i++) {
      clauseChunks.push(pa.chunks[i]);
      if (pa.chunks[i].slice(-1) == "،" || i == pa.chunks.length - 1) {
        arClauses.push(clauseChunks.join(" "));
        clauseChunks = [];
        if (breakClause == -1 && i >= breakChunk) {
          breakClause = arClauses.length - 1;
        }
      }
    }
    let lastLongClause;
    for (let i = arClauses.length - 1;i >= 0; i--) {
      if (arClauses[i].split(" ".length > 3)) {
        lastLongClause = i;
        break;
      }
    }
    breakClause = Math.min(breakClause, lastLongClause);
    let s1 = arClauses.slice(0, breakClause).join(" ");
    let s2 = arClauses.slice(breakClause).join(" ");
    s1 = s1.slice(0, -1) + ".";
    let modS = s1 + `
` + s2;
    let tList = await this.gTranslateText(modS);
    let newT = this.concatGTransList(tList);
    return newT;
  };
  Translator.prototype.translateArabicSentence = async function(s) {
    switch (this.transMode) {
      case TransMode.RAWGTRANSLATE:
        return await this.gTranslateRaw(s);
        break;
      case TransMode.GTRANSLATE:
        return await this.gTranslateSentence(s);
        break;
    }
  };
  Translator.prototype.translateArabicPhrase = async function(s) {
    return await this.gTranslatePhrase(s);
  };
  var translator_default = Translator;

  // src/anki.js
  function Anki() {}
  Anki.prototype.init = async function(controller) {
    this.translator = new translator_default;
    await this.translator.init();
  };
  Anki.prototype.invoke = async function(action, version, params = {}) {
    let raw = JSON.stringify({ action, version, params });
    let requestOptions = {
      method: "POST",
      body: raw
    };
    const response = await fetch("http://127.0.0.1:8765", requestOptions);
    if (response.status != 200)
      return null;
    let respBody = await response.json();
    return respBody;
  };
  Anki.prototype.addNote = async function(w, s, imgURL = null) {
    let ts = await this.translator.gTranslateSentence(s);
    let transList = await this.translator.translateArabicWord(w);
    let tw = transList[0].def;
    const apiroot = "https://translate.googleapis.com/translate_tts?";
    let params = {
      client: "gtx",
      ie: "UTF-8",
      tl: "ar",
      tk: "435555.435555",
      q: s
    };
    const paramStr = new URLSearchParams(params);
    const urlS = apiroot + paramStr;
    function arrayBufferToBase64(buffer) {
      let binary = "";
      const bytes = new Uint8Array(buffer);
      const len = bytes.byteLength;
      for (let i = 0;i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return window.btoa(binary);
    }
    const response = await fetch("https://yt-dl-service-fkgahhsdeq-uc.a.run.app/download_snippet", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        video_url: "https://www.youtube.com/watch?v=aGOV5R7M1Js",
        start_time: "00:00:00",
        end_time: "00:00:05"
      })
    });
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    const base64Data = arrayBufferToBase64(arrayBuffer);
    paramStr.set("q", w);
    const urlW = apiroot + paramStr;
    let noteParams = {
      note: {
        deckName: "ArabicDict",
        modelName: "TextVocabCards",
        fields: {
          Word: w,
          Sentence: s,
          WordTrans: tw,
          SentenceTrans: ts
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
        tags: [
          "ArabicDict"
        ],
        audio: [{
          data: base64Data,
          filename: `${s}.mp3`,
          fields: [
            "SentenceAudio"
          ]
        }, {
          url: urlW,
          filename: `${w}.mp3`,
          fields: [
            "WordAudio"
          ]
        }]
      }
    };
    if (imgURL != null) {
      noteParams.note.modelName = "TextVocabCardsImg";
      noteParams.note["picture"] = [{
        data: imgURL,
        filename: `${s}.png`,
        fields: [
          "Image"
        ]
      }];
    }
    let result = await this.invoke("addNote", 6, noteParams);
    return result;
  };
  var anki_default = Anki;

  // src/subtitle/subtitle.js
  function VideoSubtitle(yturl) {
    this.yturl = yturl;
    this.updateID = -1;
    this.timestamps = [];
  }
  VideoSubtitle.prototype.getVidTime = function() {
    let t = document.querySelector("video").currentTime;
    return t;
  };
  VideoSubtitle.prototype.setVidTime = function(t) {
    let videoElem = document.querySelector("video");
    videoElem.currentTime = t;
  };
  VideoSubtitle.prototype.update = function() {
    let vidTime = this.getVidTime();
    for (let i = 0;i < this.timestamps.length; i++) {
      let curStamp = this.timestamps[i];
      if (vidTime < curStamp.end && vidTime >= curStamp.start) {
        this.subDiv.textContent = curStamp.subtext;
        this.subDiv.style.visibility = "visible";
        return;
      }
      this.subDiv.style.visibility = "hidden";
    }
  };
  VideoSubtitle.prototype.getTimeStampMatchingText = function(text) {
    for (let i = 0;i < this.timestamps.length; i++) {
      let curStamp = this.timestamps[i];
      if (text == curStamp.subtext) {
        return curStamp;
      }
    }
    return null;
  };
  VideoSubtitle.prototype.srtFromFile = async function() {
    const text = await filereader_browser_default("./src/subtitle/ds_arabic.srt");
    return text;
  };
  VideoSubtitle.prototype.srtFromYoutube = async function() {
    var myHeaders = new Headers;
    myHeaders.append("Authorization", "Basic MGJiZjM0MTNlNGIzYzY4ZjNjYWE3NjY5MjFkNzJlMzE6MDY0NWQ1NmM4MDc4MGU3MTM5NDU2N2NkNWVkOGZhZjU=");
    myHeaders.append("Content-Type", "application/json");
    var raw = JSON.stringify({
      video_url: this.yturl
    });
    var requestOptions = {
      method: "POST",
      headers: myHeaders,
      body: raw,
      redirect: "follow"
    };
    console.log("transcription fired");
    let response = await fetch("https://apps.beam.cloud/2jb85", requestOptions);
    if (response.status != 200) {
      throw new Error(`Faster_Whisper API Response status: ${response.status}: ${response.statusText}`);
    }
    let text = await response.json();
    console.log("transcription finished");
    return text;
  };
  VideoSubtitle.prototype.parseTime = function(t) {
    let [hr, min, sec, milli] = t.split(/[:,]/);
    [hr, min, sec, milli] = [hr, min, sec, milli].map((x) => parseInt(x));
    let s = 0;
    s += hr * 60 ** 2;
    s += min * 60;
    s += sec;
    s += milli / 1000;
    return s;
  };
  VideoSubtitle.prototype.secondsToStandardTimeStamp = function(s) {
    let hrs = Math.floor(s / 3600);
    let mins = Math.floor(s % 3600 / 60);
    let secs = Math.floor(s % 60);
    hrs = hrs < 10 ? "0" + hrs : hrs;
    mins = mins < 10 ? "0" + mins : mins;
    secs = secs < 10 ? "0" + secs : secs;
    return `${hrs}:${mins}:${secs}`;
  };
  VideoSubtitle.prototype.secondsToTimeStamp = function(s) {
    let hrs = Math.floor(s / 3600);
    let mins = Math.floor(s % 3600 / 60);
    let secs = Math.floor(s % 60);
    secs = secs < 10 ? "0" + secs : secs;
    if (hrs == 0)
      return `${mins}:${secs}`;
    mins = mins < 10 ? "0" + mins : mins;
    return `${hrs}:${mins}:${secs}`;
  };
  VideoSubtitle.prototype.addTimestamp = function(subDuration, subText) {
    let [start, end] = subDuration.split(" --> ");
    start = this.parseTime(start);
    end = this.parseTime(end);
    let timestamp = {
      id: this.timestamps.length,
      start,
      end,
      subtext: subText
    };
    this.timestamps.push(timestamp);
  };
  VideoSubtitle.prototype.initTimestamps = async function() {
    this.timestamps = [];
    let text = await this.srtFromFile();
    let lines = text.split(`
`);
    lines = lines.slice(0, -1);
    for (let i = 0;i < lines.length; ) {
      i++;
      let subDuration = lines[i];
      i++;
      let subText = lines[i];
      i++;
      i++;
      this.addTimestamp(subDuration, subText);
    }
  };
  VideoSubtitle.prototype.appendDiv = function() {
    let moviePlayer = document.querySelector("#movie_player");
    if (moviePlayer != null) {
      moviePlayer.appendChild(this.subDiv);
    } else {
      setTimeout(this.appendDiv.bind(this), 1000);
    }
  };
  VideoSubtitle.prototype.initDiv = function() {
    this.subDiv = document.createElement("div");
    this.subDiv.classList.add("vidSub");
    this.subDiv.innerHTML = "Loading...";
    this.subDiv.addEventListener("click", (e) => {
      let curStamp = this.getTimeStampMatchingText(this.subDiv.textContent);
      this.setVidTime(curStamp.start);
    });
    this.appendDiv();
  };
  VideoSubtitle.prototype.onNavigate = async function(e) {
    this.yturl = location.href;
    console.log(`On Navigate:${this.yturl}`);
    clearInterval(this.updateID);
    this.subDiv.innerHTML = "Loading...";
    await this.initTimestamps();
    this.updateID = setInterval(this.update.bind(this), 500);
  };
  VideoSubtitle.prototype.initTranscriptSidebar = function() {
    let sidebarParent = document.querySelector("#secondary");
    console.log(sidebarParent);
    console.log(sidebarParent.children);
    let sidebar = document.createElement("div");
    sidebar.id = "transcriptBar";
    this.timestamps.forEach((sub) => {
      const timestampDiv = document.createElement("div");
      timestampDiv.classList.add("timestamp");
      timestampDiv.textContent = `${this.secondsToTimeStamp(sub.start)} - ${sub.subtext}`;
      timestampDiv.onclick = function() {
        this.setVidTime(sub.start);
      }.bind(this);
      sidebar.appendChild(timestampDiv);
      console.log(sidebarParent);
      console.log(sidebarParent.children);
    });
    sidebarParent.insertBefore(sidebar, sidebarParent.firstChild);
  };
  VideoSubtitle.prototype.init = async function() {
    this.initDiv();
    await this.initTimestamps();
    this.initTranscriptSidebar();
    this.updateID = setInterval(this.update.bind(this), 500);
    document.addEventListener("yt-navigate-start", this.onNavigate.bind(this));
  };
  var subtitle_default = VideoSubtitle;

  // src/tooltip.js
  function Tooltip() {
    this.createToolTip();
  }
  Tooltip.prototype.createToolTip = function() {
    this.tooltip = document.createElement("span");
    this.tooltip.id = "transToolTip";
    const tooltipCSSText = `
            visibility: hidden;
            position: fixed;
            z-index: 100;
        `;
    this.tooltip.style.cssText = tooltipCSSText;
    document.body.appendChild(this.tooltip);
  };
  Tooltip.prototype.displayTransListTooltip = function(el, selectRangeList, transList) {
    this.tooltip.innerHTML = this.createTransPopupHTML(transList);
    this.positionTooltip(el, selectRangeList);
    this.tooltip.style.visibility = "visible";
  };
  Tooltip.prototype.displayTextTooltip = function(el, selectRangeList, text) {
    this.tooltip.innerHTML = this.createTextPopupHTML(text);
    this.positionTooltip(el, selectRangeList);
    this.tooltip.style.visibility = "visible";
  };
  Tooltip.prototype.createTransPopupHTML = function(transList) {
    let str = "";
    str += "<table class = 'tooltip-table'>";
    if (transList.length == 0) {
      str += "<tr>";
      str += "<td>No definition found</td>";
      str += "</tr>";
      str += "</table>";
      return str;
    }
    str += "<tr>";
    str += "<th>Word</th>";
    str += "<th>Definition</th>";
    str += "<th>Root</th>";
    str += "</tr>";
    for (const trans of transList) {
      str += "<tr>";
      str += `<td class = 'arabic-text'>${trans.word}</td>`;
      str += `<td>${trans.def}</td>`;
      str += `<td class = 'arabic-text'>${trans.root}</td>`;
      str += "</tr>";
    }
    str += "</table>";
    return str;
  };
  Tooltip.prototype.createTextPopupHTML = function(text) {
    let str = "";
    str += "<table class = 'tooltip-table'>";
    str += "<tr>";
    str += `<td>${text}</td>`;
    str += "</tr>";
    return str;
  };
  Tooltip.prototype.setTextPopupHTML = function(text) {
    this.tooltip.innerHTML = this.createTextPopupHTML(text);
  };
  Tooltip.prototype.appendHTML = function(html) {
    this.tooltip.innerHTML += html;
  };
  Tooltip.prototype.OOB = function(r) {
    return r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth;
  };
  Tooltip.prototype.positionTooltip = function(el, rangeList) {
    let rl = rangeList;
    let rT = rl[0];
    let rB = rl[rl.length - 1];
    let cl = {
      tr: { x: rT.right, y: rT.top },
      tl: { x: rT.left, y: rT.top },
      br: { x: rB.right, y: rB.bottom },
      bl: { x: rB.left, y: rB.bottom }
    };
    let ancestorIFrame = el.ownerDocument.defaultView.frameElement;
    if (ancestorIFrame) {
      let ar = ancestorIFrame.getBoundingClientRect();
      Object.values(cl).forEach((c2) => {
        c2.x += ar.x;
        c2.y += ar.y;
      });
    }
    let c = cl.tr;
    this.tooltip.style.bottom = `${window.innerHeight - c.y}px`;
    this.tooltip.style.left = `${c.x}px`;
    this.tooltip.style.top = "auto";
    this.tooltip.style.right = "auto";
    let tipRect = this.tooltip.getBoundingClientRect();
    if (!this.OOB(tipRect))
      return;
    c = cl.br;
    this.tooltip.style.top = `${c.y}px`;
    this.tooltip.style.left = `${c.x}px`;
    this.tooltip.style.bottom = "auto";
    this.tooltip.style.right = "auto";
    tipRect = this.tooltip.getBoundingClientRect();
    if (!this.OOB(tipRect))
      return;
    c = cl.bl;
    this.tooltip.style.top = `${c.y}px`;
    this.tooltip.style.right = `${window.innerWidth - c.x}px`;
    this.tooltip.style.bottom = "auto";
    this.tooltip.style.left = "auto";
    tipRect = this.tooltip.getBoundingClientRect();
    if (!this.OOB(tipRect))
      return;
    c = cl.tl;
    this.tooltip.style.bottom = `${window.innerHeight - c.y}px`;
    this.tooltip.style.right = `${window.innerWidth - c.x}px`;
    this.tooltip.style.top = "auto";
    this.tooltip.style.left = "auto";
    tipRect = this.tooltip.getBoundingClientRect();
    if (!this.OOB(tipRect))
      return;
    throw new Error("Couldn't position this.tooltip within bounds on any of 4 range corners");
  };
  Tooltip.prototype.hideToolTip = function() {
    this.tooltip.style.visibility = "hidden";
  };
  var tooltip_default = Tooltip;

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
  function Selector(controller) {
    this.controller = controller;
  }
  Selector.prototype.init = async function() {
    this.translator = new translator_default;
    await this.translator.init();
    this.toolTip = new tooltip_default;
  };
  Selector.prototype.withinRect = function(x, y, rect) {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  };
  Selector.prototype.selectRange = function(r) {
    const selection = r.startContainer.ownerDocument.getSelection();
    selection.removeAllRanges();
    r.startContainer.ownerDocument.documentElement.style.setProperty("--selection-bg-color", "yellow", "important");
    selection.addRange(r);
    this.selectedRange = r;
  };
  Selector.prototype.unSelectRange = function() {
    if (this.selectedRange == null)
      return;
    const selection = this.selectedRange.startContainer.ownerDocument.getSelection();
    if (selection)
      selection.removeAllRanges();
    this.selectedRange.startContainer.ownerDocument.documentElement.style.setProperty("--selection-bg-color", "#ACCEF7");
    this.selectedRange = null;
  };
  Selector.prototype.unSelectTarget = function() {
    this.unSelectRange();
    this.toolTip.hideToolTip();
  };
  Selector.prototype.currentRange = function() {
    return this.selectedRange;
  };
  Selector.prototype.currentText = function() {
    return this.selectedRange.toString();
  };
  Selector.prototype.wordUnderPoint = function(el, x, y) {
    let r = this.getWordRangeUnderPoint(el, x, y);
    if (r == null)
      return null;
    return r.toString();
  };
  Selector.prototype.sentenceUnderPoint = function(el, x, y) {
    let r = this.getSentenceRangeUnderPoint(el, x, y);
    if (r == null)
      return null;
    return r.toString();
  };
  Selector.prototype.getTextNodeUnderPoint = function(n, x, y) {
    if (n.nodeType == Node.TEXT_NODE) {
      return n;
    }
    let r = document.createRange();
    for (let i = 0;i < n.childNodes.length; i++) {
      let c = n.childNodes[i];
      r.selectNode(c);
      if (this.withinRect(x, y, r.getBoundingClientRect())) {
        return this.getTextNodeUnderPoint(c, x, y);
      }
    }
    return null;
  };
  Selector.prototype.getCharRangeUnderPoint = function(el, x, y) {
    let t = this.getTextNodeUnderPoint(el, x, y);
    if (t == null)
      return null;
    let r = document.createRange();
    r.selectNodeContents(t);
    let n = r.endOffset;
    for (let i = 0;i < n; i++) {
      r.setStart(r.startContainer, i);
      r.setEnd(r.startContainer, i + 1);
      if (this.withinRect(x, y, r.getBoundingClientRect())) {
        return r;
      }
    }
    return null;
  };
  Selector.prototype.getWordRangeUnderPoint = function(el, x, y) {
    let r = this.getCharRangeUnderPoint(el, x, y);
    if (r == null)
      return null;
    let s = r.startContainer.nodeValue, i = r.startOffset, j = r.endOffset;
    if (!this.translator.isArabicChar(s[i]))
      return null;
    while (i > 0 && this.translator.isArabicChar(s[i - 1]))
      i--;
    while (j < s.length && this.translator.isArabicChar(s[j]))
      j++;
    r.setStart(r.startContainer, i);
    r.setEnd(r.startContainer, j);
    return r;
  };
  Selector.prototype.getSentenceRangeUnderPoint = function(el, x, y) {
    let r = this.getCharRangeUnderPoint(el, x, y);
    if (r == null)
      return null;
    let s = r.startContainer.nodeValue, i = r.startOffset, j = r.endOffset;
    let endPunc = [".", "!", "؟"];
    while (i > 0 && !endPunc.includes(s[i - 1]))
      i--;
    while (j < s.length - 1 && !endPunc.includes(s[j]))
      j++;
    j++;
    r.setStart(r.startContainer, i);
    r.setEnd(r.startContainer, j);
    return r;
  };
  Selector.prototype.getPhraseRangeUnderPoint = function(el, x, y) {
    let r = this.getCharRangeUnderPoint(el, x, y);
    if (r == null)
      return null;
    let s = r.startContainer.nodeValue, i = r.startOffset, j = r.endOffset;
    let endPunc = [".", "!", "؟", ":", "،", ",", "—", "؛"];
    while (i > 0 && !endPunc.includes(s[i - 1]))
      i--;
    while (j < s.length && !endPunc.includes(s[j]))
      j++;
    r.setStart(r.startContainer, i);
    r.setEnd(r.startContainer, j);
    return r;
  };
  Selector.prototype.getTargetRange = function(el, x, y) {
    switch (this.controller.mode) {
      case Mode.WORD:
        return this.getWordRangeUnderPoint(el, x, y);
      case Mode.PHRASE:
        return this.getPhraseRangeUnderPoint(el, x, y);
      case Mode.SENTENCE:
        return this.getSentenceRangeUnderPoint(el, x, y);
    }
  };
  Selector.prototype.checkTargetLanguage = function() {
    let s = this.targetRange.toString();
    return s.split("").some((c) => this.translator.isArabicChar(c));
  };
  Selector.prototype.translateWord = async function(s) {
    let transList = this.translator.translateArabicWord(s);
    if (transList.length > 0)
      return { transType: TransType.TRANSLIST, transContent: transList };
    let transWord = await this.translator.gTranslateWord(s);
    return { transType: TransType.TEXT, transContent: transWord };
  };
  Selector.prototype.translateTarget = async function() {
    let s = this.targetRange.toString();
    let transContent = "";
    let transType;
    switch (this.controller.mode) {
      case Mode.WORD:
        return this.translateWord(s);
        break;
      case Mode.PHRASE:
        transContent = await this.translator.translateArabicPhrase(s);
        transType = TransType.TEXT;
        return { transType, transContent };
      case Mode.SENTENCE:
        transContent = await this.translator.translateArabicSentence(s);
        transType = TransType.TEXT;
        return { transType, transContent };
    }
  };
  Selector.prototype.displayTranslation = function(el, transData) {
    let { transType, transContent } = transData;
    switch (transType) {
      case TransType.TEXT:
        this.toolTip.displayTextTooltip(el, this.selectedRange.getClientRects(), transContent);
        return;
      case TransType.TRANSLIST:
        this.toolTip.displayTransListTooltip(el, this.selectedRange.getClientRects(), transContent);
        return;
    }
  };
  Selector.prototype.selectTargetAndPopupTranslate = async function(el, x, y) {
    this.targetRange = this.getTargetRange(el, x, y);
    if (this.targetRange == null)
      return;
    if (this.checkTargetLanguage() == false)
      return;
    this.selectRange(this.targetRange);
    let transData = await this.translateTarget();
    this.displayTranslation(el, transData);
  };
  var selector_default = Selector;

  // src/content.js
  var Mode2 = {
    WORD: 0,
    PHRASE: 1,
    SENTENCE: 2
  };
  var TransType2 = {
    TEXT: 0,
    TRANSLIST: 1
  };
  function InputManager() {}
  InputManager.prototype.init = async function() {
    console.log("Start Import");
    console.log("contentscript test");
    this.mode = Mode2.WORD;
    this.translator = new translator_default;
    await this.translator.init();
    this.selector = new selector_default(this);
    await this.selector.init();
    this.anki = new anki_default(this);
    await this.anki.init();
    if (location.href.includes("youtube")) {
      console.log("Init VidSub");
      this.vidSub = new subtitle_default(location.href);
      const observer = new MutationObserver((mutations, obs) => {
        const videoElement = document.querySelector("video");
        if (videoElement) {
          this.vidSub.init();
          obs.disconnect();
        }
      });
      observer.observe(document, { childList: true, subtree: true });
    }
    this.toolTip = new tooltip_default;
    document.addEventListener("mouseover", this.onMouseOver.bind(this));
    document.addEventListener("mousemove", this.onMouseMove.bind(this));
    document.addEventListener("keydown", this.onKeyDown.bind(this));
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg === "toggleExtension") {
        console.log("success");
        this.isEnabled = !this.isEnabled;
      }
    });
  };
  InputManager.prototype.onMouseOver = function(e) {
    if (e.target.tagName == "IFRAME") {
      if (!("listenersSet" in e.target.dataset)) {
        e.target.contentWindow.document.addEventListener("mouseover", this.onMouseOver.bind(this));
        e.target.contentWindow.document.addEventListener("mousemove", this.onMouseMove.bind(this));
        e.target.contentWindow.document.addEventListener("keydown", this.onKeyDown.bind(this));
        e.target.dataset.listenersSet = "true";
      }
    }
  };
  InputManager.prototype.onMouseMove = function(e) {
    this.lastMouseMoveEvent = e;
    let { clientX: x, clientY: y } = e;
    if (this.selector.currentRange() && this.withinRange(x, y, this.selector.currentRange()))
      return;
    if (this.selector.currentRange() && !this.withinRange(x, y, this.selector.currentRange()))
      this.selector.unSelectTarget();
    clearTimeout(this.mouseStillTimeout);
    if (!(e.buttons & 1))
      this.mouseStillTimeout = setTimeout(this.onMouseStill.bind(this), 100, e);
  };
  InputManager.prototype.onMouseStill = function(e) {
    this.selector.selectTargetAndPopupTranslate(e.target, e.clientX, e.clientY);
  };
  InputManager.prototype.onKeyDown = async function(e) {
    if (e.metaKey || e.repeat)
      return;
    let m_e = this.lastMouseMoveEvent;
    switch (e.key) {
      case "a":
        let curWord = this.selector.wordUnderPoint(m_e.target, m_e.clientX, m_e.clientY);
        let curSentence = this.selector.sentenceUnderPoint(m_e.target, m_e.clientX, m_e.clientY);
        await this.anki.addNote(curWord, curSentence);
        this.toolTip.appendHTML("<p>Anki Card Created!</p>");
        break;
      case "y": {
        let curWord2 = this.selector.wordUnderPoint(m_e.target, m_e.clientX, m_e.clientY);
        let curSentence2 = this.selector.sentenceUnderPoint(m_e.target, m_e.clientX, m_e.clientY);
        let video = document.querySelector(".video-stream");
        let canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        let ctx = canvas.getContext("2d");
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        let imageURL = canvas.toDataURL("image/png");
        imageURL = imageURL.slice(22);
        await this.anki.addNote(curWord2, curSentence2, imageURL);
        this.toolTip.appendHTML("<p>Anki Card Created!</p>");
      }
      case "w":
        if (this.mode == Mode2.WORD)
          return;
        else
          this.mode = Mode2.WORD;
        this.selector.unSelectTarget();
        this.selector.selectTargetAndPopupTranslate(m_e.target, m_e.clientX, m_e.clientY);
        break;
      case "c":
        if (this.mode == Mode2.PHRASE)
          this.mode = Mode2.WORD;
        else
          this.mode = Mode2.PHRASE;
        this.selector.unSelectTarget();
        this.selector.selectTargetAndPopupTranslate(m_e.target, m_e.clientX, m_e.clientY);
        break;
      case "s":
        if (this.mode == Mode2.SENTENCE)
          this.mode = Mode2.WORD;
        else
          this.mode = Mode2.SENTENCE;
        this.selector.unSelectTarget();
        this.selector.selectTargetAndPopupTranslate(m_e.target, m_e.clientX, m_e.clientY);
        break;
      case "g": {
        if (this.mode != Mode2.WORD)
          return;
        let el = m_e.target;
        let x = m_e.x;
        let y = m_e.y;
        this.targetRange = this.selector.getTargetRange(el, x, y);
        if (this.targetRange == null)
          return;
        if (this.selector.checkTargetLanguage() == false)
          return;
        let s = this.selector.targetRange.toString();
        let transWord = await this.translator.gTranslateWord(s);
        let transData = { transType: TransType2.TEXT, transContent: transWord };
        this.selector.displayTranslation(el, transData);
        break;
      }
      case "v":
        this.voiceCurrentSelection();
        break;
      case "b": {
        this.voiceCurrentSelectionAzure();
        break;
      }
    }
  };
  InputManager.prototype.withinRect = function(x, y, rect) {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  };
  InputManager.prototype.withinRange = function(x, y, range) {
    for (let r of range.getClientRects()) {
      if (this.withinRect(x, y, r))
        return true;
    }
    return false;
  };
  InputManager.prototype.voiceCurrentSelection = async function() {
    if (this.selector.currentRange() == null)
      return;
    let s = this.selector.currentText();
    let excludeChars = ["«", "»", '"'];
    s = s.replace(new RegExp(excludeChars.join("|"), "g"), "");
    if (this.mode != Mode2.WORD) {
      let harakatUni = this.translator.detransliterate(this.translator.harakat.join(""));
      let phraseEndPunc = [".", "!", "؟", ":", "،", ",", "—"];
      for (let i = 0;i < s.length; i++) {
        if (i == s.length - 1 || phraseEndPunc.includes(s[i + 1])) {
          if (harakatUni.includes(s[i])) {
            s = s.slice(0, i) + this.translator.detransliterate("o") + s.slice(i + 1);
          }
        }
      }
    }
    console.log(`sending
`);
    const res = await new Promise((resolve) => {
      chrome.runtime.sendMessage({
        contentScriptQuery: "tts",
        text: s
      }, (response) => {
        resolve(response);
      });
    });
    if (res && res.ok && res.audioDataUrl) {
      const audio = new Audio(res.audioDataUrl);
      audio.playbackRate = res.playbackRate || 1.1;
      await audio.play().catch(() => {});
    }
  };
  InputManager.prototype.voiceCurrentSelectionAzure = async function() {
    if (this.selector.currentRange() == null)
      return;
    let s = this.selector.currentText();
    let excludeChars = ["«", "»", '"'];
    s = s.replace(new RegExp(excludeChars.join("|"), "g"), "");
    if (this.mode != Mode2.WORD) {
      let harakatUni = this.translator.detransliterate(this.translator.harakat.join(""));
      let phraseEndPunc = [".", "!", "؟", ":", "،", ",", "—"];
      for (let i = 0;i < s.length; i++) {
        if (i == s.length - 1 || phraseEndPunc.includes(s[i + 1])) {
          if (harakatUni.includes(s[i])) {
            s = s.slice(0, i) + this.translator.detransliterate("o") + s.slice(i + 1);
          }
        }
      }
    }
    console.log(`sending
`);
    const res = await new Promise((resolve) => {
      chrome.runtime.sendMessage({
        contentScriptQuery: "tts_azure",
        text: s
      }, (response) => {
        resolve(response);
      });
    });
    if (res && res.ok && res.audioDataUrl) {
      const audio = new Audio(res.audioDataUrl);
      audio.playbackRate = res.playbackRate || 1;
      await audio.play().catch(() => {});
    }
  };
  var inputManager = new InputManager;
  inputManager.init();
})();
