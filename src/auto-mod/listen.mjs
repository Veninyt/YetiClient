/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// The voice chat auto mod of YetiClient. It runs in a worker in your own browser, next to the game, and nothing you
// say leaves it: this file has no way to send sound or text anywhere. All it ever answers is "that was a slur" or not.
//
// Moonshine (by Useful Sensors) turns a few seconds of speech into words, ONNX Runtime Web runs it. A word only counts if
//  - it is on the list below, as a whole word. Swearing isn't on it, slurs against groups of people are
//  - the model is really sure about it, and about the rest of the sentence
//  - none of the harmless words that sound like it (snickers, forgot, kite...) is anywhere near as likely
//  - it hears the same word again when it listens a second time to a slightly slower copy
// The answer is 0 for no, 1 for probably and 2 for certain. The client only counts a 1 if there is another one soon after.

const RATE = 16000, START = 1, END = 2;

// The list is scrambled so that nobody has to read it in here. hash('word') in the console shows if a word is on it.
export const hash = w => { let h = 0x811c9dc5; for (const c of 'yeti:' + w) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; return h.toString(36); };
const LIST = new Set('@@LIST@@'.split(' '));
// has an everyday meaning in front of these ("a ... in the armor")
const HOLE = new Set('@@HOLE@@'.split(' ')), AFTER = /^(in|of)$/, AROUND = /^armou?r$/;
// for every word on the list the harmless ones that sound like it, as numbers from words.txt
const RIVALS = {/* rivals */};
// All of these are natural logarithms: 0 is completely sure, -1 is one in 3, -5 is one in 150.
const PROBABLY = [-1, -1.2, 2.2], CERTAIN = [-0.6, -0.7, 2.5];   // how sure the first time, the second time, and how far ahead of the harmless words
const NEVER = -1.8, CLEAR = -0.45, RARE = -5;   // RARE: a few harmless words sound almost the same, but the model hardly ever writes them. For those a small chance is enough

