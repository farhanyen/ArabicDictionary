export class Anki {
    constructor(translator) {
        this.translator = translator;
    }

    async invoke(action, version, params = {}) {
        const response = await fetch('http://127.0.0.1:8765', {
            method: 'POST',
            body: JSON.stringify({ action, version, params }),
        });
        if (!response.ok) return null;
        return response.json();
    }

    async addNote(word, sentence, imgURL = null) {
        const sentenceTrans = await this.translator.gTranslateSentence(sentence);
        const transList = this.translator.translateArabicWord(word);
        const wordTrans = transList[0]?.def ?? (await this.translator.gTranslateWord(word));

        const makeTtsUrl = (q) =>
            `https://translate.google.com/translate_tts?${new URLSearchParams({
                client: 'tw-ob',
                ie: 'UTF-8',
                tl: 'ar',
                q,
            })}`;

        const noteParams = {
            note: {
                deckName: 'ArabicDict',
                modelName: imgURL ? 'TextVocabCardsImg' : 'TextVocabCards',
                fields: {
                    Word: word,
                    Sentence: sentence,
                    WordTrans: wordTrans,
                    SentenceTrans: sentenceTrans,
                },
                options: {
                    allowDuplicate: false,
                    duplicateScope: 'deck',
                    duplicateScopeOptions: {
                        deckName: 'Default',
                        checkChildren: false,
                        checkAllModels: false,
                    },
                },
                tags: ['ArabicDict'],
                audio: [
                    { url: makeTtsUrl(sentence), filename: `${sentence}.mp3`, fields: ['SentenceAudio'] },
                    { url: makeTtsUrl(word), filename: `${word}.mp3`, fields: ['WordAudio'] },
                ],
                ...(imgURL
                    ? { picture: [{ data: imgURL, filename: `${sentence}.png`, fields: ['Image'] }] }
                    : {}),
            },
        };

        return this.invoke('addNote', 6, noteParams);
    }
}

export default Anki;
