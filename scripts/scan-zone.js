// The printed area of a scanned page, to show it without its blank margins: the rules of
// scans/zones.py, which measures the Sixth Council pages beforehand, applied in the browser to the
// pages that have no such list (edition-scan.js). The image is only measured, never changed.
const DARK = 128;        // below this grey, ink; the watermarks of the Thai and Google scans are lighter
const SPECK = 2.5e-5;    // maximum area of a speck, as a fraction of the sheet
const EDGE = 0.005;      // a mark closer than this to the image edge belongs to the scan
const MARGIN = 0.015;    // safety margin on each side
const MINIMUM = 0.05;    // if the ink covers less than this of the sheet, the page is not cropped

// ink(x, y): whether that pixel is dark. Returns [x0, y0, x1, y1] in fractions of the sheet, or null
// for an almost blank page, shown whole. The connected strokes are found by rows: each run of ink
// joins the runs it touches in the row above (8 neighbours).
export function inkZone(ink, w, h) {
    const parent = [], area = [], left = [], top = [], right = [], bottom = [];
    const root = i => {
        while (parent[i] !== i) i = parent[i] = parent[parent[i]];
        return i;
    };
    const join = (i, j) => {
        const a = root(i), b = root(j);
        if (a === b) return;
        parent[b] = a;
        area[a] += area[b];
        left[a] = Math.min(left[a], left[b]);
        top[a] = Math.min(top[a], top[b]);
        right[a] = Math.max(right[a], right[b]);
        bottom[a] = Math.max(bottom[a], bottom[b]);
    };
    let above = [];      // the runs of the row above: [first x, end x, stroke]
    for (let y = 0; y < h; y++) {
        const row = [];
        let k = 0;
        for (let x = 0; x < w; x++) {
            if (!ink(x, y)) continue;
            const start = x;
            while (x < w && ink(x, y)) x++;
            const id = parent.length;
            parent.push(id); area.push(x - start);
            left.push(start); top.push(y); right.push(x); bottom.push(y + 1);
            while (k < above.length && above[k][1] < start) k++;
            for (let j = k; j < above.length && above[j][0] <= x; j++) join(above[j][2], id);
            row.push([start, x, id]);
        }
        above = row;
    }
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let i = 0; i < parent.length; i++) {
        if (parent[i] !== i || area[i] <= SPECK * w * h) continue;
        if (left[i] <= EDGE * w || top[i] <= EDGE * h || right[i] >= w - EDGE * w || bottom[i] >= h - EDGE * h) continue;
        x0 = Math.min(x0, left[i]); y0 = Math.min(y0, top[i]);
        x1 = Math.max(x1, right[i]); y1 = Math.max(y1, bottom[i]);
    }
    if (x1 <= x0 || (x1 - x0) * (y1 - y0) < MINIMUM * w * h) return null;
    return [Math.max(0, x0 / w - MARGIN), Math.max(0, y0 / h - MARGIN),
        Math.min(1, x1 / w + MARGIN), Math.min(1, y1 / h + MARGIN)];
}

// the printed area of a loaded image of this site; null (the whole page) where it can not be read
export function imageZone(image) {
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h) return null;
    try {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const context = canvas.getContext('2d');
        context.fillStyle = 'white';       // under a transparent page
        context.fillRect(0, 0, w, h);
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, w, h);
        return inkZone((x, y) => {
            const i = (y * w + x) * 4;
            return data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114 < DARK;
        }, w, h);
    } catch (e) {
        return null;
    }
}
