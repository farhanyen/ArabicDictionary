import defaultReadFile from '../filereader.browser.js';

export class VideoSubtitle {
    constructor(yturl, readFile = defaultReadFile) {
        this.yturl = yturl;
        this.readFile = readFile;
        this.updateID = -1;
        this.timestamps = [];
        this.subDiv = null;
    }

    getVidTime() {
        return document.querySelector('video')?.currentTime ?? 0;
    }

    setVidTime(t) {
        const videoElem = document.querySelector('video');
        if (videoElem) videoElem.currentTime = t;
    }

    update() {
        if (!this.subDiv) return;
        const vidTime = this.getVidTime();
        for (const curStamp of this.timestamps) {
            if (vidTime < curStamp.end && vidTime >= curStamp.start) {
                this.subDiv.textContent = curStamp.subtext;
                this.subDiv.style.visibility = 'visible';
                return;
            }
        }
        this.subDiv.style.visibility = 'hidden';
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
        const mins = Math.floor((s % 3600) / 60);
        const secs = String(Math.floor(s % 60)).padStart(2, '0');
        if (hrs === 0) return `${mins}:${secs}`;
        return `${hrs}:${String(mins).padStart(2, '0')}:${secs}`;
    }

    addTimestamp(subDuration, subText) {
        const [startRaw, endRaw] = subDuration.split(' --> ');
        if (!startRaw || !endRaw) return;
        this.timestamps.push({
            id: this.timestamps.length,
            start: this.parseTime(startRaw),
            end: this.parseTime(endRaw),
            subtext: subText,
        });
    }

    async initTimestamps() {
        this.timestamps = [];
        const text = await this.readFile('./src/subtitle/ds_arabic.srt');
        const lines = text.replace(/\r\n/g, '\n').split('\n');
        for (let i = 0; i + 2 < lines.length; i += 4) {
            const subDuration = lines[i + 1];
            const subText = lines[i + 2];
            if (subDuration && subText) this.addTimestamp(subDuration, subText);
        }
    }

    appendDiv() {
        const moviePlayer = document.querySelector('#movie_player');
        if (moviePlayer) {
            moviePlayer.appendChild(this.subDiv);
        } else {
            setTimeout(() => this.appendDiv(), 1000);
        }
    }

    initDiv() {
        this.subDiv = document.createElement('div');
        this.subDiv.classList.add('vidSub');
        this.subDiv.textContent = 'Loading...';
        this.subDiv.addEventListener('click', () => {
            const curStamp = this.getTimeStampMatchingText(this.subDiv.textContent);
            if (curStamp) this.setVidTime(curStamp.start);
        });
        this.appendDiv();
    }

    async onNavigate() {
        this.yturl = location.href;
        clearInterval(this.updateID);
        if (this.subDiv) this.subDiv.textContent = 'Loading...';
        await this.initTimestamps();
        this.updateID = setInterval(() => this.update(), 500);
    }

    initTranscriptSidebar() {
        const sidebarParent = document.querySelector('#secondary');
        if (!sidebarParent) return;

        const sidebar = document.createElement('div');
        sidebar.id = 'transcriptBar';
        for (const sub of this.timestamps) {
            const timestampDiv = document.createElement('div');
            timestampDiv.classList.add('timestamp');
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
        document.addEventListener('yt-navigate-start', () => void this.onNavigate());
    }
}

export default VideoSubtitle;
