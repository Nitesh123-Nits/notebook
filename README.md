# Folio — Markdown Notes (PWA + Android)

A private, offline-first notes app for your phone. Every note is a Markdown file you can **write** in raw Markdown and **read** in a clean rendered view. Organise notes in nested folders, star the important ones, and keep everything on your device. No account, no server.

## Features

- **Folders inside folders**, with colours, counts, and breadcrumbs
- **Markdown notes** with Write / Read modes (plus Split view on tablets and desktop)
- **Formatting toolbar**: headings, bold, italic, strike, checklists, lists, quotes, code, code blocks, links, tables, dividers
- **Smart editing**: lists continue when you press Enter, Tab indents, Ctrl/⌘ + B / I / K / E shortcuts
- **Interactive checklists**: tick a box in Read mode and the Markdown updates
- **Syntax highlighting** for Java, YAML, SQL, Bash, JSON, Go, Kotlin, Python and about 30 more languages, with a copy button on every code block
- **Wiki links**: `[[Note title]]` links to another note. If that note doesn't exist yet, tapping the link creates it
- **Starred, Recent, and Trash** (with restore and a 5-second undo)
- **Full-text search** across titles and content, with highlighted matches
- **Templates**: meeting notes, HLD design doc, incident/bug, code snippet, checklist
- **Outline** to jump between headings
- **Export / share** a note as `.md`; **import** `.md` files
- **Backup and restore** everything as one `.json` file (the import merges, so nothing gets overwritten)
- **Dark and light themes**; serif or sans reading font
- **Installable PWA** that works fully offline

## Get it

### ⬇️ [Download the latest release](../../releases/latest)

| Platform | File |
|---|---|
| Android | `Folio-x.y.z.apk` |
| Windows | `Folio-Setup-x.y.z.exe` |
| macOS | `Folio-x.y.z-mac-arm64.dmg` (M-series) · `-mac-x64.dmg` (Intel) |
| Linux | `.AppImage` · `.deb` |
| Any browser | **https://nitesh123-nits.github.io/notebook/** (installable PWA) |

📘 **[Install & run guide](docs/INSTALL.md)**: local setup, installing the PWA, sideloading the APK, building in Android Studio
🚀 **[Play Store guide](docs/PLAY_STORE.md)**: developer account, signing, closed testing, listing, release

## Where your data lives

All notes are stored in your browser's **IndexedDB**, only on this device. Folio asks for *persistent storage* so the browser doesn't clear it automatically. Clearing site data or uninstalling the browser **will** delete your notes. Use **Settings → Export backup** from time to time.

## Deploy (GitHub Pages)

1. Push these files to the root of the repo.
2. Go to **Settings → Pages → Deploy from a branch → `main` / root**.
3. Open **https://nitesh123-nits.github.io/notebook/** on your phone, then in Chrome tap **⋮ → Install app**.

## Releasing updates

Bump `VERSION` in `sw.js` (for example `folio-v1.0.1`) whenever you change any file. Installed apps will show an **"Update ready → Reload"** toast.

## Tech

Plain HTML, CSS and JavaScript, with no build step. All libraries and fonts are vendored so the app runs fully offline: [marked](https://marked.js.org) for Markdown, [DOMPurify](https://github.com/cure53/DOMPurify) for sanitising rendered HTML, [highlight.js](https://highlightjs.org) for code, and Inter, Fraunces and JetBrains Mono for fonts.

```
index.html            app shell
styles.css            design system (dark / light)
app.js                storage, routing, views, editor, markdown
sw.js                 service worker (offline cache)
manifest.webmanifest  PWA manifest
privacy.html          privacy policy (needed for the Play Store)
vendor/  fonts/  icons/
android/              native Android app (Java, WebView) that bundles the files above
desktop/              Windows / macOS / Linux app (Electron) that bundles the same files
docs/                 INSTALL.md, PLAY_STORE.md
.github/workflows/    release.yml builds every platform and publishes a GitHub Release
```
