"use strict";

// The books of the references of the VRI edition (scripts/reference-key.js), for the popup of the
// go-to box that says what each abbreviation stands for (scripts/reference-help.js): a reference of
// each book, as the index knows it (tests/reference-books.test.mjs), and the name of the book in
// Sinhala script, as the texts and the tree are.

export const REFERENCE_GROUPS = [
    ['විනයපිටක', [
        ['Vin I.1', 'විනයපිටක'],
    ]],
    ['සුත්තපිටක', [
        ['DN 2', 'දීඝනිකාය'],
        ['MN 10', 'මජ්ඣිමනිකාය'],
        ['SN 22.59', 'සංයුත්තනිකාය'],
        ['AN 3.65', 'අඞ්ගුත්තරනිකාය'],
    ]],
    ['ඛුද්දකනිකාය', [
        ['Khp 9', 'ඛුද්දකපාඨ'],
        ['Dhp 1-20', 'ධම්මපද'],
        ['Ud 1.1', 'උදාන'],
        ['Iti 1', 'ඉතිවුත්තක'],
        ['Snp 1.1', 'සුත්තනිපාත'],
        ['Vv 1', 'විමානවත්ථු'],
        ['Pv 1', 'පෙතවත්ථු'],
        ['Thag 1.1', 'ථෙරගාථා'],
        ['Thig 1.1', 'ථෙරීගාථා'],
        ['Tha-ap 1', 'ථෙරාපදාන'],
        ['Thī-ap 1', 'ථෙරීඅපදාන'],
        ['Bv 1', 'බුද්ධවංස'],
        ['Cp 1', 'චරියාපිටක'],
        ['Ja 1', 'ජාතක'],
        ['Nidd I 1', 'මහානිද්දෙස'],
        ['Nidd II 1', 'චූළනිද්දෙස'],
        ['Ps 1.1', 'පටිසම්භිදාමග්ග'],
        ['Nett 1', 'නෙත්තිප්පකරණ'],
        ['Peṭ 17.1', 'පෙටකොපදෙස'],
        ['Mil 1', 'මිලින්දපඤ්හ'],
    ]],
    ['අභිධම්මපිටක', [
        ['Dhs I.1', 'ධම්මසඞ්ගණී'],
        ['Vibh I.1', 'විභඞ්ග'],
        ['Dhātuk I.1', 'ධාතුකථා'],
        ['Kv I.1', 'කථාවත්ථු'],
        ['Yam I.1', 'යමක'],
        ['Paṭṭh I.1', 'පට්ඨාන'],
    ]],
];
// what the two numbers of a reference with a point are, by the names the edition gives them
export const REFERENCE_PARTS = [
    ['SN 22.59', ['සංයුත්ත', 22], ['සුත්ත', 59]],
    ['AN 3.65', ['නිපාත', 3], ['සුත්ත', 65]],
];
