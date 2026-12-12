# Safekeep releases (formerly PhotoFlow)

Release notes, newest first, plus the list of what the app can do. Add a section here for every release and bump the version in `package.json`, `src/app/core/constants/app.constants.ts` (`APP_VERSION`) and `android/app/build.gradle` (`versionName`, and `versionCode` = major × 10000 + minor × 100 + patch).

## Features

| Area | Feature | Since |
| --- | --- | --- |
| Scan | Reads the phone's photo library through Android MediaStore, newest first, metadata only (no original files) | 0.1.0 |
| Scan | Works with "selected photos only" access without treating the rest as deleted | 0.1.0 |
| Scan | Rescan keeps earlier decisions and picks up new photos | 0.1.0 |
| Scan | Popup at the top of every tab while a scan runs, with the number of photos found so far; can be hidden, then shows "Scan complete" with a shortcut to Review | 0.1.0 |
| Review | Swipe right to keep, left to mark for deletion; Keep, Delete and Undo buttons as well | 0.1.0 |
| Review | Works offline | 0.1.0 |
| Preview | Full-screen preview sized to the screen's real resolution (up to 2560 px), never the original | 0.1.0 |
| Preview | Pinch to zoom (up to 5×), drag to pan, double tap to zoom in or out, + / - / 0 keys | 0.1.0 |
| Gallery | Filters (All, To review, Kept, Delete, Duplicates), day sections, 3 or 4 columns | 0.1.0 |
| Gallery | Hold to select, Select all for the active filter, Back up a selection | 0.1.0 |
| Duplicates | Hints for photos with the same size and modified time | 0.1.0 |
| Backup | Kept photos upload to your own Nextcloud over WebDAV into `<folder>/Safekeep/YYYY/Month/` (e.g. `Family/Safekeep/2026/March`; `PhotoFlow/` before 0.3.0, `YYYY/MM` before that) | 0.1.0 |
| Backup | Background uploads (WorkManager), 1 or 2 at a time, pause while offline and resume on reconnect | 0.1.0 |
| Backup | Uploads screen: progress, pause/resume, retry failed, cancel waiting, clear completed | 0.1.0 |
| Deletion | Nothing is deleted by a swipe; Review deletions screen with put back, select and delete all | 0.1.0 |
| Deletion | Confirmation sheet with count, space freed and what uploads first; Android asks once more | 0.1.0 |
| Deletion | Backup before delete (on by default): a photo without a verified backup is uploaded first and kept if that fails | 0.1.0 |
| Security | Nextcloud app password stored in Android encrypted storage, never logged; warning for plain `http://` | 0.1.0 |
| Settings | Server setup with connection test, remote folder, uploads at a time, clear thumbnail cache | 0.1.0 |
| Nextcloud | Gallery switch between This phone and Nextcloud: backup folders listed over WebDAV, cached for offline use, server previews only; Open in Nextcloud and Save to phone | 0.2.0 |
| Videos | Scan finds videos next to photos (asks for video access; photos keep working without it) | 0.2.0 |
| Videos | Review, Gallery and Review deletions show a ▶ badge with the length; swipe, Undo, backup and deletion work as for photos | 0.2.0 |
| Videos | Viewer plays a video only after you tap Play, with the phone's own controls; Open in video player hands it to another app | 0.2.0 |
| Videos | Kept videos back up to Nextcloud; Nextcloud videos save into `Movies/Safekeep` (`Movies/PhotoFlow` before 0.2.1) | 0.2.0 |
| Settings | "Photos only" access state with Allow video access; Rescan media | 0.2.0 |
| Crash reports | After a crash, the next launch offers to e-mail a report (no photos, file names or Nextcloud details); nothing is sent without pressing Send | 0.2.1 |
| Brand | Safekeep name, "Kept photo" app icon with a themed (Android 13+) version, matching splash screen | 0.2.1 |
| Nextcloud | Several Nextcloud folders (up to 10), each with a `Safekeep` subfolder; one is the backup target, the Nextcloud gallery shows them all | 0.3.0 |

## 0.3.0 (2026-12-12)

### New

- Several Nextcloud folders. In Settings you list one or more folders (for example `Private` and `Family`, up to 10). Each holds a `Safekeep` subfolder. One folder is the backup target: kept photos and videos upload only there. The Nextcloud gallery shows the backups of all listed folders, merged by month. A photo found in any listed folder counts as backed up.

### Changed

- Backups now go to `<folder>/Safekeep/YYYY/Month/` instead of `PhotoFlow/YYYY/Month/`. A new install starts with the folder `Family` (`Family/Safekeep`). After the update, `Family/Safekeep` is the backup target.
- **Existing backups:** move the old `PhotoFlow` folder to `Family/Safekeep` once in the Nextcloud web UI, so the Nextcloud gallery finds them. Until then it is empty for those photos. Nothing is lost and nothing is uploaded twice: photos already backed up keep their recorded path.

