# Site Pack – Android app

Capacitor wrapper around `../site-pack/` (the same code as the web version).

Rebuild:
1. `npm install`
2. Copy `../site-pack/` into `www/` plus `../icon-192.png` (and change `../icon-192.png` to `icon-192.png` in `www/index.html`)
3. `npx cap sync android`
4. `cd android && ./gradlew assembleDebug` (needs JDK 21 and the Android SDK, platform 35)

The built test app is published at `../site-pack/SitePack.apk`.