const plain = w => w.toLowerCase().replace(/['’]s$/, '').replace(/[^a-z]/g, '');
export const listed = w => LIST.has(hash(plain(w))), rivals = w => (RIVALS[hash(plain(w))] || {}).near || [];

// 48 kHz (or whatever the microphone gives) down to 16 kHz, without the high sounds folding back into the speech
export function down(x, from) {
    if (from === RATE) return x;
    const step = from / RATE, half = Math.ceil(step * 8), cut = 0.92 / step, out = new Float32Array(Math.floor(x.length / step));
    const steps = 32, tab = [];
    for (let f = 0; f < steps; f++) {
        const row = new Float32Array(half * 2 + 1); let sum = 0;
        for (let i = -half; i <= half; i++) { const t = i - f / steps, a = Math.PI * t * cut; sum += row[i + half] = (a ? Math.sin(a) / a : 1) * (0.5 + 0.5 * Math.cos(Math.PI * t / (half + 1))); }
        for (let i = 0; i < row.length; i++) row[i] /= sum;
        tab.push(row);
    }
    for (let n = 0; n < out.length; n++) {
        const at = n * step, i0 = Math.floor(at), row = tab[Math.min(steps - 1, Math.round((at - i0) * steps))]; let v = 0;
        for (let i = 0; i < row.length; i++) { const k = i0 + i - half; if (k >= 0 && k < x.length) v += x[k] * row[i]; }
        out[n] = v;
    }
    return out;
}
// the second listen gets a copy that is 7% slower and starts a little later, so a lucky mix-up doesn't happen twice
export function slower(x) {
    const out = new Float32Array(Math.floor(x.length * 1.07) + 1600);
    for (let n = 1600; n < out.length; n++) { const at = (n - 1600) / 1.07, i = Math.floor(at), f = at - i; out[n] = (x[i] || 0) * (1 - f) + (x[i + 1] || 0) * f; }
    return out;
}

export async function make(ort, encoder, decoder, words) {
    const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    const enc = await ort.InferenceSession.create(encoder, o), dec = await ort.InferenceSession.create(decoder, o);
    const past = dec.inputNames.filter(n => n.startsWith('past')), V = words.split('\n');

    async function hear(x) {
        const e = (await enc.run({ input_values: new ort.Tensor('float32', x, [1, x.length]) })).last_hidden_state;
        const keep = {}; for (const n of past) keep[n] = new ort.Tensor('float32', new Float32Array(0), [1, 8, 0, 36]);
        const out = [], ids = [START]; let t = START, sum = 0, n = 0;
        for (const max = x.length / RATE * 6.5 + 4; n < max;) {
            const r = await dec.run({ input_ids: new ort.Tensor('int64', BigInt64Array.of(BigInt(t)), [1, 1]), encoder_hidden_states: e, use_cache_branch: new ort.Tensor('bool', [n > 0], [1]), ...keep });
            const l = r.logits.data; let top = 0, all = 0;
            for (let i = 1; i < l.length; i++) if (l[i] > l[top]) top = i;
            for (let i = 0; i < l.length; i++) all += Math.exp(l[i] - l[top]);
            for (const k of past) if (!n || k.includes('decoder')) keep[k] = r[k.replace('past_key_values', 'present')];
            t = top; if (t === END) break;
            const p = -Math.log(all), s = V[t] || ''; n++; sum += p;
            if (s[0] === ' ' || !out.length) out.push([s.trim(), p, ids.length]); else { const w = out[out.length - 1]; w[0] += s; if (/[a-z]/i.test(s)) w[1] += p; }   // how sure it is about the comma doesn't matter
            ids.push(t);
        }
        return { words: out, clear: n ? sum / n : -9, ids, e };
    }
    // Is one of the harmless words almost as likely in the same place? low: from where on that matters.
    // Words with the same beginning share the work, and whatever falls under low is out right away.
    const nothing = () => Object.fromEntries(past.map(n => [n, new ort.Tensor('float32', new Float32Array(0), [1, 8, 0, 36])]));
    async function step(e, ids, had) {
        const r = await dec.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]), encoder_hidden_states: e, use_cache_branch: new ort.Tensor('bool', [!!had], [1]), ...(had || nothing()) });
        const keep = {}; for (const k of past) keep[k] = had && !k.includes('decoder') ? had[k] : r[k.replace('past_key_values', 'present')];
        const size = r.logits.dims[2], l = r.logits.data.subarray((ids.length - 1) * size); let top = -1e9, sum = 0;
        for (let i = 0; i < size; i++) if (l[i] > top) top = l[i];
        for (let i = 0; i < size; i++) sum += Math.exp(l[i] - top);
        return { keep, chance: t => l[t] - top - Math.log(sum) };
    }
    async function rival({ ids, e }, at, list, low) {
        let best = -99;
        const go = async (from, words, p) => {
            const next = new Map(); for (const w of words) { const l = next.get(w[0]); if (l) l.push(w.slice(1)); else next.set(w[0], [w.slice(1)]); }
            for (const [t, q, rest] of [...next].map(([t, rest]) => [t, p + from.chance(t), rest]).sort((x, y) => y[1] - x[1])) {
                if (q < Math.max(low, best)) break;
                if (rest.some(w => !w.length)) best = Math.max(best, q);
                const longer = rest.filter(w => w.length); if (longer.length) await go(await step(e, [t], from.keep), longer, q);
            }
        };
        await go(await step(e, ids.slice(0, at)), list, 0);
        return best;
    }
    // the slurs in what it heard, scrambled, and how certain: Map(word -> 1 or 2)
    async function slurs(a, again) {
        const { words, clear } = a, found = [], out = new Map();
        words.forEach(([w, p, at], i) => {
            const h = hash(plain(w)); if (!LIST.has(h)) return;
            if (HOLE.has(h) && (words[i + 1] && AFTER.test(plain(words[i + 1][0])) || words.some(([x]) => AROUND.test(plain(x))))) return;
            found.push([h, p, at]);
        });
        if (clear < CLEAR || found.some(([, p]) => p < NEVER)) return out;
        for (const [h, p, at] of found) {
            if (p < PROBABLY[again]) continue;
            const { near = [], rare = [] } = RIVALS[h] || {}, best = await rival(a, at, near, p - CERTAIN[2]);
            if (p - best < PROBABLY[2] || rare.length && await rival(a, at, rare, RARE) > RARE) continue;
            out.set(h, Math.max(out.get(h) || 0, p >= CERTAIN[again] && p - best >= CERTAIN[2] ? 2 : 1));
        }
        return out;
    }
    // x: up to 8 seconds of 16 kHz sound
    async function judge(x) {
        if (x.length < RATE * 0.4) return 0;
        const one = await slurs(await hear(x), 0); if (!one.size) return 0;
        const two = await slurs(await hear(slower(x)), 1);
        return Math.max(0, ...[...one].map(([h, n]) => Math.min(n, two.get(h) || 0)));
    }
    return { hear, judge, rival };
}

// the worker
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
    let ear = null;
    self.onmessage = async ({ data }) => {
        try {
            if (data.files) {
                const { ort: lib, glue, wasm, encoder, decoder, words } = data.files, url = code => URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
                const ort = await import(url(lib));
                ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { mjs: url(glue) }; ort.env.wasm.wasmBinary = wasm; ort.env.logLevel = 'error';
                ear = await make(ort, new Uint8Array(encoder), new Uint8Array(decoder), new TextDecoder().decode(words));
                self.postMessage({ ready: true });
            } else if (data.sound) {
                const t = performance.now(), x = down(data.sound, data.rate), slur = await ear.judge(x);
                self.postMessage({ slur, took: performance.now() - t, long: x.length / RATE * 1000 });
            }
        } catch (e) { self.postMessage({ error: String(e && e.message || e) }); }
    };
}
