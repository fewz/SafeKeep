# Review videos as well as photos

**Status:** Built 2026-12-10. Steps 1–7 done: lint clean, 87 tests pass, web build, cap sync and assembleDebug succeed; browser preview checked (scan, review card, viewer Play gate, gallery badge). Not yet tried on a phone. Not committed.

## Goal

The scan also finds the phone's videos. In Review, a video appears in the same card stack as photos, newest first: the user sees its poster frame and length, can tap to play it, and swipes right to keep (and back up) or left to mark it for deletion, exactly like a photo. Gallery, Uploads, deletion and the Nextcloud side all handle videos too.

## What the user can do when it is done

1. Tap Scan. On Android 13+ the app asks for photos **and videos** access (one system dialog). Videos are added to the library next to photos.
2. In Review, a video card shows its poster frame, a play mark and its length (for example `0:42`). Swiping works the same as for a photo. Tapping the card opens the full-screen viewer, which plays the video with play/pause, a seek bar and sound.
3. Gallery tiles of videos show a small play mark and the length. Tapping one opens the same player.
4. A kept video is backed up to `PhotoFlow/YYYY/<Month>/<file>` like a photo, through the same WorkManager queue.
5. Review deletions and the delete sheet count videos (and their size, which is usually large) like photos. Deletion still goes only through MediaStore after the system confirm.
6. On the Nextcloud side of the Gallery, backed-up videos are listed (with the server preview if the server makes one, otherwise a video placeholder), are matched with the phone copy, and can be opened in Nextcloud or saved to the phone.

## Design decisions added after approval (confirmed by the user 2026-12-10)

- The scan result is split by kind ("2 photos and 1 video new"): the scanner reports `insertedVideos`.
- Settings shows a "Photos only" access state (photos allowed, videos denied) with an "Allow video access" button.
- No per-kind totals on Home; totals say "items".
- "Open in video player" is always in the viewer's top bar (except File missing).
- Design: `docs/design/video-review.md` and the "Videos" row on the design canvas (slug in `CLAUDE.md`).

## Approach

- **One library, not two.** Videos are stored in the existing `photos` table and use the existing `Photo` model, review, queue and deletion code. A video is a `Photo` whose `mimeType` starts with `video/`, plus a new nullable `durationMs`.
  - Why: every flow (review, undo, upload, backup-before-delete, duplicates, cloud matching) already works on that row. A separate `videos` table would duplicate all of it, and the Kotlin `UploadDatabase` already reads `photos`.
  - Why not rename `photos` → `media`: a rename touches every query, both stores and the Kotlin worker for no user-visible gain. We keep the name and add an `isVideo(photo)` helper.
- **Scan with `MediaStore.Files`**, filtered to `MEDIA_TYPE_IMAGE` and `MEDIA_TYPE_VIDEO`, newest first, same paging.
  - Why: one sorted query keeps "newest first" correct across both kinds and keeps paging simple. Images and videos share the `files` table, so `_ID` stays unique and **existing photo rows keep the same `media_store_id` and URI** (images still get `Images.Media` URIs, videos get `Video.Media` URIs).
  - Only the kinds the user has granted are queried, and `listPhotoIds` returns ids only for granted kinds, so a missing video permission never marks rows `media_missing`.
- **Permissions:** add `READ_MEDIA_VIDEO` (API 33+). `READ_MEDIA_VISUAL_USER_SELECTED` (34+) and `READ_EXTERNAL_STORAGE` (≤32) already cover videos. The access result gains a `videos` field; "granted" for the app means images granted (as today), and videos are scanned when their own permission is granted.
- **Poster frames, not the file, for thumbnails.** `PhotoThumbnailPlugin` uses `ContentResolver.loadThumbnail` (works for video URIs on API 29+) and `MediaStore.Video.Thumbnails` below 29. Same cache, same sizes.
- **Playback only on tap, in the full-screen viewer**, with an HTML `<video>` whose `src` is `Capacitor.convertFileSrc(contentUri)` (the Capacitor WebView streams `content://` URIs). The card itself stays a swipe surface with no video controls, so swipe and the player's seek bar never fight.
  - A fallback **"Open in video player"** button sends an `ACTION_VIEW` intent (read permission granted on the URI) if in-app playback fails or the format is not supported by the WebView. New small method on `PhotoManagerPlugin` (`openInPlayer`), with a web fallback.
  - ⚠ This is an **exception to the rule "no full-resolution originals during scan/review"**: playing a video must read the original file. It is limited to: only after the user taps play, streamed by the WebView (never loaded into a JS buffer), never preloaded, and the review page still preloads only the next poster frame. **Needs your OK.**
