export class Tooltip {
    constructor(doc = document) {
        this.doc = doc;
        this.tooltip = this.doc.createElement('span');
        this.tooltip.id = 'transToolTip';
        this.tooltip.style.cssText = 'visibility: hidden; position: fixed; z-index: 2147483647;';
        this.doc.body.appendChild(this.tooltip);
    }

    displayTransListTooltip(el, selectRangeList, transList) {
        this.tooltip.innerHTML = this.createTransPopupHTML(transList);
        this.positionTooltip(el, selectRangeList);
        this.tooltip.style.visibility = 'visible';
    }

    displayTextTooltip(el, selectRangeList, text) {
        this.tooltip.innerHTML = this.createTextPopupHTML(text);
        this.positionTooltip(el, selectRangeList);
        this.tooltip.style.visibility = 'visible';
    }

    createTransPopupHTML(transList) {
        if (!transList || transList.length === 0) {
            return "<table class='tooltip-table'><tr><td>No definition found</td></tr></table>";
        }
        const rows = transList
            .map(
                (t) =>
                    `<tr><td class='arabic-text'>${escapeHtml(t.word)}</td><td>${escapeHtml(t.def)}</td><td class='arabic-text'>${escapeHtml(t.root)}</td></tr>`,
            )
            .join('');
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
        if (!rangeList || rangeList.length === 0) return;

        const rT = rangeList[0];
        const rB = rangeList[rangeList.length - 1];
        const corners = {
            tr: { x: rT.right, y: rT.top },
            tl: { x: rT.left, y: rT.top },
            br: { x: rB.right, y: rB.bottom },
            bl: { x: rB.left, y: rB.bottom },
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
            () => this._place({ bottom: window.innerHeight - corners.tl.y, right: window.innerWidth - corners.tl.x }),
        ];

        for (const apply of placements) {
            apply();
            if (!this.isOutOfBounds(this.tooltip.getBoundingClientRect())) return;
        }

        // Graceful viewport clamp if tooltip is wider/taller than any corner
        const rect = this.tooltip.getBoundingClientRect();
        const clampedLeft = Math.max(4, Math.min(corners.br.x, window.innerWidth - rect.width - 4));
        const clampedTop = Math.max(4, Math.min(corners.br.y, window.innerHeight - rect.height - 4));
        this._place({ top: clampedTop, left: clampedLeft });
    }

    _place({ top = null, right = null, bottom = null, left = null }) {
        this.tooltip.style.top = top === null ? 'auto' : `${top}px`;
        this.tooltip.style.right = right === null ? 'auto' : `${right}px`;
        this.tooltip.style.bottom = bottom === null ? 'auto' : `${bottom}px`;
        this.tooltip.style.left = left === null ? 'auto' : `${left}px`;
    }

    hideToolTip() {
        this.tooltip.style.visibility = 'hidden';
    }
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export default Tooltip;
