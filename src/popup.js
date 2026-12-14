const DEFAULTS = {
    enabled: true,
    mode: 0,
    transMode: 1,
    ttsProvider: 'tts',
};

const enabledToggle = document.getElementById('enabledToggle');
const modeButtons = [...document.querySelectorAll('#modeGroup button')];
const transModeButtons = [...document.querySelectorAll('#transModeGroup button')];
const ttsButtons = [...document.querySelectorAll('#ttsGroup button')];

function render(settings) {
    enabledToggle.checked = Boolean(settings.enabled);
    modeButtons.forEach((b) => b.classList.toggle('active', Number(b.dataset.mode) === settings.mode));
    transModeButtons.forEach((b) =>
        b.classList.toggle('active', Number(b.dataset.transMode) === settings.transMode),
    );
    ttsButtons.forEach((b) => b.classList.toggle('active', b.dataset.tts === settings.ttsProvider));
}

async function save(patch) {
    const stored = await chrome.storage.local.get('settings');
    const next = { ...DEFAULTS, ...(stored.settings || {}), ...patch };
    await chrome.storage.local.set({ settings: next });
    render(next);
}

chrome.storage.local.get('settings', ({ settings }) => {
    render({ ...DEFAULTS, ...(settings || {}) });
});

enabledToggle.addEventListener('change', () => void save({ enabled: enabledToggle.checked }));
modeButtons.forEach((b) => b.addEventListener('click', () => void save({ mode: Number(b.dataset.mode) })));
transModeButtons.forEach((b) =>
    b.addEventListener('click', () => void save({ transMode: Number(b.dataset.transMode) })),
);
ttsButtons.forEach((b) => b.addEventListener('click', () => void save({ ttsProvider: b.dataset.tts })));
