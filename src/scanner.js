export class Scanner {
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
        if (this.isAtEnd()) throw new Error('Attempt to advance past end');
        this.cur++;
    }

    advanceN(n) {
        for (let i = 0; i < n && !this.isAtEnd(); i++) this.advance();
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
            if (ch === '.') {
                this.advance();
                if (this.isAtEnd() || this.match('..')) continue;
                if (this.firstMidPeriodChunk === -1) {
                    this.firstMidPeriodChunk = this.chunks.length;
                }
            } else if (ch === ',') {
                this.advance();
                const chunk = this.consumeChunk();
                this.match(' and');
                return chunk;
            } else if ((ch === 'a' || ch === 'A') && this.peekPrev() === ' ' && this.peekSlice(3).toLowerCase() === 'and') {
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
            if (ch === '،') {
                this.advance();
                const chunk = this.consumeChunk();
                this.match(' و');
                return chunk;
            }
            if (ch === 'و' && this.peekPrev() === ' ') {
                return this.consumeChunk();
            }
            this.advance();
        }
        return this.consumeChunk();
    }

    scanChunks() {
        while (!this.isAtEnd()) {
            if (this.isArabic) this.scanChunkArabic();
            else this.scanChunkEnglish();
        }
        return this.chunks;
    }
}

export default Scanner;
