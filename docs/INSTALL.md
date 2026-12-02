# Installing & running Folio

Folio ships in two forms built from **the same code**:

| | Web app (PWA) | Android app (APK) |
|---|---|---|
| Where the code lives | repo root (`index.html`, `app.js`, …) | `android/` (wraps the same web files) |
| How you get it | open the GitHub Pages URL → *Install app* | install the `.apk` file |
| Works offline | ✅ (service worker) | ✅ (files bundled inside the APK) |
| Where notes are stored | browser storage for that site | the app's private storage |
| Save/export files, share sheet, back button | browser features | native Android features |

> ⚠️ **The two keep separate notebooks.** A note written in the PWA does not appear in the APK and vice versa. Move notes between them with **Settings → Export backup** in one and **Import backup** in the other.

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

### Option A: download the APK that GitHub builds for you

Every push to `main` triggers **Actions → "Android build"**, which compiles the app on GitHub's servers.

1. Open **https://github.com/Nitesh123-Nits/notebook/actions** and click the latest green ✅ **Android build** run.
2. Under **Artifacts**, download **folio-android** (a `.zip`).
3. Unzip it. Inside is `folio-debug.apk`, plus `folio-release.apk` / `.aab` once you've set up signing ([PLAY_STORE.md](PLAY_STORE.md)).
4. Copy the APK to your phone (or download it there directly).

If you push a tag, the APK is also attached to a **GitHub Release**, which is easier to download on a phone:

```bash
git tag v1.1.0 && git push origin v1.1.0
```

### Option B: build it yourself (see §4)

### Install the APK

1. On the phone, open the `.apk` from **Files** or **Downloads**.
2. Android will say *"For your security, your phone is not allowed to install unknown apps from this source"* → **Settings** → turn on **Allow from this source** → go back.
3. Tap **Install**. If **Play Protect** shows *"Unsafe app blocked"* or *"App scan recommended"*, choose **More details → Install anyway**. It warns about any app that didn't come from the Play Store.
4. Open **Folio** from the app drawer.

Or install from the laptop over USB:

```bash
adb install -r folio-debug.apk     # -r = replace/upgrade, keeps data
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

## 5. Updating

**Web app:** push to `main`. Bump `VERSION` in `sw.js` on each release. Installed copies will show **"Update ready → Reload"**.

**Android app:** bump `versionCode` (+1) and `versionName` in `android/app/build.gradle`, rebuild, and install the new APK over the old one. Your notes stay.

> ⚠️ **Signing-key gotcha.** Android only upgrades an app if the new APK is signed with the **same key**. A debug APK from GitHub Actions and one built on your laptop use **different** debug keys, so installing one over the other fails with *"App not installed"*. Uninstalling to get past this **deletes your notes**. To avoid it:
> - pick one source for the APK you use every day, ideally the **signed release APK** from your own keystore ([PLAY_STORE.md §3](PLAY_STORE.md)), and
> - **Export backup** before uninstalling anything.
>
> The debug build installs as a separate app (`com.nitesh.folio.debug`), so it never clashes with the release/Play Store build.

---

## 6. Troubleshooting

| Problem | Fix |
|---|---|
| No *Install app* option in Chrome | Make sure the URL is HTTPS or `localhost`. Reload once so the service worker activates. |
| Web app shows an old version | Bump `VERSION` in `sw.js`. Or on the device: site settings → Clear data (**export a backup first**). |
| APK: "App not installed" | Signing key mismatch (see §5), or the phone is low on storage. |
| APK: "There was a problem parsing the package" | The download is incomplete. Download it again (unzip the artifact first). |
| Gradle: "SDK location not found" | Open `android/` in Android Studio once, or create `android/local.properties` with `sdk.dir=/path/to/Android/Sdk`. |
| Gradle: "requires Java 17" | In Android Studio: Settings → Build Tools → Gradle → Gradle JDK = 17 (or newer). |
| Notes disappeared | Each install/browser has its own storage. Check that you're in the same app (PWA vs APK, debug vs release). Restore from your latest backup. |
