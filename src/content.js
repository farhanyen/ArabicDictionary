import Anki from './anki.js';
import Selector, { Mode, TransType } from './selector.js';
import VideoSubtitle from './subtitle/subtitle.js';
import Tooltip from './tooltip.js';
import Translator from './translator.js';

const PHRASE_END_PUNC = ['.', '!', '؟', ':', '،', ',', '—'];

export class InputManager {
    constructor() {
        this.mode = Mode.WORD;
        this.isEnabled = true;
        this.ttsProvider = 'tts';
        this.lastMouseMoveEvent = null;
        this.mouseStillTimeout = null;
    }

    applySettings(settings) {
        if (!settings) return;
        if (typeof settings.enabled === 'boolean') {
            this.isEnabled = settings.enabled;
            if (!this.isEnabled) this.selector?.unSelectTarget();
        }
        if (typeof settings.mode === 'number') this.mode = settings.mode;
        if (typeof settings.transMode === 'number' && this.translator) {
            this.translator.transMode = settings.transMode;
        }
        if (typeof settings.ttsProvider === 'string') this.ttsProvider = settings.ttsProvider;
    }

    async init() {
        // Single shared Translator + Tooltip instance across Selector and Anki
        this.translator = new Translator();
        await this.translator.init();

        this.toolTip = new Tooltip();
        this.selector = new Selector(this, this.translator, this.toolTip);
        this.anki = new Anki(this.translator);

        if (chrome.storage?.local) {
            chrome.storage.local.get('settings', ({ settings }) => this.applySettings(settings));
            chrome.storage.onChanged.addListener((changes, area) => {
                if (area === 'local' && changes.settings?.newValue) {
                    this.applySettings(changes.settings.newValue);
                }
            });
        }

        if (location.href.includes('youtube')) {
            this.vidSub = new VideoSubtitle(location.href);
            const observer = new MutationObserver((_mutations, obs) => {
                if (document.querySelector('video')) {
                    void this.vidSub.init();
                    obs.disconnect();
                }
            });
            observer.observe(document, { childList: true, subtree: true });
        }

        document.addEventListener('mouseover', (e) => this.onMouseOver(e));
        document.addEventListener('mousemove', (e) => this.onMouseMove(e));
        document.addEventListener('keydown', (e) => void this.onKeyDown(e));

        chrome.runtime.onMessage.addListener((msg) => {
            if (msg === 'toggleExtension') {
                this.isEnabled = !this.isEnabled;
                if (!this.isEnabled) this.selector.unSelectTarget();
            }
        });
    }

    onMouseOver(e) {
        if (e.target.tagName !== 'IFRAME' || 'listenersSet' in e.target.dataset) return;
        try {
            const doc = e.target.contentWindow.document;
            doc.addEventListener('mouseover', (ev) => this.onMouseOver(ev));
            doc.addEventListener('mousemove', (ev) => this.onMouseMove(ev));
            doc.addEventListener('keydown', (ev) => void this.onKeyDown(ev));
            e.target.dataset.listenersSet = 'true';
        } catch {
            // Cross-origin iframe — handled by all_frames content script
        }
    }

    onMouseMove(e) {
        if (!this.isEnabled) return;
        this.lastMouseMoveEvent = e;
        const { clientX: x, clientY: y } = e;
        const curRange = this.selector.currentRange();

        if (curRange && this.withinRange(x, y, curRange)) return;
        if (curRange) this.selector.unSelectTarget();

        clearTimeout(this.mouseStillTimeout);
        if (!(e.buttons & 1)) {
            this.mouseStillTimeout = setTimeout(() => {
                void this.selector.selectTargetAndPopupTranslate(e.target, e.clientX, e.clientY);
            }, 100);
        }
    }

    async onKeyDown(e) {
        if (!this.isEnabled || e.metaKey || e.repeat || !this.lastMouseMoveEvent) return;
        const m = this.lastMouseMoveEvent;

        switch (e.key) {
            case 'a': {
                const word = this.selector.wordUnderPoint(m.target, m.clientX, m.clientY);
                const sentence = this.selector.sentenceUnderPoint(m.target, m.clientX, m.clientY);
                if (!word || !sentence) return;
                await this.anki.addNote(word, sentence);
                this.toolTip.appendHTML('<p>Anki Card Created!</p>');
                break;
            }
            case 'y': {
                const word = this.selector.wordUnderPoint(m.target, m.clientX, m.clientY);
                const sentence = this.selector.sentenceUnderPoint(m.target, m.clientX, m.clientY);
                const video = document.querySelector('.video-stream');
                if (!word || !sentence || !video) return;
                const canvas = document.createElement('canvas');
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
                const imageURL = canvas.toDataURL('image/png').slice(22);
                await this.anki.addNote(word, sentence, imageURL);
                this.toolTip.appendHTML('<p>Anki Card Created!</p>');
                break;
            }
            case 'w':
                if (this.mode === Mode.WORD) return;
                this.mode = Mode.WORD;
                this.selector.unSelectTarget();
                await this.selector.selectTargetAndPopupTranslate(m.target, m.clientX, m.clientY);
                break;
            case 'c':
                this.mode = this.mode === Mode.PHRASE ? Mode.WORD : Mode.PHRASE;
                this.selector.unSelectTarget();
                await this.selector.selectTargetAndPopupTranslate(m.target, m.clientX, m.clientY);
                break;
            case 's':
                this.mode = this.mode === Mode.SENTENCE ? Mode.WORD : Mode.SENTENCE;
                this.selector.unSelectTarget();
                await this.selector.selectTargetAndPopupTranslate(m.target, m.clientX, m.clientY);
                break;
            case 'g': {
                if (this.mode !== Mode.WORD) return;
                const range = this.selector.getTargetRange(m.target, m.clientX, m.clientY);
                if (!range) return;
                this.selector.targetRange = range;
                if (!this.selector.checkTargetLanguage()) return;
                this.selector.selectRange(range);
                const transWord = await this.translator.gTranslateWord(range.toString());
                this.selector.displayTranslation(m.target, { transType: TransType.TEXT, transContent: transWord });
                break;
            }
            case 'v':
                await this.voiceCurrentSelection(this.ttsProvider);
                break;
            case 'b':
                await this.voiceCurrentSelection('tts_azure');
                break;
        }
    }

    withinRect(x, y, rect) {
        return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    }

    withinRange(x, y, range) {
        for (const r of range.getClientRects()) {
            if (this.withinRect(x, y, r)) return true;
        }
        return false;
    }

    prepareSpeechText(text) {
        let s = text.replace(/[«»"]/g, '');
        if (this.mode !== Mode.WORD) {
            const harakatUni = this.translator.detransliterate(this.translator.harakat.join(''));
            const sukun = this.translator.detransliterate('o');
            const chars = [...s];
            for (let i = 0; i < chars.length; i++) {
                if (i === chars.length - 1 || PHRASE_END_PUNC.includes(chars[i + 1])) {
                    if (harakatUni.includes(chars[i])) chars[i] = sukun;
                }
            }
            s = chars.join('');
        }
        return s;
    }

    async voiceCurrentSelection(query) {
        if (!this.selector.currentRange()) return;
        const text = this.prepareSpeechText(this.selector.currentText());
        const res = await new Promise((resolve) => {
            chrome.runtime.sendMessage({ contentScriptQuery: query, text }, resolve);
        });
        if (res?.ok && res.audioDataUrl) {
            const audio = new Audio(res.audioDataUrl);
            audio.playbackRate = res.playbackRate || 1.0;
            await audio.play().catch(() => {});
        }
    }
}

const inputManager = new InputManager();
void inputManager.init();
