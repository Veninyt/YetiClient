# YetiClient

A free client for [Miniblox](https://miniblox.io), made by Venin. It has replays, voice chat, a world map, HUD mods, streamer mode, skins, capes, hats, emotes and more FPS.

Copyright (c) 2026 Venin. All rights reserved. The code is here to read, not to take: [what you may do with it](#copyright).

![YetiClient's menu open on the Miniblox main menu](pictures/menu.jpg)

- [Chrome, Edge, Brave and Opera](#chrome-edge-brave-and-opera)
- [Firefox](#firefox)
- [Safari](#safari)
- [Updating](#updating)
- [It doesn't work?](#it-doesnt-work)

## Chrome, Edge, Brave and Opera

**1. Download it.** Open the [newest release](https://github.com/Veninyt/YetiClient/releases/latest) and click `YetiClient.zip`.

![The newest release with YetiClient.zip under Assets](pictures/download.jpg)

**2. Unzip it.** On Windows, right click the file and pick Extract All. On a Mac, double click it in Downloads. You get a folder called YetiClient. Put that folder somewhere it can stay, like Documents. The browser loads YetiClient from there every time, so don't delete it.

**3. Open the extensions page.** Type `chrome://extensions` into the address bar and press Enter. Turn on Developer mode in the top right.

![The extensions page with Developer mode turned on](pictures/extensions.jpg)

**4. Press Load unpacked** and pick the YetiClient folder, the one with `manifest.json` in it. Click it once so it's marked, then press Select. YetiClient shows up in the list.

![YetiClient in the list of extensions](pictures/loaded.jpg)

**5. Reload Miniblox.** There is a Yeti button on the main menu now. In a world, press Right Shift to open the menu.

![Miniblox's main menu with the Yeti button on the left](pictures/mainmenu.jpg)

## Firefox

Firefox only keeps extensions from its own store, so here YetiClient runs as a userscript.

1. Install [Violentmonkey](https://addons.mozilla.org/firefox/addon/violentmonkey/) from Firefox's add-on page.
2. Open [YetiClient.user.js](https://raw.githubusercontent.com/Veninyt/YetiClient/main/YetiClient.user.js) and press Install.
3. Reload Miniblox.

## Safari

1. Get the free app [Userscripts](https://apps.apple.com/app/userscripts/id1463298887) from the App Store and open it once.
2. In Safari's settings, under Extensions, turn on Userscripts and always allow it on miniblox.io and githubusercontent.com.
3. Open [YetiClient.user.js](https://raw.githubusercontent.com/Veninyt/YetiClient/main/YetiClient.user.js) and click the Userscripts button next to the address bar. It asks if you want to install YetiClient.
4. Reload Miniblox.

Voice chat needs Safari 26 or newer. The account switcher only works in the extension, so Firefox and Safari don't have it.

## Updating

- Extension: open the menu, go to GitHub and press Update. The first time you pick the YetiClient folder, after that it does it by itself.
- Firefox: Violentmonkey looks for new versions on its own.
- Safari: click the Userscripts button next to the address bar. It says when there is a new version.

## It doesn't work?

- **Load unpacked says the manifest file is missing.** You picked the folder around it, or one that's empty. Open the folder you picked and look for `manifest.json`. If you see another YetiClient folder instead, pick that one. If you only see a zip file, unzip it first.
- **There is no Yeti button.** Reload Miniblox with Ctrl + F5. If it's still not there, look at the extensions page if YetiClient is turned on.
- **It was gone after a restart.** The folder was moved or deleted. Put it back or load it again from the new place.
- **Voice chat hears nothing.** Click the icon next to the address bar and allow the microphone for miniblox.io.
- **Something else.** Tell us in the menu under Report, or ask on the [Discord](https://discord.gg/WgjUGPK3Gj).

## Source code

Everything YetiClient does is in [src](src). To build it yourself you need [Node.js](https://nodejs.org), then run this in the folder:

```
node tools/build.js
```

The extension is in `dist/YetiClient` after that. The one in the releases is made the same way. Nothing in it is shortened or scrambled, so you can also just open `yeti.js` and read it.

Found a bug or made something better? Open an issue or send a pull request.

Every release says the SHA-256 of its zip, and [SHA256SUMS](SHA256SUMS) has the other files. If yours is different, it's not from here.

## Copyright

**Copyright (c) 2026 Venin. All rights reserved.**

You can use YetiClient for free, read the code and change it for yourself. Without written permission from Venin you may not

- publish, upload, share or sell it, changed or not
- put any part of it in another client, extension, userscript, website or game
- scramble it, rename things in it or have it rewritten, and pass that on
- take out the copyright notices, or say that you made it

Copies get reported to the site they are on. If you find one, send the link on the [Discord](https://discord.gg/WgjUGPK3Gj). [LICENSE](LICENSE) has all the rules.

- [Terms](YetiClient/TERMS.txt)
- [Privacy Policy](YetiClient/PRIVACY.txt)
- [Copyright](YetiClient/COPYRIGHT.txt)
- [Credits](YetiClient/CREDITS.txt), for the art and animations made by other people

YetiClient is not made by, approved by or connected to Miniblox Inc.
