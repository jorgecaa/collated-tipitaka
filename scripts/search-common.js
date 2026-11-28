"use strict";
import { PT } from "./settings.js";
import { append, create, on } from "./dom.js";
import titleIndexUrl from "../data/title-search-index.json?url";
import titleIndexSummary from "virtual:title-index-summary";

// The title index: [id, name, type, parents, file, line] for every title of the corpus (8 MB).
// What the reader needs at startup comes in the bundle, computed from it when the reader is built
// (virtual:title-index-summary, tools/title-index): the files with headings and the top collections.
// The whole index is downloaded the first time it is needed (the headings of a file in the tree,
// the names of the search hits). Its URL carries a hash of its content, so the
// browser keeps it in its HTTP cache until it changes.
class TitleIndex {
    constructor(url, summary) {
        this.url = url;
        this.data = [];
        this.fileToTSI = new Map(); // file → its own title entry (names the search hits)
        this.topParentsInfo = summary.topParents; // [id, name] of the top collections
        this.branchFiles = new Set(summary.branches); // files with headings
        this.loading = null;
        // the index used to be kept compressed in localStorage: free that space
        try {
            localStorage.removeItem('title-index');
            localStorage.removeItem('version_title-index');
        } catch (e) { /* storage not available */ }
    }
    // the promise of the whole index; downloaded once, tried again after a failure
    load() {
        if (!this.loading) {
            this.loading = fetch(this.url).then(resp => {
                if (!resp.ok) throw new Error(`title index: HTTP ${resp.status}`);
                return resp.json();
            }).then(data => {
                this.data = data;
                data.forEach(entry => { // the first 'cha' entry of each file is its own title
                    if (!this.fileToTSI.has(entry[TSE.file]) && entry[TSE.type] == 'cha') {
                        this.fileToTSI.set(entry[TSE.file], entry[TSE.id]);
                    }
                });
                return this;
            }).catch(err => {
                this.loading = null;
                throw err;
            });
        }
        return this.loading;
    }
}

export class SearchFilter {
    constructor(root, topParentsInfo, defaultFilter, cbObj) {
        this.root = root;
        this.topParentsInfo = topParentsInfo;
        this.cbObj = cbObj;
        this.filter = new Set(defaultFilter);
        this.render();
        this.registerChanges();
    }
    render() {
        this.topParentsInfo.forEach(([id, name]) => {
            const box = create('input', { type: 'checkbox', value: id });
            box.checked = this.filter.has(id);
            append(this.root, create('label', { class: 'sf-check' }, box, PT(name)));
        });
    }
    registerChanges() {
        on(this.root, 'change', 'input[type=checkbox]', (e, box) => {
            const id = Number(box.value);
            if (box.checked) this.filter.add(id);
            else this.filter.delete(id);
            this.cbObj.filterChanged(Array.from(this.filter));
        });
    }
}

// 10 top parents file names start with this regex - add ^ to the front
export const fileNameFilter = ['1', 'abcde', '2', '3', 'fghij', '4', '5', 'klmno', '6', 'pqrstuvwxy'];

// search index fields - copied from the title-search-index.json
export const TSE = Object.freeze({
    id: 0,
    name: 1,
    type: 2,
    parents: 3,
    file: 4,
    lineInd: 5,
});

export const titleStorage = new TitleIndex(titleIndexUrl, titleIndexSummary);
