// The continuous reader follows the same order as the four branches of the desktop tree.
// A leaf's name depends on the last parent branch selected (not just the root group),
// notably where ṭīkā and anuṭīkā occur together.
export function corpusFileSequences(tree) {
    const next = new Map();
    const collect = (nodes, names, leafName, files) => {
        nodes.forEach(node => {
            if (node.c) {
                names.forEach(name => {
                    if (node[name]) collect(node.c, names, name, files);
                });
            } else if (node[`f${leafName}`]) {
                files.push({ id: node[`f${leafName}`], title: node[leafName] });
            }
        });
    };
    const groups = [
        [tree, ['m']], [tree, ['a']], [tree, ['t', 'ta']], [tree[3].c, ['e']],
    ];
    groups.forEach(([nodes, names]) => {
        const files = [];
        collect(nodes, names, '', files);
        files.forEach((file, i) => next.set(file.id, files[i + 1] || null));
    });
    return next;
}
