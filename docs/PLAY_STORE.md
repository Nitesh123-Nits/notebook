# Publishing Folio on the Google Play Store

A step-by-step path from this repo to a live Play Store listing. Requirements below were checked in December 2026. Play Console menu names change from time to time, so look for the closest match if a label differs.

## 0. Overview

```
Developer account ($25) ─► Upload key ─► Signed AAB ─► Play Console app + listing
        │                                                     │
        └─ identity verification                              ▼
                                         Internal test ─► Closed test (12 testers × 14 days)*
                                                                      │
                                                                      ▼
                                                     Apply for production ─► Review ─► Live
* only for personal accounts created after 13 Nov 2023
```

**Realistic timeline for a new personal account:** 3–4 weeks. Most of that is the mandatory 14-day closed test plus review.

---

## 1. Know the rules first

| Rule | What it means for Folio |
|---|---|
| **Target API 36.** From 31 Aug 2026, new apps and updates must target Android 16 (API 36). | ✅ Already set: `targetSdk 36` in `android/app/build.gradle`. |
| **AAB format.** New apps are uploaded as Android App Bundles (`.aab`), not APKs. | `./gradlew bundleRelease`, or the CI artifact. |
| **Closed testing for new personal accounts.** Personal accounts created after 13 Nov 2023 must run a closed test with **at least 12 testers opted in continuously for 14 days** before production access. Organisation accounts are exempt. | Recruit 15–20 people so a few drop-outs don't reset the clock. |
| **Developer identity verification.** Play requires a verified identity (government ID; for organisations, a D-U-N-S number). | Done once during account setup. |
| **Privacy policy URL.** Required for every app. | `https://nitesh123-nits.github.io/notebook/privacy.html` (already in the repo). |
| **Minimum functionality / WebView apps.** Play may reject apps that are just a website in a frame. | Folio's files are bundled inside the app, it works fully offline, and it uses native save, share, file picker and back button. Say so in the description and in the production-access answers. |

---

## 2. Create a Play Console developer account

1. Go to **https://play.google.com/console/signup** with the Google account you want to own the app. A dedicated account is a good idea.
2. Choose **Personal** (just you, fastest) or **Organisation** (needs a D-U-N-S number but skips the 12-tester rule).
3. Pay the **one-time US$25** fee.
4. Complete **identity verification** (ID document, address, phone, and email checks). This can take a few days.

---

## 3. Create your upload key (once, and keep it safe)

The **upload key** signs every build you send to Google. With **Play App Signing** (the default), Google keeps the actual app-signing key, and you can reset a lost upload key through support. Still, treat it like a password.

```bash
keytool -genkeypair -v \
  -keystore folio-upload.jks \
  -alias folio \
  -keyalg RSA -keysize 2048 -validity 10000
```

It asks for a password and your name/organisation. Store `folio-upload.jks` and the password **outside the repo**, for example in a password manager plus a private cloud backup.

### Local builds: `android/keystore.properties` (git-ignored)

```properties
storeFile=/absolute/path/to/folio-upload.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=folio
keyPassword=YOUR_KEY_PASSWORD
```

Then:

```bash
cd android
./gradlew bundleRelease     # → app/build/outputs/bundle/release/app-release.aab
./gradlew assembleRelease   # → app/build/outputs/apk/release/app-release.apk (for sideloading)
```

### CI builds: GitHub Actions secrets

The workflow `.github/workflows/release.yml` builds a Play-signed AAB automatically when these secrets exist. It's uploaded as a private run artifact named **play-store-aab**, not to the public release. Add them at **repo → Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `FOLIO_KEYSTORE_BASE64` | output of `base64 -w0 folio-upload.jks` (macOS: `base64 -i folio-upload.jks`) |
| `FOLIO_KEYSTORE_PASSWORD` | store password |
| `FOLIO_KEY_ALIAS` | `folio` |
| `FOLIO_KEY_PASSWORD` | key password |

On the next push, open **Actions → Build & Release → latest run → Artifacts → play-store-aab** and upload that `.aab` to Play Console.

---

## 4. Decide the permanent identifiers

- **Application ID:** `com.nitesh.folio`. It **can never change** after the first upload. Change it now in `android/app/build.gradle` (`applicationId`) if you want something else.
- **App name:** `Folio` (max 30 characters on the listing). If the name is taken or too generic in search, try something like *"Folio — Markdown Notes"*.
- **Version:** each upload needs a higher `versionCode`. Start at the current value and add 1 every release; `versionName` is what users see.

---

## 5. Create the app in Play Console

**Home → Create app**
- App name: `Folio — Markdown Notes`
- Default language: English (India) or English (US)
- App or game: **App** · Free or paid: **Free** (free apps can never become paid)
- Accept the declarations → **Create app**