- **Upload is unchanged** apart from passing the right MIME type: `UploadWorker` already streams any `content://` URI. The upload read timeout is raised for big files (the server can take a while to answer after a large PUT).
- **Nextcloud listing** (`remote-listing.ts`) also accepts `video/*` and common video extensions; `CloudDownloads` saves a video into `Movies/PhotoFlow` through `MediaStore.Video` (Android 10+). Cloud videos are not streamed in the app: the cloud viewer shows the preview (or placeholder) with "Open in Nextcloud" and "Save to phone".
- **Browser dev mode:** the folder picker also accepts videos; the web thumbnail draws a frame from a `<video>` element onto a canvas; the viewer plays the picked file's object URL.

## Parts and how they connect

- **Data:** migration 7 adds `photos.duration_ms INTEGER` (nullable). `Photo` / `ScannedPhoto` get `durationMs?`; `isVideo()` and `formatDuration()` helpers. Both stores read/write it. `DATABASE_VERSION = 7`. — `core/database/migrations.ts`, `sqlite-photo.store.ts`, `memory-photo.store.ts`, `models/photo.model.ts`, `constants/app.constants.ts`
- **Scan (Kotlin):** `MediaStoreImages` → queries `MediaStore.Files` for granted kinds, returns `durationMs` and the right URI per kind. `PhotoAccess` adds the video permission and `videos` status. `PhotoScannerPlugin` requests it. Manifest gets `READ_MEDIA_VIDEO`. — `mediastore/*.kt`, `plugins/PhotoScannerPlugin.kt`, `AndroidManifest.xml`
- **Scan (TS):** plugin types and `PhotoScannerService` pass `durationMs`; web library accepts video files. — `core/plugins/media-library.ts`, `photo-scanner*.ts`, `web-photo-library.ts`, `services/photo-scanner.service.ts`
- **Thumbnails:** video poster frames on Android and web. — `plugins/PhotoThumbnailPlugin.kt`, `core/plugins/photo-thumbnail.web.ts`
- **UI:** video badge (play mark + length) on `swipe-card` and `photo-thumb`; `photo-viewer` plays videos with `<video controls>` and the "Open in video player" fallback; copy that says "photo" where it now means "photo or video" (designer decides which). New `play` icon in `app-icon`. — `components/swipe-card`, `photo-thumb`, `photo-viewer`, `icon`, `cloud-thumb`, `cloud-photo-viewer`, `theme/photoflow.scss`
- **Open in player:** `PhotoManagerPlugin.openInPlayer` + TS wrapper + web fallback. — `plugins/PhotoManagerPlugin.kt`, `core/plugins/photo-manager*.ts`
- **Upload / cloud:** MIME type passed through; longer read timeout; listing accepts videos; save-to-phone for videos. — `upload/UploadWorker.kt`, `nextcloud/WebDavClient.kt`, `nextcloud/CloudDownloads.kt`, `core/nextcloud/remote-listing.ts`
- **Docs:** `docs/android-mediastore.md` (video permission and Files query), `Plan.MD` status row, `CLAUDE.md` (`DATABASE_VERSION` is stale there: it says 4, it is 6 → 7).

## Design needed?

**Yes, a small spec.** The "PhotoFlow Home" canvas has no video states. Missing: the video badge on the swipe card and gallery tile (play mark + duration, placement next to the existing Backed up / Kept / Delete labels), the viewer's video layout (native controls vs. own play button, where "Open in video player" sits, error state when a video cannot play), the cloud video placeholder, the `play` icon path, and copy changes ("photos" → "photos and videos" where needed, e.g. the permission explanation and empty states). Everything else reuses existing tokens and classes.

## Steps