## 0.2.2 (2026-12-10)

### Fixed

- Deleting could close the app when a photo or video marked for deletion was already gone from the phone, for example deleted or moved to the trash in another gallery app. Items that are already gone now count as deleted and leave the list; the rest go to Android's confirmation as usual. With "selected photos only" access, an item Safekeep can no longer see is kept in the list with a short message instead of being counted as deleted.

## 0.2.1 (2026-12-10)

### New

- The app is now called **Safekeep**. It has a new icon (a white photo card with the Keep check on keep blue), a one-colour version for Android 13+ themed icons, and a matching blue splash screen.
- Crash reports. If the app crashes, the next launch shows "Safekeep closed unexpectedly" with **Send report** and **Not now**. Send report opens the mail app with the report in the message (the share sheet if there is no mail app). The report holds the app and Android version, phone model, time and the error. Server addresses, IP addresses, file paths, photo and video names, e-mail addresses and passwords are removed first.

### Changed

- Save to phone now writes to `Pictures/Safekeep` and `Movies/Safekeep`. Files saved earlier stay in the `PhotoFlow` folders and still count as saved.
- The Nextcloud backup folder keeps its name, `PhotoFlow/`, so existing backups are still matched and not uploaded again.

### Fixed

- On phones with on-screen navigation buttons, the Review buttons (Delete, Undo, Keep) and the video player's controls were hidden behind the navigation bar. They now sit above it.

## 0.2.0 (2026-12-10)

### New

- Videos. The scan finds the phone's videos as well as photos, newest first in one stack. Video cards and tiles show a ▶ badge with the length. Swipe right keeps and backs up a video, swipe left marks it for deletion, exactly as for photos.
- Video viewer: the still frame and a Play button. The video file is only read after you tap Play, then the phone's own controls take over (sound, seek, full screen). An "Open in video player" button is always in the top bar, in case a format or seeking does not work in the app.
- Settings shows "Photos only" when video access is off, with an "Allow video access" button. The scan popup splits new items ("2 photos and 1 video new").
- Nextcloud side of the Gallery lists backed-up photos and videos, matches them with the phone by SHA-256 checksum (or path, or name plus size), and can save a file back to the phone.

### Changed

- "Rescan photos" is now "Rescan media". Totals that mix photos and videos say "items".
- Upload and save errors say "file" instead of "photo".
- Uploads wait up to 15 minutes for the server's answer, so large videos are not cut off while Nextcloud finishes the file.
- Android 7–9 order the library by date modified, because videos there often have no date taken.
- New uploads go to month-name folders, `PhotoFlow/2026/March/` instead of `PhotoFlow/2026/03/`. Photos already on the server stay where they are.

### Fixed

- Uploads stopped running: the background upload worker opened the library database with Android's own SQLite while the app used SQLCipher, and closing the worker's connection deleted the app's write-ahead log. Both now use SQLCipher, so the worker sees new jobs and the app's changes stay on disk.
- Uploads that failed while the server or app password was missing are retried when the Nextcloud settings are saved again.
- On Android 14+, a phone with full photo access never asked for video access, so no videos were found. The scan now asks for it.

### Known issues

- Very large videos (several GB) are sent in one request. A proxy in front of Nextcloud with a body-size limit (for example Cloudflare's 100 MB) rejects them; they show under Needs attention with Retry.
- In the browser dev mode, videos show no length (the ▶ mark only).

### Install note

Same release key as 0.1.0, so 0.2.0 installs over it and keeps your decisions. A debug build cannot be updated to it: uninstall the debug build first, which removes its local review decisions.

## 0.1.0 (2026-10-21)

First release build, signed with the PhotoFlow release key.

### New

- Scan progress popup at the top of the app while photos are being scanned, including the number found so far, a hide button and a "Scan complete" note with a Review shortcut. The Home "Scan for new photos" row shows the same progress.
- Pinch to zoom in the full-screen preview, with one-finger pan, double tap to zoom and keyboard shortcuts.

### Improved

- Full-screen previews (Review, Gallery viewer, deletion detail) follow the screen's resolution instead of a fixed 1080 px box, and are saved at JPEG quality 90, so photos no longer look blurry on high-density screens.

### Fixed

- App crash on Android 14+ when background uploads started (the WorkManager foreground service now declares the `dataSync` type).
- Blank screen after the app's data was restored from a device backup (the SQLite plugin no longer uses Keystore-backed encryption, and backup rules leave out data that cannot be restored).

### Known issues

- Android 9 and older still use the small system thumbnail for previews, so they stay soft there.
- In the browser dev mode, reloading a tab can hang on database start; opening a new tab works.

### Install note

The release APK is signed with a different key than debug builds. If a debug build is installed, uninstall it first; that also removes its local review decisions.
