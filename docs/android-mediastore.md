# Android MediaStore

PhotoFlow discovers and deletes device photos through Android MediaStore. It does not scan `/storage/emulated/0` and it does not use `File.delete()` for user photos.

## Permissions

The app asks only when a scan starts.

| Android | Permission | Result |
| --- | --- | --- |
| 14+ (API 34) | `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO` and `READ_MEDIA_VISUAL_USER_SELECTED` | Full access is `granted`. Selected items only is `limited` (for photos and videos). |
| 13 (API 33) | `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO` | `granted` or `denied`, separately for photos and videos. |
| 12 and earlier | `READ_EXTERNAL_STORAGE` | `granted` or `denied`, one answer for both. |

The access result has `photos` and `videos`. Photo access is the requirement: without it nothing is scanned. Video access is optional. If the user allows photos but not videos, photos keep working, no video rows are created, and Settings shows a "Photos only" state with an "Allow video access" button. Existing installs see the video prompt on their next scan.

Limited access scans only the items the user selected. Those other items are not marked missing, because they may still exist on the device.

`listPhotoIds` only lists the kinds that are readable. The scanner passes `includeVideos: false` to `markMissingExcept` when video access is not `granted`, so a missing video permission never marks stored videos `media_missing`.

Denial leaves the library unchanged and the screen explains how to allow access.

## Queries

Photos and videos come from one query on `MediaStore.Files` (external volume: `VOLUME_EXTERNAL` from API 29, otherwise `getContentUri("external")`), filtered to `MEDIA_TYPE_IMAGE` and `MEDIA_TYPE_VIDEO` for the kinds that are readable. One sorted query keeps "newest first" correct across both kinds.

- The `_ID` of a file row is the same as in `MediaStore.Images` / `MediaStore.Video`, so rows stored before video support keep their `media_store_id`.
- A photo row gets a `MediaStore.Images.Media` URI (as before) and a video row a `MediaStore.Video.Media` URI.
- A video row also returns `durationMs` (the `duration` column).

Each row returns the MediaStore id, content URI, display name, MIME type, size, width, height, date taken, date modified, and relative path when the platform provides it.

- `DATE_TAKEN` is milliseconds. If it is missing, the plugin uses `DATE_MODIFIED`.
- `DATE_MODIFIED` is stored by Android in seconds. The plugin converts it to milliseconds before it reaches TypeScript.
- `since` on `scanPhotos` is milliseconds and filters `DATE_MODIFIED`.
- API 29+ pages with `QUERY_ARG_LIMIT` and `QUERY_ARG_OFFSET`, sorted by date taken, then date modified, then id, descending.
- API 26–28 pages the same way but sorts by date modified (the taken date is often missing for videos before Android 10).
- API 24–25 uses `LIMIT` / `OFFSET` in the sort order, also by date modified.
- Relative path is included from API 29.

Scanning reads metadata only. Previews (a poster frame for a video) use `ContentResolver.loadThumbnail` from API 29, and `MediaStore.Images.Thumbnails` / `MediaStore.Video.Thumbnails` on older versions. The JPEG is written to the app cache. The original file is not loaded.

## Playing a video

Review and the gallery only ever show the poster frame. When the user taps Play in the full-screen viewer, a `<video>` element streams the original from `Capacitor.convertFileSrc(contentUri)` (Capacitor's content handler; nothing goes through a JS buffer). Closing the viewer stops the stream. This is the one approved exception to "no original files during review". Seeking may not work if the WebView cannot range-read the content URI, and some codecs may not play. The viewer's "Open in video player" button (`PhotoManager.openInPlayer`, an `ACTION_VIEW` intent with read access to that one URI) is the way out.

## Saving from Nextcloud

`CloudDownloads.saveToDevice` saves a photo into `Pictures/PhotoFlow` through `MediaStore.Images` and a video into `Movies/PhotoFlow` through `MediaStore.Video` (Android 10+ only).

## Deletion

`PhotoManager.deletePhoto` and `deletePhotos` are implemented for a later confirmation screen. The review swipe does not call them.

- API 30+ uses `MediaStore.createDeleteRequest`, which asks the user to confirm.
- API 29 uses `ContentResolver.delete` and `RecoverableSecurityException` when Android requires confirmation.
- Older versions use `ContentResolver.delete`.
- A failed delete stays failed for that photo. Nothing is removed with a raw file path.

## TypeScript

`PhotoScanner.checkPermissions()`, `requestPermissions()`, `scanPhotos()`, and `getPhotoThumbnail()` are the app-facing names. `PhotoManager.openInPlayer()` opens a video in another app. On Android they call the Kotlin plugins. In the browser they return fixture photos named `Fixture_001.jpg` and similar, so the review flow can be exercised without a device.

The browser database uses `jeep-sqlite`, which was built with sql.js 1.11.0. `sql.js` is pinned to 1.11.0 so `sql-wasm.wasm` matches that build. A newer wasm file fails to instantiate.
