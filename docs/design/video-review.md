# Design: review videos as well as photos

Plan: `docs/plans/video-review.md` (approved 2026-12-10, including the play-on-tap rule exception).

This spec covers only what the "PhotoFlow Home" canvas did not have: the video badge, the viewer's video states, the cloud video placeholder, two new icons, the "Photos only" access state and the copy changes. Everything else reuses existing tokens and classes. Light theme only. Blue `--pf-keep` = keep / primary, orange `--pf-delete` = delete / failure. The one-dark-hero-per-screen rule is unchanged: none of this adds a hero.

## Canvas artboards (source of truth for the look)

Design canvas "PhotoFlow UI Design" (`902944b1-1d70-4da9-9222-79743a7c3138`), row "Videos" below the Nextcloud row:

| Artboard file | Shows | Spec section |
|---|---|---|
| `ReviewVideo.dc.html` | Review card with a video (badge, caption, decision buttons). Has the same `swipe` prop as `Review.dc.html`. | 3 |
| `VideoViewer.dc.html` | Phone viewer, Ready state: poster + Play, top bar with Open in video player and Close | 5 |
| `VideoViewerError.dc.html` | Phone viewer, Can't play state | 5 |
| `GalleryVideo.dc.html` | Phone gallery with video tiles, 3 columns (`columns` prop shows 4) | 4 |
| `GalleryVideoSelect.dc.html` | Same gallery in select mode: play mark only, checks top left, action bar | 4 |
| `CloudVideo.dc.html` | Nextcloud video in the cloud viewer, no server preview | 5 |
| `SettingsVideoAccess.dc.html` | Settings scrolled to "Photo and video access", Photos only state | 6 |
| `StyleGuide.dc.html` → section "Video" | Badge spec, corner ownership, `play` / `video` icons, viewer states, copy rules, split scan result | 1, 2, 6 |

Where this spec and an artboard disagree, the artboard wins; tell the designer.

## Concept

- **A video is a photo with a play mark.** It sits in the same card stack, tiles and sheets, and looks the same except for one small dark badge: ▶ plus its length. Nothing else changes, so a video does not feel like a different kind of object that needs a different decision.
  - Why: the user makes the same keep/delete decision for both. A separate look would suggest a separate flow.
- **The badge is a dark translucent chip**, `rgba(21, 23, 28, 0.72)` with white text. It is the same chip as the existing `.mark-tile__size` (radius 999, 11 / 600), so the app has one "neutral info" chip, not two.
  - Why: it reads on any poster frame. It also stays neutral, so it never competes with the blue Kept / white Backed up / orange Delete labels, whose colours carry meaning.
- **Playing only happens in the full-screen viewer, behind an explicit Play button.** The viewer first shows the poster frame (a cached preview, as for a photo). The original file is only opened after the user taps Play. After that, the native `<video controls>` take over.
  - Why: this is the approved rule exception ("only after the user taps play, streamed, never preloaded"). Opening the viewer is not the same as asking to play. The user may only want a bigger look at the poster before swiping.

## Checked against the Design rules board

What the first draft of this spec broke, and the fix applied below:

| Rule on the board / canvas | First draft | Now |
|---|---|---|
| Rule 8 "Stroke icons" | `play` was a filled triangle | Stroke-only triangle. At 12px with stroke 3 it reads as well as the filled one (rendered and compared). Badge glyphs use 2.6–3 stroke, as the canvas photo badges already do. |
| Type scale: Caption 11–12 / 400–600 | Badge text 10 / 700 | 11 / 600 (tile), 13 / 600 (card, Label scale). Matches the size chip on `Deletions.dc.html`. |
| Shape: chips are radius 999 | Badge radius 7 (the status-label shape) | 999. Status labels (Backed up / Kept / Delete) keep their own 7px shape; the neutral info chip is round, like the size chip. |
| Spacing scale 4 / 8 / 12 / 16 / 20 / 24 | Large badge 14px from the corner | 16px (card padding). Tile badges stay at 6px, the inset every tile overlay on the canvas uses. |
| Corner badges line up (`GalleryCloud.dc.html` cloud badge is 22px) | Play-only badge 20px, so it sat 1px off the cloud circle beside it | Play-only badge is a 22px circle, same size as the cloud badge. |
| Rule 6 "One sentence, one action" | Can't play notice had two sentences | One sentence + one button. |
| Rule 7 / tile corners | 3 columns in select mode: a `1:02:03` badge (about 75px) reached the 24px check on a 109px tile | In select mode the badge is the play mark only, at both column counts (see `GalleryVideoSelect.dc.html`). The `gallery.page.scss` rule is gone. |
| Copy: one word for one thing | "Scanning gallery…" | "Scanning photos and videos…": "gallery" also names the Gallery tab. Fits the popup on one line (rendered). |

Checked and already in line: colour meaning (the badge is neutral ink, blue only for the main action, orange never used), one dark hero (none added; the viewer is a full-screen dark dialog like today), 44px tap targets (Open, Close 44px; Play 72px), tabular figures, sentence case, Offline as no change.

