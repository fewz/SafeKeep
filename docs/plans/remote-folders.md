# Remote folders (several Nextcloud folders, one backup target)

**Status:** Built 2026-12-12 (approved 2026-12-11). Lint clean, 105 tests pass, web build and `assembleDebug` succeed; Settings list checked in the browser preview. Not tried on a phone. Old `PhotoFlow` backups: the user moves them on the server by hand; the app adds no legacy handling (option A).

## Goal

The user lists one or more Nextcloud folders (for example `Private` and `Family`). Every folder holds a `Safekeep` subfolder. The Nextcloud gallery shows the photos of all of them (`Private/Safekeep` and `Family/Safekeep`). Exactly one folder in the list is the **backup target**: kept photos upload there only. The fixed subfolder is `Safekeep` instead of `PhotoFlow`, and a new install starts with the folder `Family` (so `Family/Safekeep`).

## What the user can do when it is done

1. In Settings → Nextcloud, the single "Remote folder" field is replaced by a **list of folders**.
   - Each row shows the parent folder the user typed (`Private`) and, under it, the real path `Private/Safekeep`.
   - **Add folder** adds a row (a text field). Each row has a remove button.
   - One row is marked **Backup target** (radio choice). The others are labelled "Gallery only".
   - An empty folder means the Nextcloud root: the path is just `Safekeep`. A new install starts with one row, `Family`, as target (`Family/Safekeep`); the user can change or remove it.
