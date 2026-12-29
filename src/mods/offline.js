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
    if (!Y || Y.mods.get('offline')) return;

    function again() {
        const g = Y.game(), p = g && g.party;
        if (p && p.connected && !p.inParty && typeof p.recycleConnection === 'function') p.recycleConnection();
    }
    const mod = Y.define({
        id: 'offline', name: 'Appear Offline', item: 'ender_eye', cat: 'utility', defaultOn: false,
        desc: 'Asks Miniblox not to tell your friends when you come online. People on the same planet still see you.',
        enable() { again(); }, disable() { again(); }
    });

    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data) {
        if (typeof data === 'string' && mod._on && data.startsWith('40{')) data = data.replace('"hidePresence":false', '"hidePresence":true');
        return send.call(this, data);
    };
})();