---

## 1. New shared classes (`src/theme/photoflow.scss`)

Add the following under "Photo thumbnails". It is about 1.1 kB in the global stylesheet and does not count against component budgets. Canvas: `StyleGuide.dc.html` → Video → "Video badge".

```scss
// Video badge: play mark + length. Top right on tiles, bottom left on the review card.
// Same chip as .mark-tile__size: ink at 72%, radius 999, 11 / 600.
.pf-video-badge {
  position: absolute;
  z-index: 1;
  top: 6px;
  right: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  box-sizing: border-box;
  height: 20px;
  padding: 0 7px 0 6px;
  border-radius: 999px;
  background: rgba(21, 23, 28, 0.72);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  pointer-events: none;
}

// Play mark only: no known length, Nextcloud tiles, and gallery select mode.
// 22px circle, the same size as .pf-cloud-badge, so the two line up.
.pf-video-badge--icon {
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 50%;
}

// Left of the round cloud badge on Nextcloud tiles: 6px inset + 22px badge + 4px gap.
.pf-video-badge--beside-cloud {
  right: 32px;
}

// Review card, marked-photo detail and the cloud viewer stage.
.pf-video-badge--large {
  top: auto;
  right: auto;
  left: 16px;
  bottom: 16px;
  gap: 6px;
  height: 30px;
  padding: 0 12px 0 10px;
  font-size: 13px;
}
```

- Numbers use tabular figures already (`body { font-variant-numeric: tabular-nums }`), so `0:42` → `0:43` does not jitter. No extra rule is needed.
- Tile badge content: `<app-icon name="play" [size]="12" [stroke]="3" />` then the length. Large badge: `[size]="14" [stroke]="2.6"`.
- The badge is always `aria-hidden="true"`. The length goes into the accessible name of the control that holds it (see each section).

Viewer additions, under "Full-screen photo preview":

```scss
// Video in the full-screen viewer (native controls).
.pf-viewer__video {
  flex: 1 1 0;
  min-height: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #0b0c0f;
}

// Big Play button over the poster. The original is only opened after this tap.
.pf-viewer__play {
  appearance: none;
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  margin: -36px 0 0 -36px;
  border: 0;
  border-radius: 50%;
  background: rgba(21, 23, 28, 0.72);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.16);
  color: #ffffff;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: 3px;
  }
}

// "Can't play" / "file missing" / "no preview" message in place of the video.
.pf-viewer__notice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  max-width: 300px;
  margin: auto;
  padding: 0 24px;
  text-align: center;
  font-size: 14px;
  line-height: 1.45;
  color: var(--pf-ink-on-dark-soft);

  p {
    margin: 0;
  }
}

// The one sentence of an error notice (Can't play, File missing). "No preview" stays soft 14px.
.pf-viewer__notice-title {
  font-size: 15px;
  font-weight: 700;
  color: #ffffff;
}

.pf-viewer__notice-icon {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}
```

Changes to existing viewer rules:

- Add `.pf-viewer__open` to the `.pf-viewer__close` selector, so both share the round 44px translucent button. Then add `.pf-viewer__open { right: 64px; }`.
- Add `.pf-viewer__name--wide-actions { right: 128px; }`, so the file name ellipsises before the two buttons.

No page `.scss` change is needed (the old 4-column gallery rule is dropped, see section 4).

No new colour tokens. `rgba(21, 23, 28, 0.72)` is `--pf-ink` at 72%, the value `.mark-tile__size` already uses.

---

## 2. New icons (`app-icon`)

These use the same 24×24 viewBox, `stroke="currentColor"`, round caps and joins, no fill (Design rules rule 8). Add `'play' | 'video'` to `IconName`. Canvas: `StyleGuide.dc.html` → Video → "Icons".

```html
@case ('play') {
  <path d="M8.5 5.5v13L19 12z"></path>
}
@case ('video') {
  <rect x="3" y="6" width="13" height="12" rx="2"></rect>
  <path d="M16 10.5l5-3v9l-5-3z"></path>
}
```

- **`play`** is a stroked triangle. Its centroid is at x = 12, so it looks centred in round buttons and badges. Sizes and strokes: 12 / 3 in tile badges, 14 / 2.6 in the large badge, 32 / 2 in the viewer's Play button. The heavier stroke at small sizes is the same as the canvas photo badges (2.6–3).
- **`video`** is a camera body with a lens wedge, in the same weight as `image`. It is used for the fallbacks and placeholders where `image` is used today, and in the "cannot play" notice.

---

## 3. Review swipe card (`swipe-card.component.ts`) — artboard `ReviewVideo.dc.html`

Layout, video only:

```
┌──────────────────────────────┐
│ [Keep stamp]   [Delete stamp]│  ← stamps stay top left / top right (top: 24px), unchanged
│                              │
│        poster frame          │
│                              │
│ (▶ 0:42)                     │  ← .pf-video-badge.pf-video-badge--large, 16px from bottom left of .pf-swipe__photo
├──────────────────────────────┤
│ VID_2026….mp4         [Has a copy] [⤢] │
│ 4 Dec 2026, 18:12 · 48 MB    │
└──────────────────────────────┘
```

- **Badge**: `<span class="pf-video-badge pf-video-badge--large" aria-hidden="true">`, inside `.pf-swipe__photo`, after the stamps.
  - Placed bottom left (16px / 16px) because the stamps own the top edge while leaning. The "Has a copy" pill is in the info row below, so the three never touch.
  - It has `pointer-events: none`, so a tap or drag that starts on it still swipes or opens the viewer as today.
- **No length known** (`durationMs` is null, for example API 24–28): use `pf-video-badge pf-video-badge--large` with only the play icon. Do not add `--icon`: the large badge stays a 30px pill.
- **Meta caption** for a video: `date · size`. Drop `W × H` and do not repeat the length.
  - Why: the badge already shows the length, and resolution means little when deciding about a video. Size matters more (videos are big), and it stays.
  - Photos are unchanged: `date · size · W × H`.
- **No poster** (thumbnail failed): keep `.pf-swipe__fallback`, with icon `video` instead of `image` at 36px. The badge still shows.
- The card has **no video controls**. Tapping the poster or the expand button opens the viewer, as today.
- **Accessible names** (video only):
  - `article` `aria-label`: `Current video, 42 seconds`. This uses a spoken length: `durationLabel(ms)` → `42 seconds`, `1 minute 5 seconds`, `1 hour 2 minutes`. Without a length it is just `Current video`.
  - Poster `alt`: `Preview of VID_….mp4` (unchanged pattern).
  - Expand button: `Play video full screen` (photo: `View photo full screen`, unchanged).
- **Review page decision buttons** (`review.page.html`): use the current item's noun. These are `Mark video for deletion` / `Keep video` for a video, and unchanged for a photo.

---

## 4. Gallery tiles (`gallery.page.html`, `photo-thumb`, `cloud-thumb`) — artboards `GalleryVideo.dc.html`, `GalleryVideoSelect.dc.html`

Corner map of a tile. Each corner has one owner, so nothing collides:

| Corner | Phone gallery tile | Nextcloud tile | Marked tile (Review deletions) |
|---|---|---|---|
| top left | select check (select mode) | — | select check (select mode) |
| top right | **video badge** (play mark only in select mode) | cloud badge (only in Nextcloud), **play mark** left of it | cloud badge (verified backup) |
| bottom left | Backed up / Kept / Delete label | — | size chip, **▶ prefix for videos** |
| bottom right | — | — | — |

- **Why top right on phone tiles, not bottom right:** the render showed "Backed up" plus "▶ 12:05" overlapping at the 3-column width (about 109px), and "Delete" plus "▶ 0:07" overlapping at 4 columns (about 80px). The top-right corner is free on phone tiles.

### Phone gallery tile

- Inside the `.tile` button, after `app-photo-thumb`:
  `<span class="pf-video-badge" aria-hidden="true"><app-icon name="play" [size]="12" [stroke]="3" />0:42</span>`
- Without a length, **or in select mode**: `pf-video-badge pf-video-badge--icon` with the icon only (bind `[class.pf-video-badge--icon]="selecting() || !photo.durationMs"` and drop the text).
- The badge must sit above `.tile--marked::after` (the 35% dark wash). `z-index: 1` handles that, like `.pf-tile-label`.
- Select mode, both column counts: play mark only. A one-hour length (`1:02:03`, about 75px wide) reaches the 24px check even on a 3-column tile (109px). Outside select mode the top left is free, so the full badge fits at 3 and 4 columns (rendered with `0:07`, `12:05`, `1:02:03`).
- `aria-label` (`tileLabel`), video only: `VID_….mp4, video, 42 seconds, kept. Open full screen; hold to select`. In select mode: `VID_….mp4, video, 42 seconds, kept`.
- `app-photo-thumb` fallback: icon `video` instead of `image` when the item is a video. This needs a new input such as `[video]="true"`; the engineer picks the API.
- Legend: no new legend entry. The play mark explains itself, and the legend row is already full at 375px.

### Nextcloud tile (`cloud-thumb` + gallery cloud branch)

- `CloudPhoto` has no length, so the badge is **play mark only**: `pf-video-badge pf-video-badge--icon`.
  - When the cloud badge is shown (`!photo.onPhone`), add `pf-video-badge--beside-cloud` so it sits left of the black cloud circle.
  - Otherwise it sits top right.
- **Placeholder when the server has no video preview** (common: Nextcloud only makes video previews with ffmpeg enabled):
  - `.pf-thumb__fallback` with icon `video` at 22px stroke 1.9, `--pf-tint` background, `--pf-ink-muted` icon (`StyleGuide.dc.html` → Video → corner ownership, middle tile).
  - It is the same box as the photo fallback, only the icon changes, and the play badge still shows.
  - Why not a dark placeholder: a tint tile already means "no preview" in this app, and a dark one would add a new visual meaning.