2. The user never types `Safekeep`. If they do (`Private/Safekeep`), the app strips the trailing `Safekeep`, so there is no `Private/Safekeep/Safekeep`.
3. Kept photos are saved as `<target>/Safekeep/<year>/<month>/<file>`, for example `Private/Safekeep/2026/March/IMG_1.jpg`. The hint under the list shows that example for the current target.
4. Gallery → Nextcloud lists all folders. Months from different folders are merged into one "March 2026" section, newest first. The header says "Connected · 2 folders" (or the one folder's path).
5. A folder whose `Safekeep` subfolder is missing on the server does not break the gallery: the other folders still load, and a short note says which folder was not found. The backup target's `Safekeep` folder is created on the first upload, as now.
6. A phone photo that is found in any listed folder counts as backed up (the existing "already in Nextcloud" check), not only in the target.

## Approach

- **Store the list in a new column, keep `base_remote_path` as the full target path.**
  - Migration 8: `ALTER TABLE nextcloud_config ADD COLUMN remote_folders TEXT` — a JSON array of parent folders (`["Private","Family"]`, `""` = root).
  - `base_remote_path` keeps holding the **full** target path (`Private/Safekeep`). Why: upload paths (`UploadQueueService.remotePathFor`), Home and Uploads (`host · /path`) and the Kotlin worker (which only reads `upload_jobs.remote_path`) keep working without change. The target is the list entry whose `<entry>/Safekeep` equals `base_remote_path`.
  - Why not a separate table: the list is small (a handful of rows), always read and saved together with the config, and the Kotlin `UploadDatabase` never needs it.
- **The fixed subfolder name is `Safekeep`** (`SAFEKEEP_FOLDER`). **`DEFAULT_REMOTE_FOLDER` becomes `Family`**: the parent folder a new install (and the migration) starts with. Why a constant, not hard-coded in pages: Settings, the migration and `NextcloudService` (empty list fallback) all use the same value.
- **Path helpers in `remote-path.ts`:** `sanitizeParentFolder` (trim, slashes, reject `.`/`..`, strip a trailing `Safekeep`), `safekeepPath(parent)` → `Safekeep` or `Private/Safekeep`. `photoRemotePath` is unchanged (it receives the full target path).
- **Model:** `NextcloudSettings` gets `remoteFolders: string[]` and keeps `baseRemotePath` (target, full). `NextcloudSession` gets `galleryRoots: string[]` (full paths). `NextcloudService.save` validates: at least one folder, no duplicates after cleaning, at most 10, exactly one target.
- **Cloud gallery (`CloudLibraryService.walk`)** loops over every root instead of one `base`. `cloud_folders.path` / `cloud_photos.folder` already hold full month paths, so several roots coexist in the cache without a schema change. A missing root (`listFolder` → null) is skipped and reported; `deleteCloudFoldersExcept(seen)` must not drop the cache of a root that failed with a network error (only of roots that are gone or removed from the list).
  - `sourceKey` includes the sorted list of roots, so changing the list re-syncs.
  - Month sections are grouped by `year, month` instead of by folder path (`cloudSections`, `CloudGallery.months`), so two roots don't show two "March 2026" headers.
- **Existing installs (migration):** the old value (`PhotoFlow`, or whatever the user typed) cannot be written as `<parent>/Safekeep`. Migration 8 sets `remote_folders = '["Family"]'` and `base_remote_path = 'Family/Safekeep'` — the default `Family/Safekeep` folder becomes the target. Photos already uploaded keep their recorded `remote_path` (`PhotoFlow/...`), so `hasVerifiedBackup` still holds and nothing is uploaded again. **The user moves the old `PhotoFlow` folder to `Family/Safekeep` in Nextcloud** (one move in the Nextcloud web UI) so the gallery finds the old backups. See open question 1.

## Parts and how they connect

- Migration + store: `migrations.ts` (v8), `app.constants.ts` (`DATABASE_VERSION = 8`, `SAFEKEEP_FOLDER`), `sqlite-photo.store.ts` and `memory-photo.store.ts` (read/write `remote_folders`), `nextcloud.model.ts`.
- Paths: `core/nextcloud/remote-path.ts` (+ spec).
- Save/validate/session: `core/services/nextcloud.service.ts` (+ spec).
- Gallery listing: `core/services/cloud-library.service.ts` (+ spec), `cloud-photo.model.ts` if sections change shape, `features/gallery/cloud-gallery.ts`, `gallery.page.ts/.html` (header text, "folder not found" note).
- Settings UI: `features/settings/settings.page.ts/.html/.scss` (list editor, target radio, live path preview).
- Uploads: `upload-queue.service.ts` drops the hard-coded `'PhotoFlow'` fallback and uses `SAFEKEEP_FOLDER`.
- Kotlin: no change (worker reads `upload_jobs.remote_path` only) — verify with grep.
- Docs (manager): `CLAUDE.md` lines about the kept `PhotoFlow/` folder, `Plan.MD` Status, `RELEASE.md` when released.

## Design needed?

**Yes, small.** The Settings folder list (rows, add/remove, target radio, "Gallery only" label, path preview) and the gallery's multi-folder header and "folder not found" note are new states not on the "Safekeep Home" canvas. The designer adds them as artboards on the canvas (slug `902944b1-1d70-4da9-9222-79743a7c3138`) and writes `docs/design/remote-folders.md` (states: default `Family` row, several folders, invalid/duplicate entry, empty-root row, missing folder in gallery). Reuses `pf-field`, `pf-input`, `pf-card`, `app-icon`; a "remove" and "add" icon may be new.

## Steps

1. [x] [designer] Settings folder list + gallery multi-folder states on the canvas; spec `docs/design/remote-folders.md`.
2. [x] [engineer] Migration 8, model, store (SQLite + Memory), path helpers, `NextcloudService` validation, with unit tests.
3. [x] [engineer] `CloudLibraryService` multi-root walk, month grouping across roots, missing-root handling, with unit tests.
4. [x] [engineer] Settings list editor and gallery header/note, following the spec.
5. [x] [manager] Update `CLAUDE.md` (PhotoFlow folder note), `Plan.MD` Status.
6. [x] [manager] verify: `npm run lint`, `npm test`, `npm run build`, `npx cap sync android`, `cd android; .\gradlew.bat assembleDebug` (Node from `.tools\` first on PATH). Browser preview of Settings and Gallery → Nextcloud. Not tried on the phone.

## Tests to add

- `remote-path.spec`: `sanitizeParentFolder` (`""`, `/Private/`, `Private/Safekeep` → `Private`, `..` rejected), `safekeepPath`.
- `nextcloud.service.spec`: save with several folders and one target; duplicates; no target; >10 folders; target path stored as `<parent>/Safekeep`.
- `cloud-library.service.spec`: two roots listed and merged; one root missing → other still cached, reported; network error on one root does not wipe its cache; changing the list triggers a re-sync; a phone photo found in a non-target root is recorded as backed up.
- Migration test (if the store tests cover migrations): v7 row → `remote_folders = ["Family"]`, `base_remote_path = 'Family/Safekeep'`.

## Relevant files

- `src/app/core/constants/app.constants.ts:22` — `DEFAULT_REMOTE_FOLDER = 'PhotoFlow'`
- `src/app/core/nextcloud/remote-path.ts:102` — `sanitizeRemoteFolder`, `photoRemotePath`
- `src/app/core/services/nextcloud.service.ts:20` — save/session
- `src/app/core/services/cloud-library.service.ts:177` — `walk`, `sourceKey`
- `src/app/features/gallery/cloud-gallery.ts`, `gallery.page.ts:111`, `gallery.page.html:177,233`
- `src/app/features/settings/settings.page.ts:49,73,280,307`, `settings.page.html:94`
- `src/app/core/services/upload-queue.service.ts:384` — hard-coded `'PhotoFlow'` fallback
- `src/app/core/database/migrations.ts`, `sqlite-photo.store.ts:273`, `memory-photo.store.ts`

## Out of scope

- Moving or renaming folders on the server from the app (no WebDAV MOVE).
- Uploading to more than one folder, or choosing the target per photo.
- Browsing arbitrary Nextcloud folders (folders without `<year>/<month>` layout are not shown).
- Showing which root a photo came from in the viewer (possible later).

## Risks and open questions

1. **Old `PhotoFlow` backups (needs your decision).** After the update the gallery looks in `Safekeep`, not `PhotoFlow`. Options:
   - **A (recommended):** you move `PhotoFlow` → `Family/Safekeep` once in Nextcloud. Simple, no legacy code. Until you do, the Nextcloud gallery is empty, but nothing is lost or uploaded twice.
   - **B:** the app keeps a hidden read-only "legacy `PhotoFlow`" root in the gallery forever. More code and a special case that never goes away.
   - CLAUDE.md currently says the `PhotoFlow/` folder is kept "so existing backups keep matching" — this feature deliberately changes that.
2. **Same photo in two folders** (e.g. in `Private/Safekeep` and `Family/Safekeep`): it shows twice in the gallery, once per folder. Deduplicating by SHA-256 is possible but adds cost; proposed: show both.
3. **Changing the target** later does not move earlier backups; they stay where they are and still show in the gallery as long as the old folder stays in the list. Removing a folder from the list hides its photos from the gallery but never deletes anything on the server.
4. **Sync time** grows with the number of folders (one PROPFIND per year/month per root). Unchanged months are still skipped by etag.
5. Not tried on the phone: uploads still go through the native WorkManager worker; only the path it receives changes.
