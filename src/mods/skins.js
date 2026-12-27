/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Skins. Other YetiClient players see the ones from the Cosmetics page too (online.js). The one you painted yourself
// (editor.js) stays on your own screen. The model gets made again with another texture, but the profile keeps saying which
// skin somebody really has, so Miniblox's server never hears about it.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.skin || !Y.figure) return;
    const F = Y.figure, G = () => Y.game(), LIST = Y.skinList;
    const byId = id => LIST.find(s => s.id === id);

    // one as a drawing for the menu, or null until it's loaded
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

    // and as a texture in the game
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

    // The game asks the profile for the skin while it builds and moves a model, so that's when it gets a different answer.
    const ON = new Set();   // the models that don't wear their real skin
    // Making a model again empties its right hand, but the game still thinks the item is in there and only changes that one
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

    // Faces in the tab list, the chat and so on look at the skin in the profile whenever they get drawn. The profiles of the people
    // you see are copies the game made for this world, your own one there too, so those can say what somebody wears.
    // Your real profile never does, that's the one Miniblox's server gets to see.
    const told = new Map();   // profile, line in the tab list or chat message -> [what it says now, what it said before]
    const key = o => 'headSkin' in o ? 'headSkin' : 'skin';   // messages call it that
    let faces = null;         // draws all the faces again
    function tell(say) {
        let news = false;
        for (const [o, [now, was]] of told) if (!say.has(o)) { const k = key(o); if (o[k] === now) o[k] = was; told.delete(o); news = true; }
        for (const [o, id] of say) {
            const k = key(o), t = told.get(o); if (o[k] === id && t) continue;
            told.set(o, [id, t && o[k] === t[0] ? t[1] : o[k]]); o[k] = id; news = true;
        }
        if (news && faces) faces('yeti');
    }

    // The figure of you in the inventory has a copy of your profile as well, and gets built from that.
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

    let painted = null;   // yours from the editor: { cv, slim, id: its texture, empty while that loads }
    const picked = () => mod._on ? byId((Y.data('equip') || {}).skin) : null;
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
        const who = new Map([...say].map(([o, t]) => [o.uuid, t]));   // only the lines of the tab list have one
        who.delete(undefined); who.delete('');
        if (who.size) for (const m of g.chat.log) if (m.headSkin && who.has(m.from)) say.set(m, who.get(m.from));
        tell(say);
        for (const m of [...ON]) if (!want.has(m)) { if (here(m)) put(m, ''); else ON.delete(m); }
        let n = 0;   // making a model takes a moment, so a full lobby gets dressed a few at a time
        for (const [m, t] of want) if (put(m, t) && ++n > 3) break;
    }

    // the drawings of you in the menu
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
    draw(); hook().catch(e => Y.WARN('skins', e));
    Y.skin = { list: LIST, find: byId, look, paint, on: ON, mod };
})();