- `cloudTileLabel`, video only: `VID_….mp4, video, only in Nextcloud. Open full screen`.

### Marked tile (`deletions.page.html`, `.mark-tile`)

- No separate badge. The existing size chip gets a play prefix: `<span class="mark-tile__size">` + `<app-icon name="play" [size]="11" [stroke]="3" />` + `48 MB`. Add `gap: 4px` to `.mark-tile__size` in `photoflow.scss`, and `padding-left: 6px` when it holds the icon (`.mark-tile__size--video`).
  - Why: all four corners are taken. On this screen size decides more than length, so the size stays and gains the mark.
- Tile `aria-label`: add `video, ` after the file name.

### Delete sheet strip (`delete-sheet.component.ts`)

- For a video, the small round `.pf-sheet__zoom` corner chip shows `play` (`[size]="11" [stroke]="3"`) instead of `expand`. It still means "tap to look", and now also says what it is.
- Button `aria-label`: `Play VID_….mp4 full screen` (photo unchanged: `View … full screen`).

### Marked detail (`deletion-detail.page.html`)

- The large preview (`.detail-photo`) gets `pf-video-badge pf-video-badge--large` bottom left. The existing expand chip stays where it is.
- Caption: `4 Dec 2026 · 48 MB · 0:42 · still on this device`. Here the length is in the text, because the preview is small and this is the last look before deleting.

---

## 5. Full-screen viewer for a video (`photo-viewer.component.ts`) — artboards `VideoViewer.dc.html`, `VideoViewerError.dc.html`

The dark `.pf-viewer` stays as is: a dialog with Escape and Android back to close, and focus on Close at open. For a video the viewer needs to know it is a video, its content URI and its length. The engineer picks the inputs.

**Zoom does not apply to videos.** No pointer handlers or `+ / - / 0` keys on the poster or the `<video>`. The poster `alt` is `Preview of VID_….mp4` (without "Pinch or double tap to zoom").

Top bar, in all video states except "file missing":

```
VID_20261204_181233.mp4 …        [⤴] [✕]
 .pf-viewer__name                 │    └ .pf-viewer__close  (right: 12px)
 + .pf-viewer__name--wide-actions └ .pf-viewer__open   (right: 64px)
```

- `.pf-viewer__open`: icon `external` 20px stroke 2, `aria-label="Open in video player"`. It sends `PhotoManagerPlugin.openInPlayer`.
  - **Approved: always visible** in the top bar (every state except File missing), not only after an error. The plan's risk is that seeking can fail silently in the WebView (no range requests), which fires no error event. The user then needs a way out without waiting for a failure.
  - The same icon as "Open in Nextcloud" keeps one meaning: leaves the app.

### States

| State | What shows | Copy | Notes |
|---|---|---|---|
| **Poster loading** | `.pf-viewer__empty` (as today) | `Loading preview…` | The Play button is already shown, so the user can play before the poster arrives. |
| **Ready** (poster, not playing) — `VideoViewer.dc.html` | Poster `<img class="pf-viewer__image">` (no zoom) + `.pf-viewer__play` centred on the poster, `play` icon 32px stroke 2 | Button `aria-label="Play video, 42 seconds"` | **Original not opened yet.** No `src` on any `<video>` element. |
| **Loading video** (after the Play tap, until `playing` or `canplay`) | Poster stays. The Play button turns into the same 72px circle with `spinner` 32px `.pf-spin`, `disabled` | Live region (visually hidden, `role="status"`): `Loading video…` | Now the `<video>` gets its `src`. |
| **Playing** | `<video class="pf-viewer__video" controls autoplay playsinline [poster]="poster" controlslist="nodownload noremoteplayback" disablepictureinpicture>` replaces poster and Play button | `aria-label="VID_….mp4"` on `<video>` | Native controls: play/pause, seek bar, time, sound, fullscreen. When the video ends, it stays on the last frame with native controls (replay through them). |
| **Can't play** (`error` event on `<video>`, or `play()` rejects with something other than a user-gesture error) — `VideoViewerError.dc.html` | `.pf-viewer__notice` (`role="alert"`): `.pf-viewer__notice-icon` with `video` 28px stroke 1.9; `p.pf-viewer__notice-title`; `pf-button pf-button--primary` with `external` 18px | `This video can’t play here.` then the button `Open in video player` | One sentence, one action (rule 6). Top bar stays. Focus moves to the button. Blue primary because it is the one way forward. |
| **File missing** (open or play fails with "not found", or the row is `mediaMissing`) | `.pf-viewer__notice` with `.pf-viewer__notice-icon` + `alert` 28px, `p.pf-viewer__notice-title`, no button | `This video is no longer on this phone.` | `.pf-viewer__open` is hidden (there is nothing to open). The name uses the default `right: 76px`. |
| **Offline** | No difference | — | The file is local. |

