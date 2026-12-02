# Installing & running Folio

## ⚡ Quick install: just download

Go to **[Releases → latest](https://github.com/Nitesh123-Nits/notebook/releases/latest)** and download the file for your device:

| Device | Download | Install |
|---|---|---|
| Android phone | `Folio-x.y.z.apk` | Tap it → allow *Install unknown apps* → **Install** |
| Windows | `Folio-Setup-x.y.z.exe` | Run it → SmartScreen: **More info → Run anyway** |
| Mac (M1–M4) | `Folio-x.y.z-mac-arm64.dmg` | Drag to Applications → first launch: right-click → **Open** |
| Mac (Intel) | `Folio-x.y.z-mac-x64.dmg` | Same as above |
| Linux | `.AppImage` / `.deb` | `chmod +x` and run · or `sudo apt install ./Folio-*.deb` |

GitHub builds all of these automatically on every update (`.github/workflows/release.yml`). The rest of this guide covers details, building it yourself, and troubleshooting.

---

Folio ships in several forms built from **the same code**:

| | Web app (PWA) | Android app | Desktop app |
|---|---|---|---|
| Where the code lives | repo root (`index.html`, `app.js`, …) | `android/` (Java WebView) | `desktop/` (Electron) |
| How you get it | open the GitHub Pages URL → *Install app* | `.apk` from Releases | `.exe` / `.dmg` / `.AppImage` / `.deb` from Releases |
| Works offline | ✅ (service worker) | ✅ (files bundled inside) | ✅ (files bundled inside) |
| Where notes are stored | browser storage for that site | the app's private storage | the app's user-data folder |

> ⚠️ **Each app keeps its own notebook.** A note written in the PWA does not appear in the APK and vice versa. Move notes between them with **Settings → Export backup** in one and **Import backup** in the other.

---

## 1. Use the web app (no build needed)

**Live URL:** https://nitesh123-nits.github.io/notebook/
(Enable it once in **repo → Settings → Pages → Deploy from a branch → `main` / root**.)

| Device | How to install |
|---|---|
| Android (Chrome) | Open the URL → **⋮ → Install app** (or *Add to Home screen*) |
| Windows / macOS / Linux (Chrome or Edge) | Open the URL → click the **install icon** in the address bar (or *⋮ → Cast, save and share → Install page as app*) |
| iPhone / iPad (Safari) | Open the URL → **Share → Add to Home Screen** |

After installing, Folio opens in its own window and works offline.

---

## 2. Run the web app locally on your laptop

You only need something that serves static files. No build step.

```bash
git clone https://github.com/Nitesh123-Nits/notebook.git
cd notebook

# any one of these:
python3 -m http.server 8080
npx serve -l 8080 .
```

Open **http://localhost:8080**. The service worker and the *Install* button work on `localhost` without HTTPS, so you can install it as a desktop app straight from there.

### Try your local copy on your phone

Service workers need HTTPS **or** `localhost`, so `http://192.168.x.x:8080` won't run offline or offer to install. Instead, forward the port over USB:

```bash
# phone connected by USB with USB debugging on (see §4)
adb reverse tcp:8080 tcp:8080
```

Now open `http://localhost:8080` in Chrome on the phone. It's served from your laptop, and installing works.

---

## 3. Install the Android app (APK) on your phone

### Option A: download from Releases (recommended)

On your phone, open **https://github.com/Nitesh123-Nits/notebook/releases/latest** and tap **`Folio-x.y.z.apk`** under *Assets*. No login, no zip.

Every Release APK is signed with the same key (`android/app/sideload.keystore`), so a newer one always **installs over the old one and keeps your notes**.

### Option B: build it yourself (see §4)

### Install the APK

1. On the phone, open the `.apk` from **Files** or **Downloads**.
2. Android will say *"For your security, your phone is not allowed to install unknown apps from this source"* → **Settings** → turn on **Allow from this source** → go back.
3. Tap **Install**. If **Play Protect** shows *"Unsafe app blocked"* or *"App scan recommended"*, choose **More details → Install anyway**. It warns about any app that didn't come from the Play Store.
4. Open **Folio** from the app drawer.

Or install from the laptop over USB:

```bash
adb install -r Folio-1.1.0.apk     # -r = replace/upgrade, keeps data
```

> **Heads-up: Android developer verification.** Google is rolling out a rule that apps installed outside the Play Store must come from a *verified developer*. It took effect on **30 Sep 2026 in Brazil, Indonesia, Singapore and Thailand** and is planned **globally from 2027**. Once it reaches India, installing your own unverified APK will need either a free developer verification (Android Developer Console, which has a hobbyist/limited-distribution option), Android's "advanced" sideload flow, or `adb install`. `adb install` from your own laptop keeps working.

---

## 4. Build the Android app yourself

### Android Studio (easiest)

1. Install **Android Studio** (latest stable): https://developer.android.com/studio
2. **File → Open** and choose the **`android/`** folder (not the repo root).
3. Let Gradle sync. Studio downloads JDK 17, SDK 36 and the build tools on its own. Accept any "Install missing SDK" prompts.
4. On the phone: **Settings → About phone → tap *Build number* 7 times** → back to **Settings → System → Developer options → USB debugging: ON**. Plug in the phone and allow the prompt.
5. Choose your phone in the device dropdown and press **▶ Run**.

### Command line

Requires JDK 17+ and the Android SDK (`ANDROID_HOME` set, or a `local.properties` file with `sdk.dir=...`).

```bash
cd android
./gradlew assembleDebug        # → app/build/outputs/apk/debug/app-debug.apk
./gradlew installDebug         # build + install on the connected phone
./gradlew bundleRelease        # → app/build/outputs/bundle/release/app-release.aab (Play Store)
```

On Windows use `gradlew.bat`.

The build copies the web files (`index.html`, `app.js`, `styles.css`, `vendor/`, `fonts/`, `icons/`) from the repo root into the APK on every build. **Change the web app, rebuild, and the Android app has the change.** There is nothing to keep in sync by hand.

---

## 4b. Desktop app (Windows / macOS / Linux)

**Download:** see *Quick install* at the top.

**Why the security warnings?** The installers aren't signed with paid certificates (Windows code signing or an Apple Developer ID), so Windows SmartScreen and macOS Gatekeeper warn the first time. This is normal for open-source apps distributed on GitHub.
- **Windows:** *Windows protected your PC* → **More info → Run anyway**.
- **macOS:** right-click Folio in Applications → **Open** → **Open**. If it says the app *"is damaged"*, run `xattr -cr /Applications/Folio.app` in Terminal once.
- **Linux AppImage:** `chmod +x Folio-*.AppImage && ./Folio-*.AppImage`. Some distros need `libfuse2` (`sudo apt install libfuse2`).

**Run or build it yourself:**

```bash
cd desktop
npm install
npm start          # runs the app in development
npm run dist       # builds installers for your current OS into desktop/dist/
```

The desktop app copies the web files from the repo root at build time, exactly like Android.

---

## 5. Updating

**Web app:** push to `main`. Bump `VERSION` in `sw.js` on each release. Installed copies will show **"Update ready → Reload"**.

**Android & desktop apps:** bump `versionCode` (+1) and `versionName` in `android/app/build.gradle`, then push. That version number names the GitHub Release (`v1.2.0`) and is applied to the desktop installers too. Install the new file over the old one and your notes stay.

> **Signing keys.** Android only upgrades an app if the new APK has the **same signature**. Release APKs and local debug builds are all signed with the committed `android/app/sideload.keystore`, so updates from Releases always install cleanly. The one exception is the **Play Store** version, which Google signs with a different key. If you switch from the GitHub APK to the Play Store version, **Export backup**, uninstall, install from Play, then **Import backup**.
>
> The debug build installs as a separate app (`com.nitesh.folio.debug`), so it never clashes with the release build.

---

## 6. Troubleshooting

| Problem | Fix |
|---|---|
| No *Install app* option in Chrome | Make sure the URL is HTTPS or `localhost`. Reload once so the service worker activates. |
| Web app shows an old version | Bump `VERSION` in `sw.js`. Or on the device: site settings → Clear data (**export a backup first**). |
| APK: "App not installed" | A Play Store copy (different signature) is already installed (see §5), or the phone is low on storage. |
| Windows/Mac security warning | Expected for unsigned open-source apps (see §4b). |
| APK: "There was a problem parsing the package" | The download is incomplete. Download it again (unzip the artifact first). |
| Gradle: "SDK location not found" | Open `android/` in Android Studio once, or create `android/local.properties` with `sdk.dir=/path/to/Android/Sdk`. |
| Gradle: "requires Java 17" | In Android Studio: Settings → Build Tools → Gradle → Gradle JDK = 17 (or newer). |
| Notes disappeared | Each install/browser has its own storage. Check that you're in the same app (PWA vs APK, debug vs release). Restore from your latest backup. |
