# Site Pack – Android app

Capacitor wrapper around `../site-pack/` (the same code as the web version).

Rebuild:
1. `npm install`
2. Build `www/` as: `index.html` (redirect to `hub/`), `hub/`, `site-pack/` (without SitePack.apk), `garden/`, `map-quote/`, `icon-192.png`, `icon-512.png`
3. `npx cap sync android`
4. `cd android && ./gradlew assembleDebug` (needs JDK 21 and the Android SDK, platform 35)

The built test app is published at `../site-pack/SitePack.apk`.