- **Why native `<video controls>`:**
  - It gives a working seek bar, sound, time, fullscreen and rotation for free, with accessibility and keyboard support built in.
  - It adds 0 bytes of component CSS, which matters under the 4 kB budget.
  - On a near-black viewer, the WebView's own controls look at home.
  - Our own controls would add CSS and gesture code, plus a second seek bar to test on devices we cannot reach.
- **Why our own first Play button:** it is the gate for the rule exception. Native controls with `preload="none"` would still let the WebView fetch metadata (part of the original) as soon as `src` is set. With our gate, `src` is only set after the tap.
- **Closing** (Close, Escape, back): pause, then remove `src` and call `load()`, so streaming stops at once. Then emit `closed`.
- **Browser dev mode:** the same states. On web, `.pf-viewer__open` and the error button say `Open in new tab` (`aria-label` the same) and open the object URL.

### Cloud viewer for a video (`cloud-photo-viewer.component.ts`) — artboard `CloudVideo.dc.html`

- There is no in-app streaming, no Play button and no `.pf-viewer__open`. The video is opened in Nextcloud.
- **Preview available:** the server preview shows as a poster (no zoom). In the stage's bottom left, show `pf-video-badge pf-video-badge--large` with the play icon only and no length text (no `--icon` modifier: it stays the 30px pill). It tells the user it is a video and not a still.
- **No preview** (`failed()` is true for a video): in place of `The preview could not be loaded.`, show `.pf-viewer__notice` (`role="status"`, gap 12px) with `.pf-viewer__notice-icon` + `video` 28px and a plain `p` `No preview for this video.` (soft 14px, not the white title). This is not an error tone, because it is normal for Nextcloud.
- **Info sheet facts:** Size shows `182 MB · 1920 × 1080` when the listing has dimensions, else just the size. No length (the listing has none).
- **Info sheet** (`.pf-cloud-info`): layout unchanged. Copy for videos:
  - Hint (online, not on phone): `Saving downloads the video into Movies/PhotoFlow. Open it in Nextcloud to play it.`
  - Hint (offline): `Connect to the internet to save or open this video.`
  - Save success: `Saved to Movies/PhotoFlow on this phone.`
  - Save, browser: `The video was downloaded by the browser.`
  - Save failed fallback: `The video could not be saved. Try again.`
- Dialog `aria-label` (from `photo-viewer`): `Full screen preview of VID_….mp4` is fine and stays.

Accessible names in the phone viewer for a video:

- Dialog: `Video player for VID_….mp4`.
- Close: `Close video`.
- Play: `Play video, 42 seconds`.
- Open: `Open in video player`.

---

## 6. Copy changes

Vocabulary rules, so the engineer can apply them consistently:

- **One known item**: `photo` / `video` from the item (`isVideo`). Example: `This video was not deleted.`
- **A count where the split is known** (a list of rows is in hand): new helper `mediaCount(photos, videos)` → `3 photos`, `1 video`, `2 photos and 1 video`.
- **A count where only a total is known**: `item` / `items`, or drop the noun when a heading already says what it is (`1,234` / `left to sort`).
- **Prose without a number**: `photos and videos`.
- **Upload and save errors**: `file`, because the error is about the file.

Changes, old → new. All are only user-visible strings. Lines without a change are left alone on purpose: they are still true, such as "Photo access is required…", because photo access is what the app requires; video access is optional.

### `src/app/features/home/home.page.html`
| Old | New |
|---|---|
| `photos left to sort` (under the hero number) | `left to sort` |
| `Every photo has a decision.` | `Everything has a decision.` |
| `aria-label="Reviewed photos"` | `aria-label="Review progress"` |
| `{{n}} of {{m}} kept photos are backed up` | `{{n}} of {{m}} kept items are backed up` |
| `Photos you keep are backed up here.` | `Photos and videos you keep are backed up here.` |
| `Add your server so the photos you keep are backed up.` | `Add your server so the photos and videos you keep are backed up.` |
| `{{n}} photos {{in this folder / on this device}}` (rescan row) | `{{n}} items {{in this folder / on this device}}` |
| `Only the photos you selected are visible. PhotoFlow will not treat the rest as deleted.` | `Only the photos and videos you selected are visible. PhotoFlow will not treat the rest as deleted.` |

`No photos yet` (empty hero), `Scan photos` and `Scan for new photos` stay. They are short and not misleading.

### `src/app/components/scan-status/scan-status.component.ts`
| Old | New |
|---|---|
| `Scanning photos…` | `Scanning photos and videos…` (fits the popup on one line; "gallery" would also name the Gallery tab) |
| `aria-label="Scanning photos"` | `aria-label="Scanning photos and videos"` |
| `No new photos` | `No new photos or videos` |
| `{{n}} new photo(s) ready to review` | **Approved: split by kind.** The scanner reports `insertedVideos` next to `inserted`. Only photos: `52 new photos ready to review` / `1 new photo ready to review` (unchanged). Only videos: `3 new videos ready to review` / `1 new video ready to review`. Both: `{{mediaCount}} new`, e.g. `2 photos and 1 video new` — no "ready to review", because the Review button sits next to it and the longer line wraps. Canvas: `StyleGuide.dc.html` → Video → "Scan result". |

