function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
}

const subscriptionKey = 'be18db73754841b1a57106172cc0e30d';
const serviceRegion = 'eastus';
const ttsEndpoint = `https://${serviceRegion}.tts.speech.microsoft.com/cognitiveservices/v1`;

function textToSpeechAzure(text) {
    const body = `<speak version='1.0' xml:lang='ar-SA'><voice xml:lang='ar-SA' xml:gender='Male' name='ar-SA-HamedNeural'>
                        <prosody rate='0.9'>
                            ${text}
                        </prosody></voice></speak>`;

    return fetch(ttsEndpoint, {
        method: 'POST',
        headers: {
            'Ocp-Apim-Subscription-Key': subscriptionKey,
            'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': 'audio-16khz-64kbitrate-mono-mp3'
        },
        body
    }).then((response) => {
        if (!response.ok) throw new Error(`Azure TTS HTTP ${response.status}`);
        return response.arrayBuffer();
    });
}

function updateActionIcon(enabled) {
    const path = enabled
        ? { 16: 'img/translation_16.png', 48: 'img/translation_48.png', 128: 'img/translation_128.png' }
        : { 16: 'img/translation_off_16.png' };
    chrome.action.setIcon({ path }).catch(() => {});
}

chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings?.newValue) {
        updateActionIcon(changes.settings.newValue.enabled !== false);
    }
});

chrome.runtime.onStartup.addListener(() => {
    chrome.storage.local.get('settings', ({ settings }) => {
        updateActionIcon(settings?.enabled !== false);
    });
});

chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
    (async () => {
        try {
            if (req.contentScriptQuery === 'gtranslate') {
                const response = await fetch(req.url, { method: 'GET' });
                if (!response.ok) {
                    sendResponse({ ok: false, status: response.status });
                    return;
                }
                const body = await response.json();
                sendResponse({ ok: true, body });
                return;
            }

            if (req.contentScriptQuery === 'tts') {
                const params = new URLSearchParams({
                    client: 'tw-ob',
                    ie: 'UTF-8',
                    tl: 'ar',
                    q: req.text
                });
                const url = `https://translate.google.com/translate_tts?${params.toString()}`;
                const response = await fetch(url, { method: 'GET' });
                if (!response.ok) {
                    sendResponse({ ok: false, status: response.status });
                    return;
                }
                const audioBuf = await response.arrayBuffer();
                const audioDataUrl = `data:audio/mpeg;base64,${arrayBufferToBase64(audioBuf)}`;
                sendResponse({ ok: true, audioDataUrl, playbackRate: 1.1 });
                return;
            }

            if (req.contentScriptQuery === 'tts_azure') {
                const buffer = await textToSpeechAzure(req.text);
                const audioDataUrl = `data:audio/mpeg;base64,${arrayBufferToBase64(buffer)}`;
                sendResponse({ ok: true, audioDataUrl, playbackRate: 1.0 });
                return;
            }

            sendResponse({ ok: false, error: 'Unknown query' });
        } catch (err) {
            sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
        }
    })();

    return true;
});

// Optional dev hot-reload: when `bun run dev:ext` is running on 127.0.0.1:3850, reload on rebuild
let lastDevVersion = null;
setInterval(async () => {
    try {
        const res = await fetch('http://127.0.0.1:3850', { signal: AbortSignal.timeout(500) });
        if (!res.ok) return;
        const { version } = await res.json();
        if (version && lastDevVersion !== null && version !== lastDevVersion) {
            chrome.runtime.reload();
        }
        if (version) lastDevVersion = version;
    } catch {
        // Dev watcher not running — ignore silently
    }
}, 2000);