### 5.1 App content (Policy → App content)

| Section | Answer for Folio |
|---|---|
| Privacy policy | `https://nitesh123-nits.github.io/notebook/privacy.html` |
| App access | All functionality available without special access (no login) |
| Ads | No, my app does not contain ads |
| Content rating | Fill in the questionnaire: category *Utility/Productivity*, answer **No** to violence, sexual content, gambling, user-generated content sharing, etc. Expected rating: Everyone / 3+ |
| Target audience | **18 and over** (or 13+). Avoid under-13 groups, which bring Families-policy requirements. |
| Data safety | **No data collected** and **no data shared** (everything stays on the device, there is no server and no SDKs). |
| Government / financial / health apps | No |
| News app | No |

### 5.2 Store listing (Grow users → Store presence → Main store listing)

Ready-made assets live in `android/store/`:

| Asset | Requirement | File |
|---|---|---|
| App icon | 512 × 512 PNG | `android/store/play-icon-512.png` |
| Feature graphic | 1024 × 500 PNG/JPG | `android/store/feature-graphic-1024x500.png` |
| Phone screenshots | 2–8, portrait, 9:16 | `android/store/screenshots/*.png` |
| Short description | ≤ 80 characters | see `android/store/listing.md` |
| Full description | ≤ 4000 characters | see `android/store/listing.md` |

Category: **Productivity**. Add a contact email, which is shown publicly.

---

## 6. Test tracks

### 6.1 Internal testing (optional, instant)
**Test and release → Testing → Internal testing → Create new release** → upload the `.aab` → add yourself as a tester → open the opt-in link on your phone and install from Play. This catches signing and installation problems in minutes. Internal testing **does not count** toward the 14-day requirement.

### 6.2 Closed testing (required for new personal accounts)
1. **Testing → Closed testing → Create track** (or use the default *Alpha*).
2. **Testers:** create an email list or link a Google Group, and add **15–20** Gmail addresses (friends, colleagues, family).
3. **Create new release** → upload the `.aab` → release notes → **Review release → Start rollout**. The first review can take a few days.
4. Share the **opt-in link** with testers. Each person must open it, tap **Become a tester**, then install from Play.
5. Keep **at least 12 testers opted in for 14 days in a row**. If you drop below 12, the count starts again. Ask testers to open the app a few times and send feedback, because Google asks about it later.
6. Uploading fixes during the test is fine (bump `versionCode`).

---

## 7. Apply for production access

Once the 14 days are done, **Dashboard → Apply for production**. Expect questions such as:
- *How did you recruit testers? What feedback did you get? What did you change?*
- *Who is the app for? What value does it provide?*
- *Is it ready for production?*

Answer concretely, for example: "an offline Markdown notebook for developers; testers asked for X, so we added Y in version 1.2". Approval usually takes a few days. If you're rejected, read the reason, fix it, and apply again.

---

## 8. Release to production

**Test and release → Production → Create new release** → upload the AAB (or promote the closed-test release) → choose countries/regions → optionally use a staged rollout (e.g. 20% → 100%) → **Send for review**. When it's approved, the app goes live, typically within hours to a few days.

---

## 9. Shipping updates

1. Change the web or Android code.
2. Bump `versionCode` (+1) and `versionName` in `android/app/build.gradle`. Bump `VERSION` in `sw.js` too if the web files changed.
3. Push. CI builds the signed `.aab`. Or run `./gradlew bundleRelease` yourself.
4. Play Console → **Production → Create new release** → upload → release notes → review.

Users with the Play version update automatically. Their notes stay because they live in the app's storage.

---

## 10. Alternative: Trusted Web Activity (TWA)

Instead of the bundled WebView app in `android/`, you could publish the **hosted PWA** as a TWA, which is a thin shell that opens the GitHub Pages site in Chrome. Tools like **Bubblewrap** (`npx @bubblewrap/cli init --manifest https://nitesh123-nits.github.io/notebook/manifest.webmanifest`) or **PWABuilder** (pwabuilder.com) generate it for you.

| | Bundled WebView (this repo) | TWA |
|---|---|---|
| Works on first launch with no internet | ✅ | ❌ (needs one online load) |
| App updates | Store release needed | Instant (push to Pages) |
| Notes shared with the installed PWA | ❌ | ✅ (same Chrome storage) |
| Setup | Done | Needs `/.well-known/assetlinks.json` at the **domain root**. GitHub *project* Pages (`/notebook/`) can't serve that path, so you'd need a custom domain or a `username.github.io` repo. |

For GitHub project Pages, the bundled approach in `android/` is simpler and more robust, which is why it's the default here.