### `src/app/features/review/review.page.html`
| Old | New |
|---|---|
| `aria-label="Reviewed photos"` | `aria-label="Review progress"` |
| `aria-label="Mark photo for deletion"` | `Mark {{photo/video}} for deletion` (current item) — `ReviewVideo.dc.html` |
| `aria-label="Keep photo"` | `Keep {{photo/video}}` |
| `There are no photos left to review. Scan again if you added new ones.` | `Nothing left to review. Scan again if you added new photos or videos.` |

### `src/app/components/swipe-card/swipe-card.component.ts`
| Old | New |
|---|---|
| `aria-label="Current photo"` | `Current {{photo/video}}`, plus `, 42 seconds` for a video |
| `aria-label="View photo full screen"` | video: `Play video full screen` |

### `src/app/components/photo-viewer/photo-viewer.component.ts`
See section 5 for the new video copy. Photo copy is unchanged.

### `src/app/features/gallery/gallery.page.html` and `gallery.page.ts`
| Old | New |
|---|---|
| `{{n}} photos · newest first` | `{{n}} items · newest first` |
| `{{n}} photos in Nextcloud` | `{{n}} items in Nextcloud` |
| `Tap photos to select. “Select all” picks every photo in …` | `Tap to select. “Select all” picks everything in …` (`GalleryVideoSelect.dc.html`) |
| `No photos match this filter.` (phone and cloud) | `Nothing matches this filter.` |
| `Show all photos` (phone and cloud) | `Show all` |
| `Listing the photos in your backup folder.` | `Listing your backup folder.` |
| `Photos you keep are backed up to the {{folder}} folder and show up here.` | `Photos and videos you keep are backed up to the {{folder}} folder and show up here.` |
| `{{n}} photo(s)` (Nextcloud month heading count) | `{{n}} item(s)` |
| `{{n}} photo(s) on this phone was/were already in Nextcloud and is/are now Kept and backed up.` | `{{n}} item(s) on this phone was/were already in Nextcloud and is/are now Kept and backed up.` |
| `Backing up {{n}} photo(s).` / `{{n}} photo(s) will upload when you are back online.` (ts) | `mediaCount` of the plan's `toUpload`: `Backing up 2 photos and 1 video.` / `2 photos and 1 video will upload when you are back online.` |
| `Those photos could not be added to the upload queue. Try again.` (ts) | `The selection could not be added to the upload queue. Try again.` |
| `aria-label="Filter photos"` / `"Filter Nextcloud photos"` | unchanged |
| `aria-label` `Show 4 photos per row` / `Show 3 photos per row` | unchanged (a tile is still "a photo" to most people; not worth `items per row`) |
| `loadingText="Loading more photos"` | `Loading more` |
| `tileLabel` / `cloudTileLabel` | add `video, {{durationLabel}}, ` after the file name for videos (section 4) |

`Kept photos back up to Nextcloud` (action bar) and the setup empty state stay. The canvas gallery shows a count next to each day heading (`9 items`); the app has none today. That is a canvas/app gap from before videos, not a change asked for here.

### `src/app/components/backup-sheet/backup-sheet.component.ts`
| Old | New |
|---|---|
| `noun(count)` → `photo` / `photos` (title `Back up {{n}} photos?`, fact `{{n}} photos upload to Nextcloud.`) | `mediaCount` over `plan().toUpload`: `Back up 2 photos and 1 video?`, `2 photos and 1 video upload to Nextcloud.` Note: the number is inside the bold part today. Keep the whole `mediaCount` in `<strong>`. |

### `src/app/components/delete-sheet/delete-sheet.component.ts`
| Old | New |
|---|---|
| `countLabel`: `{{n}} photo(s)` (title `Delete … ?` and button `Delete …`) | `mediaCount` when `photos().length === summary().count`, else `{{n}} item(s)` |
| `aria-label="Photos to delete"` | `To delete` |
| `Tap a photo to check it full screen.` | `Tap one to check it full screen.` |
| `If an upload fails, that photo stays on this device.` | `If an upload fails, that one stays on this device.` |
| `Photos without a backup upload to Nextcloud first.` | `Anything without a backup uploads to Nextcloud first.` |

### `src/app/features/deletions/deletions.page.html` and `deletions.page.ts`
| Old | New |
|---|---|
| `Swipe left while reviewing to mark a photo. The file stays …` | `Swipe left while reviewing to mark a photo or video. The file stays …` |
| `from {{n}} photo(s)` (hero) | `from {{n}} item(s)` |
| `… Photos without a backup upload to Nextcloud first.` (hero) | `… Anything without a backup uploads to Nextcloud first.` |
| `1 photo wasn’t deleted` / `{{n}} photos weren’t deleted` | `mediaCount(failed)` + `wasn’t` / `weren’t deleted` |
| `Marked photos` (grid heading) | `Marked items` |
| `loadingText="Loading marked photos"` | `Loading more` |
| `Those photos could not be deleted. Try again.` (ts) | `They could not be deleted. Try again.` |

