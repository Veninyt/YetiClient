// YetiClient. Copyright (c) 2026 Venin, all rights reserved. What you may do with this is in LICENSE.
// Shrinks and scrambles a built file: short names, no comments, and the texts packed into one table
// at the top. Nothing in here changes how the code runs, only how it reads.
'use strict';
const acorn = require('acorn'), { minify } = require('terser');

// texts stay where they are when moving them would slow something down or change its meaning
const keep = (n, up, key) => {
    if (up.type === 'ExpressionStatement') return true;   // 'use strict'
    if ((up.type === 'Property' || up.type === 'PropertyDefinition' || up.type === 'MethodDefinition') && key === 'key') return true;
    if (up.type === 'MemberExpression' || up.type === 'SwitchCase') return true;
    if (up.type === 'BinaryExpression') return true;      // typeof x === 'function' and friends run every frame
    return n.value.length < 3 || n.value.length > 20000;  // the big ones are pictures and animations
};

function hideTexts(src) {
    const table = new Map(), edits = [];
    const put = s => { if (!table.has(s)) table.set(s, table.size); return table.get(s); };
    const walk = (n, up, key) => {
        if (n.type === 'Literal' && typeof n.value === 'string') { if (!keep(n, up, key)) edits.push([n.start, n.end, `(__T[${put(n.value)}])`]); return; }
        if (n.type === 'TaggedTemplateExpression') { walk(n.tag, n, 'tag'); return; }
        if (n.type === 'TemplateLiteral') {
            for (const q of n.quasis) if (q.value.cooked.length > 3) edits.push([q.start, q.end, '${__T[' + put(q.value.cooked) + ']}']);
            for (const e of n.expressions) walk(e, n, 'expressions');
            return;
        }
        for (const k in n) {
            const v = n[k]; if (!v || typeof v !== 'object' || v instanceof RegExp) continue;
            if (Array.isArray(v)) { for (const c of v) if (c && c.type) walk(c, n, k); }
            else if (v.type) walk(v, n, k);
        }
    };
    walk(acorn.parse(src, { ecmaVersion: 'latest' }), {}, '');
    edits.sort((a, b) => a[0] - b[0]);
    let out = '', at = 0;
    for (const [a, b, to] of edits) { out += src.slice(at, a) + to; at = b; }
    out += src.slice(at);
    const bytes = Buffer.from(JSON.stringify([...table.keys()]));
    const seed = 17 + bytes.length % 200;
    for (let i = 0, k = seed; i < bytes.length; i++) { bytes[i] ^= k; k = (k * 5 + 113) & 255; }
    return { n: table.size, code: `(function () {
const __T = (() => { const b = Uint8Array.from(atob('${bytes.toString('base64')}'), c => c.charCodeAt(0)); for (let i = 0, k = ${seed}; i < b.length; i++) { b[i] ^= k; k = k * 5 + 113 & 255; } return JSON.parse(new TextDecoder().decode(b)); })();
${out}
})();` };
}

module.exports = async function (src, title) {
    const r = await minify(hideTexts(src).code, {
        ecma: 2020, toplevel: true,
        compress: { passes: 1, reduce_vars: true, inline: 1, drop_console: false },
        mangle: { toplevel: true },
        format: { comments: false, preamble: '// ' + title, ascii_only: true }
    });
    // Chrome refuses to load a script with characters like U+FFFF in it, without saying why
    if (/[^\t\n\r -~]/.test(r.code)) throw new Error('odd characters in ' + title);
    return r.code;
};