1. [designer] `docs/design/video-review.md`: video badge (card + tile + cloud tile), viewer video states (loading, playing, cannot play, missing file), `play` icon SVG path, copy changes list. Use existing `pf-*` classes / `--pf-*` tokens; one dark hero rule unchanged.
2. [engineer] Data: migration 7, model, both stores, helpers, tests.
3. [engineer] Android scan + permission + thumbnails + `openInPlayer`; manifest.
4. [engineer] TS scan/web library/web thumbnail; UI per the design spec.
5. [engineer] Upload timeout, cloud listing and save-to-phone for videos.
6. [engineer] Docs: `android-mediastore.md`, `Plan.MD` status, `CLAUDE.md` DB version.
7. [manager] Verify: read the diff; `npm run lint`, `npm test`, `npm run build`, `npx cap sync android`, `cd android; .\gradlew.bat assembleDebug` (Node from `.tools\` first on PATH); browser preview with a local folder holding photos and a short `.mp4`.

## Tests to add

- Migration 7 adds `duration_ms` and keeps existing rows (`migrations.spec.ts`).
- Scanner: a scanned video is stored with `mimeType video/*` and `durationMs`; rescan does not reset its review status; a missing video permission does not mark existing video rows missing (`photo-scanner.service.spec.ts`).
- Review: swiping a video right creates an upload job, left only marks it; undo works (`review.service.spec.ts`).
- Deletion: a video without a verified backup is uploaded before deletion (`deletion.service.spec.ts`).
- Web library: `.mp4` / `.mov` files are picked up with the right MIME type (`web-photo-library.spec.ts`).
- Remote listing accepts `video/mp4` entries and `.mp4` names (`remote-listing.spec.ts`).
- `formatDuration`: `0:07`, `1:05`, `1:02:03`.

## Out of scope

- Trimming, editing, or compressing videos before upload.
- Nextcloud chunked upload (needed only when a proxy in front of Nextcloud limits request size; see risks).
- Streaming cloud-only videos inside the app (they open in Nextcloud instead).
- A "Videos" filter chip in the Gallery (easy follow-up).
- Audio files, or videos the user has not granted access to.

## Relevant files

- `android/app/src/main/java/app/photoflow/mediastore/MediaStoreImages.kt`, `PhotoAccess.kt` — scan query and permissions
- `android/app/src/main/java/app/photoflow/plugins/PhotoScannerPlugin.kt`, `PhotoThumbnailPlugin.kt`, `PhotoManagerPlugin.kt`
- `android/app/src/main/java/app/photoflow/upload/UploadWorker.kt`, `nextcloud/WebDavClient.kt`, `nextcloud/CloudDownloads.kt`
- `android/app/src/main/AndroidManifest.xml` — permissions
- `src/app/core/models/photo.model.ts`, `core/database/*`, `core/constants/app.constants.ts`
- `src/app/core/plugins/media-library.ts`, `photo-scanner*.ts`, `photo-thumbnail.web.ts`, `web-photo-library.ts`, `photo-manager*.ts`
- `src/app/core/services/photo-scanner.service.ts`, `thumbnail.service.ts`
- `src/app/core/nextcloud/remote-listing.ts`
- `src/app/components/swipe-card`, `photo-thumb`, `photo-viewer`, `cloud-thumb`, `cloud-photo-viewer`, `icon`
- `src/app/features/review/review.page.ts` — preload only the next poster
- `src/theme/photoflow.scss` — badge styles (4 kB per-component budget)

## Risks and open questions

- **Rule exception (needs OK):** playing a video reads the original file during review. Proposed limit: only on tap, streamed, never preloaded.
- **WebView playback of `content://`:** Capacitor streams content URIs, but seeking may not work if its local server does not honour range requests for them, and some codecs (e.g. HEVC on older phones) may not play in the WebView. Mitigation: "Open in video player" fallback. Only testable on your phone.
- **Big uploads:** a 1–4 GB video over WebDAV in one PUT can hit a proxy body-size limit (nginx `client_max_body_size`, Cloudflare 100 MB) or the server's response time. The read timeout is raised; chunked upload is out of scope. Failures show as normal "Needs attention" jobs with Retry.
- **Storage/battery:** SHA-256 for the upload checksum reads the whole video once more (streamed). Acceptable, but uploads of videos take noticeably longer.
- **Permission change on existing installs:** users who already granted photos will see a new videos prompt on the next scan. If they deny it, photos keep working and no video rows are created.
- **API 24–28:** the `files` table's `datetaken` and `duration` columns are less reliable there; fall back to `date_modified` and `null` duration.
- **Not testable by agents:** MediaStore scan, permission dialog, thumbnails, playback, WorkManager upload of a video, and deletion all need your phone. The browser preview covers the UI and the web paths only.