### `src/app/features/deletions/deletion-detail.page.html` and `.ts`
| Old | New |
|---|---|
| `Marked photo` (title) | `Marked {{photo/video}}` |
| `Put back returns the photo to review. …` | `Put back returns the {{photo/video}} to review. …` |
| `Photo unavailable` / `This photo is no longer marked for deletion.` | `Not available` / `This is no longer marked for deletion.` (the kind is unknown here) |
| `That photo could not be deleted. Try again.` (ts) | `That {{photo/video}} could not be deleted. Try again.` |
| `View {{name}} full screen` | video: `Play {{name}} full screen` |

### `src/app/core/services/deletion.service.ts`
| Old | New |
|---|---|
| `That photo is no longer marked for deletion.` | `That is no longer marked for deletion.` |
| `Server unreachable. This photo was not deleted.` / `Uploads are paused. This photo was not deleted.` / `The backup failed. This photo was not deleted.` / `The photo could not be deleted. Try again.` | Same with `{{photo/video}}` from the row. These are stored as `deleteError` and shown on that row's tile or detail. |
| `summary()`: `No photos were deleted.` / `This photo was not deleted.` / `Deleted {{n}} photo(s).` / `{{n}} photo(s) were not deleted.` | `Nothing was deleted.` / `This {{photo/video}} was not deleted.` (a single known row) / `Deleted {{mediaCount}}.` / `{{mediaCount}} {{was/were}} not deleted.` The rows are in hand during deletion. If the engineer finds they are not, use `item(s)`. |
| `confirmMessage()` | Not used by the UI (only its spec). Leave it, or apply `item(s)`. Engineer's call. |

### `src/app/features/uploads/uploads.page.html` and `uploads.page.ts`
| Old | New |
|---|---|
| `{{photo/photos}} left` (under the hero number) | `left to back up` |
| `aria-label="Kept photos backed up"` | `aria-label="Backup progress"` |
| `{{n}} of {{m}} kept photos backed up` | `{{n}} of {{m}} kept items backed up` |
| `Photos you keep while reviewing, or back up from the gallery, show up here.` | `Photos and videos you keep while reviewing, or back up from the gallery, show up here.` |
| fallback row name `'Photo'` (ts) | `'File'` |

### `src/app/features/settings/settings.page.html` and `settings.page.ts`
| Old | New |
|---|---|
| `Photos are saved as {{path}}` | `Photos and videos are saved as {{path}}` |
| `Marked photos are uploaded first. If Nextcloud can’t be reached, they stay on this device.` | `Marked photos and videos are uploaded first. If Nextcloud can’t be reached, they stay on this device.` |
| `Reviewing works offline. Kept photos upload when the server can be reached.` | `Reviewing works offline. Kept photos and videos upload when the server can be reached.` |
| Section title `Photo access` (native) | `Photo and video access` (web `Photo folder` stays) |
| `PhotoFlow reads photos through Android MediaStore. It only asks when you scan, and never opens the original file until upload.` | `PhotoFlow reads photos and videos through Android MediaStore. It only asks when you scan, and opens an original file only to upload it or to play a video you tap.` **This change is required.** The old sentence becomes false with the rule exception. |
| `accessLabel` `All photos` | `All photos and videos` |
| `accessLabel` `Selected photos only` | `Selected items only` |
| **Approved new state:** photos granted, videos not | See "Photos only state" below. |
| `Finds new photos, keeps earlier decisions` | `Finds new photos and videos, keeps earlier decisions` |
| `Folder ready. Rescan photos to load it.` | unchanged (the button is still called "Rescan photos") |

#### Photos only state — artboard `SettingsVideoAccess.dc.html`

Shown when images are granted (all or selected) and videos are not (`videos` in the access result is `denied`). Native only.

- Head row: `pf-icon-tile` with `image` (unchanged), title `Photos only`, `pf-pill` in the limited look (tint background, `pf-dot pf-dot--idle`), text `Limited`.
- `pf-body-muted`: the MediaStore sentence above (unchanged in this state).
- A second line in ink, 13 / 600 (`pf-body` + `font-weight: 600`; no new class if `pf-body` exists, else inline in the page scss): `Video access is off, so videos are not scanned.`
- `pf-button pf-button--primary` `Allow video access` → requests `READ_MEDIA_VIDEO`. If Android no longer shows the dialog (denied twice), open the app's system settings instead, as `Allow photo access` does today.
- `pf-button pf-button--secondary` `Open system settings` (unchanged).
- Order inside the card: head, MediaStore sentence, video line, Allow video access, Open system settings, then the existing feedback line.
- Selected photos + videos denied: title `Selected items only` wins; still show the video line and the button.

