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
const LIST = new Set('13d6je8 1ces6tb 1cshr7y 1nld3du 1nmqad0 1rdo4vi 1yl3csw 1yr96ce 699ulh 6ps8nj bx7o9y g1cyjn m36q4n qxl26b time86 u91iun umpms6 w85hpj'.split(' '));
// has an everyday meaning in front of these ("a ... in the armor")
const HOLE = new Set('13d6je8 1yl3csw g1cyjn u91iun'.split(' ')), AFTER = /^(in|of)$/, AROUND = /^armou?r$/;
// for every word on the list the harmless ones that sound like it, as numbers from words.txt
const R0 = {"near":[[889,6541],[8360,6541],[889,860,414],[8360,860,414],[302,6541],[405,6541],[25985,414],[13853,414],[5807,6541],[22639,6541],[5807,860,414],[317,19254,414],[5807,3567],[22639,3567],[5807,335,5743],[317,22234,5743],[270,3567],[360,3567],[4697,5743],[10951,5743],[16600],[350,3567],[4802,5743],[7997,5743],[7135],[1605,3567],[23660],[1605,335,5743],[302,335,3249],[405,335,3249],[302,22817,294],[405,22817,294],[12307],[2448,1141,4089],[22092,943],[2448,1141,29890,943],[4377],[11479],[13994],[5104,1973],[380,6541],[624,6541],[12070,414],[624,860,414],[260,6541],[323,6541],[16892,414],[323,860,414],[413,6541],[476,6541],[24817,414],[476,860,414],[302,688,657],[405,688,657],[302,688,20078],[405,688,20078],[20537],[302,17840],[13853,287],[25985,295],[13853,295],[302,22817,793],[405,22817,793],[26577],[12610,307],[302,2442],[405,2442],[9561],[2448,2121],[2360],[12391],[452,1008],[2448,1008],[405,335,295]],"rare":[[302,9921],[405,9921],[17995,5743],[14461,5743]]};
const R1 = {"near":[[889,6541],[8360,6541],[889,860,414],[8360,860,414],[302,6541],[405,6541],[25985,414],[13853,414],[5807,6541],[22639,6541],[5807,860,414],[317,19254,414],[5807,3567],[22639,3567],[5807,335,5743],[317,22234,5743],[270,3567],[360,3567],[4697,5743],[10951,5743],[16600],[350,3567],[4802,5743],[7997,5743],[7135],[1605,3567],[23660],[1605,335,5743],[302,335,3249],[405,335,3249],[302,22817,294],[405,22817,294],[12307],[2448,1141,4089],[22092,943],[2448,1141,29890,943],[4377],[11479],[13994],[5104,1973],[380,6541],[624,6541],[12070,414],[624,860,414],[260,6541],[323,6541],[16892,414],[323,860,414],[413,6541],[476,6541],[24817,414],[476,860,414],[302,688,657],[405,688,657],[302,688,20078],[405,688,20078],[20537],[302,17840],[13853,287],[25985,295],[13853,295],[302,22817,793],[405,22817,793],[26577],[12610,307],[302,2442],[405,2442],[9561],[2448,2121],[2360],[12391],[452,1008],[2448,1008],[405,335,295]],"rare":[[302,9921],[405,9921],[17995,5743],[14461,5743],[889,860,414],[8360,860,414]]};
const R2 = {"near":[[2320,7085],[3561,7085],[2320,29887,1862],[3561,29887,1862],[285,351,1927],[383,351,1927],[285,16170,952],[383,16170,952],[3646],[17157],[22525],[17157,29879],[9376],[19063],[22370],[383,1431,1860],[302,688,657],[405,688,657],[302,688,20078],[405,688,20078],[285,14766,300],[383,14766,300],[285,14766,1691],[383,14766,1691],[9640],[383,990,327],[9566],[1152,657],[9950],[383,271],[25713],[383,1296],[4024,18857],[14184,18857],[1424,335,403],[4693,335,403],[1153,1505,287],[390,351,3192],[19548,3192],[18341,3192],[285,351,3192],[383,351,3192],[18187],[10629,2200]]};
const R3 = {"near":[[413,568],[476,568],[413,3246],[476,3246],[12828],[13803,267],[4768,446],[3457,446],[289,29379],[350,29379],[24817],[476,860],[413,7358],[476,7358],[763],[8502],[4188,267],[365,29379],[7251,446],[6324,446],[298,29379],[379,29379],[274,1296],[315,1296],[274,6926],[315,6926],[476,1794],[14323],[413,388,557],[28444,557],[413,388,10327],[28444,10327],[805,9345],[317,1631,446],[805,29379],[1706,29379],[2924],[13187],[26397],[27912],[3755],[751,568],[11643],[16777],[2930,446],[7362,446],[7984],[17278],[5700],[315,329]]};
const R4 = {"near":[[2654,2813],[4367,2813],[2654,2813,29879],[4367,2813,29879],[29833,3192],[390,688,3192],[29833,3192,29879],[390,688,3192,29879],[1153,1505,287],[390,351,3192],[1153,1505,5779],[390,351,3192,29879]]};
const R5 = {"near":[[304,20466],[22578,295],[304,29893,1379],[22578,1379]]};
const R6 = {"near":[[731,1627],[3789,1627],[731,1627,29879],[3789,1627,29879]]};
const R7 = {"near":[[1348],[25086],[22405],[498,19363],[13748],[4942,682],[13748,29879],[4942,19363],[1067,682],[2233,682],[1067,19363],[2233,19363],[14653,682],[317,1092,682],[14653,19363],[317,1092,19363],[19875],[678,2960],[521,18801],[678,18801],[521,262],[678,262],[521,1144],[678,1144],[1544],[6645],[2988],[6645,29879],[282,682],[349,682],[282,19363],[349,19363],[28169],[317,682],[269,19363],[317,19363],[432,14668],[435,14668],[432,262,10351],[29779,10351],[521,860],[678,860],[521,7358],[678,7358],[521,21475],[678,21475],[521,860,575],[678,860,575],[923,1416],[6561,1416],[923,14541],[6561,14541],[1423],[5399],[12747],[5399,29879],[8938],[1605,860],[534,7358],[1605,7358],[6989],[4088],[413,886],[21701],[10013],[1735],[10726],[521,292],[678,292]]};
const R8 = {"near":[[3803,1460],[6274,1460],[3803,29876,952],[6274,29876,952],[302,14763],[405,14763],[302,812,952],[405,812,952],[1020,457,29872],[3201,457,29872],[1020,457,267],[3201,457,267],[1352,1460],[1352,29876,952],[7945],[28186],[22983],[3201,1144],[26505],[323,2390],[1020,567],[3201,567],[508,1460],[315,14763],[508,29876,952],[315,812,952],[534,355,29891],[1605,355,29891],[3803,29876,583],[6274,29876,583],[6694],[26101],[21577],[323,4901],[274,661,1460],[315,661,1460],[1605,262,1460],[10081],[8168,6478],[7911,661,1460],[9656,661,1460]]};
const RIVALS = { '13d6je8': R7, '1ces6tb': R4, '1cshr7y': R3, '1nld3du': R6, '1nmqad0': R5, '1rdo4vi': R0, '1yl3csw': R2, '1yr96ce': R8, '699ulh': R6, '6ps8nj': R5, 'bx7o9y': R8, 'g1cyjn': R7, 'm36q4n': R3, 'qxl26b': R2, 'time86': R2, 'u91iun': R2, 'umpms6': R4, 'w85hpj': R1 };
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
