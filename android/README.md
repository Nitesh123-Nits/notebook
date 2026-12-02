# Folio for Android

A native Android app (Java) that bundles the Folio web app from the repo root and runs it in a WebView. It works fully offline and keeps notes in the app's private storage.

```
android/
├── app/
│   ├── build.gradle                  # SDK 36, signing, copies web files into assets/www
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/nitesh/folio/MainActivity.java
│       └── res/                      # adaptive icons, theme, backup rules
├── store/                            # Play Store icon, feature graphic, screenshots, listing copy
├── build.gradle · settings.gradle · gradle.properties
└── gradlew · gradle/wrapper/         # Gradle 8.14.3 wrapper
```

## How it works

| Concern | Implementation |
|---|---|
| Single source of truth | The Gradle task `copyWebAssets` syncs `index.html`, `app.js`, `styles.css`, `vendor/`, `fonts/`, `icons/` from the repo root into the APK on every build |
| Origin | `WebViewAssetLoader` serves assets at `https://appassets.androidplatform.net/www/`. A real HTTPS origin gives IndexedDB and other secure-context APIs, with no `file://` access |
| Storage | IndexedDB inside the app sandbox, included in Android Auto Backup |
| Export / backup | `window.FolioAndroid.saveFile()` opens the system *Save as* picker (Storage Access Framework) |
| Import | `onShowFileChooser` opens the system document picker (multi-select supported) |
| Share | `window.FolioAndroid.share()` opens the Android share sheet |
| Back button | Closes an open sheet, then goes back through in-app history, then exits |
| Edge-to-edge | Insets for system bars, display cutout and keyboard are applied as padding; bar icon colours follow the in-app theme |
| External links | Open in the user's browser |

## Build

```bash
./gradlew assembleDebug     # debug APK  (app id com.nitesh.folio.debug)
./gradlew installDebug      # install on a connected phone
./gradlew bundleRelease     # signed AAB for Play (needs keystore.properties)
```

GitHub Actions (`.github/workflows/release.yml`) builds the APK and publishes it on the Releases page on every push.

- Install / sideload guide: [../docs/INSTALL.md](../docs/INSTALL.md)
- Play Store guide: [../docs/PLAY_STORE.md](../docs/PLAY_STORE.md)
