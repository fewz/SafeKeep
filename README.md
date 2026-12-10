<img src="docs/design/logo/png/a-kept-photo.png" alt="Safekeep logo" width="96">

# Safekeep

Safekeep (formerly PhotoFlow) is an Android app for cleaning up the photo and video library on your phone. You go through your photos and videos one at a time and **swipe right to keep** or **swipe left to mark for deletion**. Kept items are backed up to **your own Nextcloud server** (a local IP or a domain you set), and marked items are only removed after you confirm.

There is no Safekeep server or account. The app talks to the phone's photo library and, for backups, directly to your Nextcloud over WebDAV.

## What it does

- **Swipe review.** One photo or video at a time, with Delete, Undo and Keep buttons for when you don't want to swipe. Tap a photo to see it full screen. Reviewing works offline.
- **Videos too.** Videos sit in the same stack as photos, with a ▶ badge and their length. Tap one and press **Play** to watch it with sound and a seek bar, or open it in your phone's video player. Kept videos back up to Nextcloud like photos.
- **Nothing is deleted by a swipe.** Swiping left only marks a photo. Deletion happens on the *Review deletions* screen, after a confirmation that says how many photos and how much space, and Android asks once more.
- **Backup before delete** (on by default). A marked photo without a backup is uploaded to Nextcloud first; if that upload fails, the photo stays on the phone.
- **Automatic backup of kept photos.** Uploads keep running in the background, pause when you are offline and resume when the network is back.
- **Gallery** with filters (All, To review, Kept, Delete, Duplicates), photos grouped by day, and multi-select: hold a photo to start selecting, use *Select all* for the active filter, then *Back up*.
- **Uploads** screen with progress, pause/resume, retry for failed uploads and cancel for waiting ones.
- **Duplicate hints** for photos that share the same size and modified time.
- **Nextcloud in the Gallery.** Browse everything backed up, open it in Nextcloud, or save a copy back to the phone (photos go to `Pictures/Safekeep`, videos to `Movies/Safekeep`).
- **Crash reports you control.** If the app crashes, the next launch asks whether to send a report. *Send report* opens your mail app with the report in the message, so you can read it first. It holds the app and Android version, phone model and the error, never photos, file names or Nextcloud details. Nothing is sent unless you press Send.

## Using the app

### 1. Set up Nextcloud (once)

1. In Nextcloud, open **Settings → Security → Devices & sessions** and create an **app password** for Safekeep. Don't use your normal login password.
2. In Safekeep, open the **Settings** tab and fill in:
   - **Server URL**: for example `https://cloud.example.com` or `192.168.1.20` (a bare IP is treated as `http://`).
   - **Username** and the **App password** you just created.
   - **Remote folder** (default `PhotoFlow`, the name from before the rename, kept so existing backups are still found). Photos are saved as `PhotoFlow/YYYY/Month/<file name>`, for example `PhotoFlow/2026/March/IMG_0001.jpg`.
3. Tap **Test connection**. You should see **Connected**.

The app password is kept in Android's encrypted storage and is never shown again or written to logs. If the server uses plain `http://`, the app warns you that the password can be intercepted on an untrusted network.

### 2. Scan your photos

On **Home**, tap **Scan for new photos** and allow access to photos and videos. Safekeep only reads details (name, date, size, video length); it opens an original file only to upload it or to play a video you tap. If you only allow *selected photos and videos*, Safekeep works with those and leaves the rest alone. If you allow photos but not videos, photos still work; **Settings → Allow video access** turns videos on later.

### 3. Review

Tap **Start reviewing** on Home.

| Action | Result |
| --- | --- |
| Swipe right / **Keep** | Photo is kept and queued for backup |
| Swipe left / **Delete** | Photo is *marked* for deletion. Nothing is removed yet |
| **Undo** | Reverts your last decision |
| Tap the photo | Full-screen preview (✕ or Back to close) |
| Tap a video, then **Play** | Plays it; the arrow button opens it in your video player app |

### 4. Free up space

On Home, tap **Review deletions**. You can:

- tap a photo to look at it and **Put back** if you change your mind,
- **Select** a few photos and delete only those, or
- **Delete all**.

A confirmation sheet shows how many photos will go, how much space is freed and which ones upload first. Tap a thumbnail there to check it full screen before you confirm.

### 5. Check backups

The **Uploads** tab shows what is uploading, what is waiting and what needs attention. From the **Gallery** you can also back up any selection: hold a photo, pick more (or *Select all*), then **Back up**. Photos not reviewed yet are marked Keep; ones already backed up or marked for deletion are skipped. The sheet tells you this before anything happens.

### Settings worth knowing

- **Backup before delete**: turn off only if you are fine with deleting photos that have no backup.
- **Uploads at a time**: 1 or 2.
- **Rescan media** finds new photos and videos and keeps your earlier decisions.
- **Photo and video access** shows *Photos only* when videos are not allowed, with an **Allow video access** button.
- **Clear thumbnail cache** frees the preview cache. Previews are rebuilt when needed.

## For developers

### Stack

Ionic 9 + Angular 22 (standalone components, signals), Capacitor 8.5 (Android only), SQLite via `@capacitor-community/sqlite`, and Kotlin plugins for MediaStore, thumbnails, deletion, encrypted storage and WorkManager uploads. Unit tests use Vitest.

### Requirements

- Node 24 (on this machine: `.tools\node-v24.18.0-win-x64`, put it first on `PATH`; the MSYS Node can't load the test/build native bindings)
- For the APK: JDK 21 and an Android SDK with platform 36 (`.tools\jdk`, `.tools\android-sdk`; point `android\local.properties` at the SDK)

### Commands

```powershell
npm install
npm start            # dev server on http://localhost:4200
npm run lint
npm test
npm run build        # production web build into www/
npx cap sync android
cd android; .\gradlew.bat assembleDebug
```

The debug APK ends up in `android\app\build\outputs\apk\debug\app-debug.apk`.

A signed release build (`.\gradlew.bat assembleRelease`) needs `android\keystore.properties` and `android\release.jks`, which are not in git. It ends up in `android\app\build\outputs\apk\release\app-release.apk`. Release notes live in `RELEASE.md`.

The package id stays `app.photoflow` after the rename to Safekeep: changing it would make Android treat the app as a new one.

### Live reload on a phone

With the phone connected over USB (USB debugging on) and on the same network as this computer:

```powershell
npm run android:live                       # pick up the phone automatically
npm run android:live -- --target <id>      # with several devices (id from `adb devices`)
```

It starts the dev server on your LAN address, builds and installs a debug app that loads from it, and opens it; every saved change reloads the phone. If it picks the wrong address, set `LIVE_HOST=<this computer's IP>`. Stop with Ctrl+C, then install a normal build again (`npm run build`, `npx cap sync android`, `assembleDebug`, `adb install -r …`), because the live-reload app only works while the dev server runs.

### Running in the browser

`npm start` runs the whole app in Chrome or Edge without a phone. Instead of the phone's gallery, you pick a **folder of photos and videos** (File System Access API). Nextcloud calls go through the dev server proxy (`proxy.conf.mjs`), so a Nextcloud on your local network works without CORS changes. In the browser the app password is only kept for the session.

### Project layout

```
src/app/
  features/        screens: home, review, deletions, gallery, uploads, settings, tabs
  components/      icon, swipe-card, photo-thumb, photo-viewer, delete-sheet, backup-sheet
  core/            models, SQLite store + migrations, repository, services
                   (scanner, review, upload queue, deletion, Nextcloud), Capacitor plugin wrappers
src/theme/         design tokens (variables.scss) and shared styles (photoflow.scss)
android/app/src/main/java/app/photoflow/   Kotlin plugins, the background uploader and crash reports (crash/)
docs/design/logo/  the Safekeep logo (SVG and PNG) and the other logo options
docs/              Android MediaStore notes, feature plans (docs/plans) and design specs (docs/design)
```

`Plan.MD` has the product spec and phase history, and `CLAUDE.md` has the architecture notes and the rules every change must follow (for example: never delete a user photo without confirmation and never store or log the app password in plain text).
