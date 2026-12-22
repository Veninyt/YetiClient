// Reloads YetiClient after an update. "check" reads a file the page just put in the folder it was given,
// that's how it knows it is really the folder the browser loads YetiClient from.
chrome.runtime.onMessage.addListener((msg, from, reply) => {
    if (msg === 'reload') { chrome.runtime.reload(); return; }
    if (msg !== 'check') return;
    fetch(chrome.runtime.getURL('folder-check.txt'), { cache: 'no-store' }).then(r => r.text()).then(reply, () => reply(''));
    return true;
});
