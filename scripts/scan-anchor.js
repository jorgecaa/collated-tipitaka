// Pure geometry for keeping a scan page aligned with the reading position within the page.

// How far the reading point (limit) is through a page bounded by startTop and endTop,
// in [0, 1]. Returns null when the page has no usable bounds or limit is outside them.
export function pageFraction(limit, startTop, endTop) {
    if (!Number.isFinite(limit) || !Number.isFinite(startTop) || !Number.isFinite(endTop)) return null;
    const span = endTop - startTop;
    if (span <= 0 || limit < startTop || limit > endTop) return null;
    return (limit - startTop) / span;
}

// Target scrollTop for the scan view so the line at `fraction` stays `lead` px below the top,
// clamped to the scrollable range. Returns 0 when the page fits inside the view.
export function anchorScrollTop(fraction, scrollHeight, clientHeight, lead = 0) {
    if (!Number.isFinite(fraction) || !Number.isFinite(scrollHeight) || !Number.isFinite(clientHeight)) return 0;
    const maxScroll = scrollHeight - clientHeight;
    if (maxScroll <= 0) return 0;
    const f = Math.min(1, Math.max(0, fraction));
    const offset = Number.isFinite(lead) ? lead : 0;
    return Math.min(maxScroll, Math.max(0, Math.round(f * scrollHeight - offset)));
}
