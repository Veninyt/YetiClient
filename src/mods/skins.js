/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.skin || !Y.figure) return;
    const F = Y.figure, G = () => Y.game(), LIST = Y.skinList;
    const byId = id => LIST.find(s => s.id === id) || (Y.own ? Y.own.skin(id) : undefined);

    function look(s, then) {
        if (s.look) return s.look;
        if (!s.wait) {
            const im = new Image(); s.wait = new Set();
            im.onload = () => {
                const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; cv.getContext('2d').drawImage(im, 0, 0);
                s.look = { cv, k: im.width / 64, slim: !!s.slim };
                for (const f of s.wait) f();
                s.wait.clear();
            };
            im.src = s.png;
        }
        if (then) s.wait.add(then);
        return null;
    }

    const asked = new Set();
    function texture(s) {
        const m = Y.skins(), id = 'yeti-skin-' + s.id;
        if (m.skins[id]) return id;
        if (m.loadSkinFromUrl && !asked.has(id)) {
            asked.add(id);
            m.loadSkinFromUrl(id, s.png).then(() => {
                const t = m.skins[id]; if (!t) return;
                asked.delete(id); t.skinny = !!s.slim;
                sync(); redress();
            }, () => {});
        }
        return '';
    }

    const ON = new Set();
    function hold(m) {
        if (!m.rightHand || !m.rightHand.add) return;
        for (const i of [m.handMesh, ...(m.handfulMeshes || [])]) if (i && i.parent !== m.rightHand) m.rightHand.add(i);
    }
    const asWorn = (m, f) => { const c = m.entity.profile.cosmetics, was = c.skin; c.skin = m.__ytSkin; try { return f(); } finally { c.skin = was; } };
    function put(m, id) {
        if ((m.__ytSkin || '') === id || !m.recreate || !m.model || !m.entity || !m.entity.profile || !m.entity.profile.cosmetics) return false;
        if (m.__ytSkin === undefined) {
            for (const k of ['render', 'recreate']) {
                const f = m[k];
                m[k] = function () { const r = this.__ytSkin ? asWorn(this, () => f.apply(this, arguments)) : f.apply(this, arguments); if (k === 'recreate') hold(this); return r; };
            }
        }
        m.__ytSkin = id; m.recreate();
        if (id) ON.add(m); else ON.delete(m);
        return true;
    }

    const told = new Map();
    const key = o => 'headSkin' in o ? 'headSkin' : 'skin';
    let faces = null;
    function tell(say) {
        let news = false;
        for (const [o, [now, was]] of told) if (!say.has(o)) { const k = key(o); if (o[k] === now) o[k] = was; told.delete(o); news = true; }
        for (const [o, id] of say) {
            const k = key(o), t = told.get(o); if (o[k] === id && t) continue;
            told.set(o, [id, t && o[k] === t[0] ? t[1] : o[k]]); o[k] = id; news = true;
        }
        if (news && faces) faces('yeti');
    }

    const dolls = new Set();
    const worn = () => painted ? painted.id : (p => p ? texture(p) : '')(picked());
    function redress() { for (const d of dolls) if ((d.__ytSkin || '') !== worn()) d.resetPreviewCosmetic(); }
    async function hook() {
        await Y.settingsReady();
        const own = (v, k) => typeof v === 'function' && v.prototype && Object.prototype.hasOwnProperty.call(v.prototype, k);
        faces = await Y.part(v => typeof v === 'function' && /^\w+=>\{let \w+=[\w$]+\.get\(\w+\);\w+&&URL\.revokeObjectURL\(\w+\),[^{}]*\.forEach\(\w+=>\w+\(\)\)\}$/.test(Function.prototype.toString.call(v)));
        const Doll = await Y.part(v => own(v, 'updateProfileIfChanged') && own(v, 'resetPreviewCosmetic')); if (!Doll) return;
        const P = Doll.prototype, { updateProfileIfChanged: update, resetPreviewCosmetic: reset, previewCosmetic: preview } = P;
        const as = (d, id, f) => { const c = d.defaultProfile.cosmetics, was = c.skin; if (id) c.skin = id; try { return f(); } finally { c.skin = was; } };
        P.resetPreviewCosmetic = function () { dolls.add(this); this.__ytSkin = worn(); return as(this, this.__ytSkin, () => reset.call(this)); };
        P.previewCosmetic = function (type, id) { return as(this, type === 'skin' ? '' : worn(), () => preview.call(this, type, id)); };
        P.updateProfileIfChanged = function (p) { const r = update.call(this, p); if ((this.__ytSkin || '') !== worn()) this.resetPreviewCosmetic(); return r; };
        const { dispose } = P; if (dispose) P.dispose = function () { dolls.delete(this); return dispose.apply(this, arguments); };
    }

    let painted = null;
    const picked = () => { const id = mod._on ? (Y.data('equip') || {}).skin : ''; return !id || String(id).startsWith('own-') && !(Y.own && Y.own.owns(id)) ? null : byId(id); };
    function sync() {
        const g = G(); if (!g || !g.world || !g.player || !Y.skins() || !Y.inWorld()) { ON.clear(); told.clear(); return; }
        const want = new Map(), say = new Map(), real = g.player.profile.cosmetics, here = m => m.entity && (m === g.player.mesh || (g.world.entities.get(m.entity.id) || {}).mesh === m);
        const p = painted ? null : picked(), id = painted ? painted.id : p && texture(p);
        if (painted || p) for (const e of [g.world.entities.get(g.player.id), g.player]) if (e && e.mesh) want.set(e.mesh, id || e.mesh.__ytSkin || '');
        const tab = g.playerList.playerDataMap, mine = tab.get(g.player.id);
        if (id && mine) say.set(mine, id);
        if (Y.online && Y.online.shows('skins')) for (const [line, o, m] of Y.online.everyone()) {
            const s = byId(o.skin), t = s && texture(s); if (!s) continue;
            if (t) say.set(line, t);
            if (m) want.set(m, t || m.__ytSkin || '');
        }
        for (const [m, t] of want) { const c = m.entity && m.entity.profile && m.entity.profile.cosmetics; if (t && c && c !== real) say.set(c, t); }
        const who = new Map([...say].map(([o, t]) => [o.uuid, t]));
        who.delete(undefined); who.delete('');
        if (who.size) for (const m of g.chat.log) if (m.headSkin && who.has(m.from)) say.set(m, who.get(m.from));
        tell(say);
        for (const m of [...ON]) if (!want.has(m)) { if (here(m)) put(m, ''); else ON.delete(m); }
        let n = 0;
        for (const [m, t] of want) if (put(m, t) && ++n > 3) break;
    }

    let shown = null;
    function draw() {
        const p = painted || picked() || null, l = p && (p === painted ? p : look(p, draw));
        if (p === shown || (p && !l)) return;
        shown = p; F.useSkin(l && l.cv, l && l.slim);
    }
    const all = () => { draw(); sync(); redress(); };
    function paint(p) { painted = p; all(); }

    const mod = Y.define({
        id: 'yetiskin', name: 'Yeti Skins', icon: 'shirt', cat: 'visual', defaultOn: true,
        desc: 'Wear a skin from the Cosmetics page.', page: 'cosmetics',
        options: [],
        enable() { queueMicrotask(all); }, disable: all
    });
    Y.on('tick', sync);
    Y.on('others', sync);
    Y.on('equip', k => { if (k === 'skin') all(); });
    Y.on('own-art', x => { if (x.kind === 'skin') all(); }); Y.on('plus', all);
    draw(); hook().catch(e => Y.WARN('skins', e));
    Y.skin = { list: LIST, find: byId, look, paint, on: ON, mod };
})();