### Upload and save errors (photo → file)
| File | Old | New |
|---|---|---|
| `src/app/core/errors/app-error.ts` (upload error default) | `The photo could not be uploaded. Try again.` | `The file could not be uploaded. Try again.` |
| `src/app/core/services/upload-queue.service.ts` (fallback) | same | same |
| `android/.../upload/UploadWorker.kt` (2×) | same | same |
| `android/.../plugins/NextcloudWebDavPlugin.kt` (upload, 2×) | same | same |
| `android/.../plugins/NextcloudWebDavPlugin.kt` (save, 2×) | `The photo could not be saved.` | `The file could not be saved.` |
| `android/.../nextcloud/CloudDownloads.kt` | `Saving photos from Nextcloud needs Android 10 or newer.` | `Saving from Nextcloud needs Android 10 or newer.` |
| `android/.../nextcloud/CloudDownloads.kt` | `The photo could not be saved.` (4×) | `The file could not be saved.` |
| `android/.../nextcloud/CloudDownloads.kt` | `This photo is no longer in Nextcloud.` / `The photo could not be downloaded from Nextcloud.` | `This file is no longer in Nextcloud.` / `The file could not be downloaded from Nextcloud.` |
| `android/.../nextcloud/WebDavClient.kt` (3×) | `The photo could not be read.` | `The file could not be read.` |
| `src/app/core/plugins/nextcloud-webdav.web.ts` (2×) | `The photo could not be read. Choose the folder again.` | `The file could not be read. Choose the folder again.` |
| `src/app/core/services/cloud-library.service.ts` | `You are offline. Connect to save this photo.` | `You are offline. Connect to save it.` |
| `src/app/components/cloud-photo-viewer/cloud-photo-viewer.component.ts` | `The photo was downloaded by the browser.` / `The photo could not be saved. Try again.` / `Connect to the internet to save or open this photo.` / `Saving downloads the original into Pictures/PhotoFlow.` / `Saved to Pictures/PhotoFlow on this phone.` | Use the item noun, and `Movies/PhotoFlow` for videos (section 5). Photos are unchanged. |
| `android/.../plugins/PhotoManagerPlugin.kt` | `This Android version could not ask to delete the photo.` | `This Android version could not ask to delete the file.` |
| `src/app/core/plugins/web-photo-library.ts` | `That photo is no longer in the chosen folder.` / `The photo could not be deleted.` | `That file is no longer in the chosen folder.` / `The file could not be deleted.` |
| `android/app/src/main/res/values/strings.xml` `backup_notification` | `Backing up photos` | `Backing up to Nextcloud` |

Left alone on purpose:

- `Photo access is required …`, in `app-error.ts`, `photo-scanner.service.ts` and `PhotoScannerPlugin.kt`. Photo access is still the requirement, and video access is optional.
- `The photo library could not be read. Try again.` "Photo library" is the common name for the phone's gallery.
- The thumbnail plugin messages, because they are never shown (the fallback icon is shown instead).
- `No photos were provided.`, a developer error.

---

## Files

- Made: `docs/design/video-review.md` (this spec).
- For the engineer to change, as described above:
  - `src/theme/photoflow.scss`: new classes, `.pf-viewer__open`, `.pf-viewer__name--wide-actions`, `.pf-viewer__notice-title`, `.mark-tile__size` gap.
  - `src/app/components/icon/icon.component.ts`: `play` and `video`.
  - The components and pages listed in section 6.
  - New helpers next to `formatDuration`: `durationLabel(ms)` (spoken length) and `mediaCount(photos, videos)`.

- Canvas (design artifact, by the designer): new artboards listed under "Canvas artboards", the "Video" section on `StyleGuide.dc.html`, and the "Videos" row in `canvas.json`.

## Decisions already approved by the user

1. Scan result split by kind (`insertedVideos`) — section 6, scan-status.
2. Settings "Photos only" state with `Allow video access` — section 6, Settings.
3. No per-kind totals on Home: totals say "items".
4. "Open in video player" always visible in the viewer's top bar.

## Open questions

1. **Phone viewer vs. canvas viewer.** The canvas has no artboard for the phone photo viewer. Its only viewer, `CloudViewer.dc.html`, has a back arrow on the left in a 14px-radius `#2C3039` button, a centred name and date, and Ink `#15171C` behind. The app's `.pf-viewer` has the name on the left, round translucent buttons on the right and `#0B0C0F` behind. The video artboards follow the app (`VideoViewer*.dc.html`) and `CloudVideo.dc.html` follows the canvas, so the two differ on the canvas, just as they already differ between canvas and app. Not changed here: deciding which one is right is a separate change.
2. **Selection check colour.** `GalleryVideoSelect.dc.html` uses blue (keep) for the checked state, as the app does. `Deletions.dc.html` uses orange there because that screen is about deleting. Both fit rule 1, noted only so nobody "fixes" one to match the other.
