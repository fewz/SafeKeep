# Design: Remote folders (folder list, backup target, multi-folder gallery)

Plan: `docs/plans/remote-folders.md`. Canvas: "Safekeep Home" (slug `902944b1-1d70-4da9-9222-79743a7c3138`, version `1797008199-03f8`), row **"Nextcloud folders"** (bottom of the canvas).

| Artboard (canvas title) | File | Shows |
|---|---|---|
| Settings · folders, default | `project/SettingsFolders.dc.html` | New install: one `Family` row, target, no remove button |
| Settings · several folders | `project/SettingsFoldersSeveral.dc.html` | `Family` (target), `Private`, root `""` (Gallery only) |
| Settings · folder errors | `project/SettingsFoldersError.dc.html` | Duplicate, invalid `..`, typed `Private/Safekeep`, error status row |
| Settings · 10 folders | `project/SettingsFoldersLimit.dc.html` | Limit reached, Add disabled with a reason |
| Gallery · Nextcloud, 2 folders | `project/GalleryCloudFolders.dc.html` | "Connected · 2 folders", "not found" note, merged months |
| Gallery · Nextcloud, no backups yet | `project/GalleryCloudFoldersEmpty.dc.html` | Empty state copy, target folder not created yet |

Changed artboards:
- **Settings**: the "Remote folder" field is replaced by the default folder list. The board is now 1840 px tall.
- **Gallery · Nextcloud**: the header now reads "Connected · Family/Safekeep".
- **Design rules**: adds rules 9 and 10 and a "Nextcloud folders" section (row anatomy, radio, icons, not-found note). The board is now 5460 px tall, and the Videos row moved down 800 px to make room.

## Concept

- **Typed vs real.** The user types only the parent folder. Under each input, the row shows the path it really becomes (`Family/Safekeep`). This reuses the hint-under-field pattern from today's "Photos are saved as…" line. Why: the user never types `Safekeep` and never sees it doubled.
- **One blue row.** The backup target is the only blue row in the list: Keep border, Keep soft fill, "Backup target" pill. Why: blue means keep, and the target is where kept photos go (rule 1). Other rows are neutral and say "Gallery only".
- **A real radio group.** Native `<input type="radio">` inside `role="radiogroup"`. Why: screen readers say "1 of 3", and arrow keys work without custom code.
- **Remove is ×, not trash.** Why: taking a folder off the list deletes nothing on the server (plan risk 3). The trash icon means "delete files" everywhere else in the app (new rule 10).
- **The gallery note is neutral, not orange.** A missing `Safekeep` subfolder is often expected, for example a target with no uploads yet, and the rest of the gallery still loads. Orange stays for "Could not update" (a sync that failed).

## 1. Settings → Nextcloud: folder list

### Placement
- In `settings.page.html`, replace the `.pf-field` block for "Remote folder" (lines 94–108) with the fieldset below.
- Keep it inside the same `form.pf-card.nextcloud-form`, between "App password" and the `pf-grid-2` with Test connection and Save.
- Save still saves everything; the list is not saved on its own.

### Structure (default state)

```html
<fieldset class="folders" aria-describedby="folders-hint folders-preview">
  <legend class="pf-field__label">Folders</legend>
  <p id="folders-hint" class="pf-field__hint folders__hint">Each folder holds a Safekeep folder. Choose one for new backups.</p>

  <div class="folders__list" role="radiogroup" aria-label="Backup target">
    @for (row of folderRows(); track row.id; let i = $index) {
      <div class="folder-row" [class.folder-row--target]="row.target" [class.folder-row--error]="row.error"
           [class.folder-row--single]="folderRows().length === 1">
        <label class="folder-row__pick">
          <input type="radio" class="pf-radio" name="backup-target"
                 [checked]="row.target" (change)="setTarget(i)"
                 [attr.aria-label]="'Back up to ' + row.path" />
        </label>
        <input class="pf-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"
               placeholder="Top level of Nextcloud"
               [attr.aria-label]="'Folder ' + (i + 1)"
               [attr.aria-describedby]="'folder-meta-' + i"
               [attr.aria-invalid]="!!row.error" ... />
        @if (folderRows().length > 1) {
          <button type="button" class="folder-row__remove" [attr.aria-label]="'Remove folder ' + row.name" (click)="removeFolder(i)">
            <app-icon name="close" [size]="18" [stroke]="2" />
          </button>
        }
        <div class="folder-row__meta" [id]="'folder-meta-' + i">
          @if (!row.invalid) {
            <span class="folder-row__path"><app-icon name="folder" [size]="14" [stroke]="2.2" />{{ row.path }}</span>
            @if (row.target) { <span class="folder-row__tag folder-row__tag--target">Backup target</span> }
            @else if (!row.error) { <span class="folder-row__tag">Gallery only</span> }
          }
          @if (row.error) { <p class="pf-field__warning"><app-icon name="alert" [size]="14" [stroke]="2.2" />{{ row.error }}</p> }
          @if (row.note) { <p class="pf-field__hint">{{ row.note }}</p> }
        </div>
      </div>
    }
  </div>

  <button type="button" class="pf-button pf-button--secondary" [disabled]="folderRows().length >= 10"
          [attr.aria-describedby]="folderRows().length >= 10 ? 'folders-limit' : null" (click)="addFolder()">
    <app-icon name="plus" [size]="18" [stroke]="2.2" /> Add folder
  </button>
  @if (folderRows().length >= 10) {
    <p id="folders-limit" class="pf-field__hint folders__limit">You can list up to 10 folders.</p>
  }

  <p id="folders-preview" class="pf-field__hint">
    New backups go to <strong class="folders__path">{{ remotePreview() }}</strong>. The gallery shows all folders.
    @if (targetChanged()) { Earlier backups stay where they are. }
  </p>
</fieldset>
```

This shows the structure only; the engineer owns the real template and signals.

### Row values (all copy exact)

| Row | Input value | Path line | Tag | Radio `aria-label` | Remove `aria-label` |
|---|---|---|---|---|---|
| Target | `Family` | `Family/Safekeep` | "Backup target" | "Back up to Family/Safekeep" | "Remove folder Family" |
| Other | `Private` | `Private/Safekeep` | "Gallery only" | "Back up to Private/Safekeep" | "Remove folder Private" |
| Root | *(empty, placeholder "Top level of Nextcloud")* | `Safekeep · top level` | "Gallery only" / "Backup target" | "Back up to Safekeep" | "Remove folder (top level)" |
| Typed `Private/Safekeep` | `Private/Safekeep` (left as typed) | `Private/Safekeep` | as above | "Back up to Private/Safekeep" | "Remove folder Private/Safekeep" |

- The path line is `safekeepPath(sanitizeParentFolder(value))`, updated on every keystroke.
- For the typed-`Safekeep` row, the note line under the path reads "Safekeep is added for you." Show it when the raw value, trimmed of slashes, ends in `Safekeep`.
- `remotePreview()` = `<target path>/<year>/<English month>/IMG_…jpg`, for example `Family/Safekeep/2026/December/IMG_…jpg`.
  - Use the month name from `remote-path.ts`, not the number. Today's preview shows `2026/12`, which does not match the real upload path.

### States

| State | Artboard | What changes |
|---|---|---|
| Default (new install, or after migration 8) | Settings · folders, default | One row `Family`, target. No remove button; the input spans two columns (`folder-row--single`). |
| Several | Settings · several folders | Every row has a remove button. Only the target row is blue. |
| Target changed, not saved | (copy only) | The preview hint appends "Earlier backups stay where they are." while the chosen target differs from the saved `baseRemotePath`. |
| Row error | Settings · folder errors | Row gets `folder-row--error`. Input `aria-invalid="true"` (orange border from `.pf-input`). One `pf-field__warning` line. |
| Save with errors | Settings · folder errors | `pf-status--error`, title "Check the folders", detail "Fix the marked folders, then save." Focus the first invalid input. Nothing is saved. |
| Limit (10 rows) | Settings · 10 folders | Add folder is `disabled`, with the caption "You can list up to 10 folders." under it, linked by `aria-describedby`. |
| Saving / testing | (existing) | Unchanged: the status row shows busy, and buttons are disabled through `connectionBusy()`. |
| Offline | (existing) | Unchanged. Editing the list works offline; Save stores locally as today. |

### Validation copy (inline, under the row)

| Case | Message |
|---|---|
| Same path as an earlier row (after cleaning; two empty rows count too) | "This folder is already in the list." (on the later row only) |
| A segment is `.` or `..` | "Use a folder name, not . or .." (path line hidden) |
| Save error from `NextcloudService` not covered above | Status row, existing `toUserMessage` text |

- **When errors show:** a row is checked on blur and on Save. Once a row has shown an error, it is checked live as the user types.
  - Why: a freshly added empty row is the root path, and an instant "already in the list" before the user has typed anything would be noise.
- There is no "no target" error in the UI: a target always exists, because of the add and remove rules below.

### Behaviour that affects the look
- **Add folder** appends an empty, non-target row and focuses its input.
- **Remove:**
  - Focus moves to the next row's input, or to the previous row's input if the last row was removed.
  - If the removed row was the target, the first remaining row becomes the target.
  - A polite live region (`.pf-sr-only`, `role="status"`) says "Removed Family. Nothing is deleted on the server." If the target moved, it adds " Family/Safekeep is now the backup target."
- **Choosing a radio** sets the target; there is no confirm dialog.

### Classes and tokens

New shared class in `photoflow.scss` (generic control, not yet in the system):

```scss
// Radio: 22px circle in a 44px tap area (the label around it supplies the area).
.pf-radio {
  appearance: none;
  flex: none;
  box-sizing: border-box;
  width: 22px;
  height: 22px;
  margin: 0;
  border: 2px solid var(--pf-ink-muted);
  border-radius: 50%;
  background: var(--pf-surface);
  cursor: pointer;

  &:checked {
    border-color: var(--pf-keep);
    background: var(--pf-keep);
    box-shadow: inset 0 0 0 4px var(--pf-surface);
  }

  &:focus-visible {
    outline: 2px solid var(--pf-keep);
    outline-offset: 3px;
  }
}
```

Page classes in `settings.page.scss` (about 1.3 kB; the file is 236 B today, budget 4 kB):

```scss
.folders { margin: 0; padding: 0; border: 0; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.folders legend { padding: 0; }
.folders__hint { margin-top: -4px; }
.folders__list { display: flex; flex-direction: column; gap: 8px; }
.folders__limit { margin-top: -4px; text-align: center; }
.folders__path { color: var(--pf-ink); font-weight: 700; overflow-wrap: anywhere; }

.folder-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 44px;
  gap: 4px 6px;
  align-items: center;
  padding: 6px 6px 10px 2px;
  border: 1px solid var(--pf-line);
  border-radius: 16px;
  background: var(--pf-surface);

  .pf-input { background: var(--pf-surface); }
}
.folder-row--single { grid-template-columns: 44px minmax(0, 1fr); }
.folder-row--target { border-color: var(--pf-keep); background: var(--pf-keep-soft); }
.folder-row--error { border-color: var(--pf-delete-line); background: var(--pf-delete-wash); }
.folder-row__pick { display: grid; place-items: center; width: 44px; height: 44px; cursor: pointer; }
.folder-row__remove {
  appearance: none; display: grid; place-items: center; width: 44px; height: 44px;
  padding: 0; border: 0; border-radius: var(--pf-radius-small); background: none; color: var(--pf-ink-muted); cursor: pointer;
}
.folder-row__meta { grid-column: 2 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; padding-left: 2px; }
.folder-row__meta .pf-field__warning, .folder-row__meta .pf-field__hint { flex-basis: 100%; font-weight: 600; }
.folder-row__path {
  flex: 1; min-width: 0; display: inline-flex; align-items: center; gap: 6px;
  font-size: 12px; font-weight: 600; color: var(--pf-ink-soft); overflow-wrap: anywhere;
  app-icon { color: var(--pf-ink-muted); }
}
.folder-row__tag {
  flex: none; display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 999px;
  background: var(--pf-tint); color: var(--pf-ink-muted); font-size: 11px; font-weight: 600;
}
.folder-row__tag--target { background: var(--pf-surface); color: var(--pf-keep); font-weight: 700; }
```

- Only `.folder-row__meta .pf-field__warning` should be 600; the note `.pf-field__hint` stays 400. Adjust as you like.
- Contrast:
  - Keep `#2F5BEA` on `--pf-keep-soft` and on white: at least 5:1.
  - Muted ink on Tint: 5.0:1.
  - Muted ink as the radio border on white: 6.4:1 (UI needs 3:1).

### Sizes (card inner width 318 px at a 390 px screen)
- Row: 44 px radio cell + input (208 px, or 258 px single) + 44 px remove, 6 px column gap, padding `6 6 10 2`.
- Row height: about 92 px (48 px input + 4 px gap + 22 px meta line).
- Rows are 8 px apart.
- The fieldset uses the card's 14 px gap to its neighbours.

## 2. Gallery → Nextcloud

### Header (`pf-cloud-status`)

| Folders in the list | Title (`.pf-title`) | Caption |
|---|---|---|
| 1 | "Connected · Family/Safekeep" (root: "Connected · Safekeep") | unchanged ("Updated 2 min ago" / "Updating from Nextcloud…") |
| 2 or more | "Connected · 2 folders" | unchanged |
| Sync failed | "Could not update" (unchanged, orange dot) | error text (unchanged) |

- `cloud.folderName()` becomes a label from the list. The word "folder" is no longer appended, because the path says it.
- Long single paths truncate: add to `photoflow.scss`:

```scss
.pf-cloud-status__text .pf-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
```

### "Folder not found" note
- **Where:** directly under the status row, above the `recorded` notice, only when online and the last sync reported missing roots.
- **Markup:**

```html
<div class="pf-notice pf-notice--outline gallery-feedback" role="status">
  <app-icon name="folder" [size]="18" [stroke]="2" />
  <span class="gallery-feedback__text">…copy…</span>
  <button type="button" class="pf-link" (click)="open('/settings')">Edit folders</button>
</div>
```

- **New shared modifier** in `photoflow.scss`. It is needed because `.pf-notice` uses the Paper background, which disappears on the Paper screen:

```scss
.pf-notice--outline {
  padding: 4px 6px 4px 12px;
  border: 1px solid var(--pf-line);
  background: var(--pf-surface);
  color: var(--pf-ink-muted);

  .gallery-feedback__text, & > span { padding: 8px 0; color: var(--pf-ink-soft); }
  strong { color: var(--pf-ink); }
  .pf-link { padding: 0 8px; }
}
```

- **Copy** (path in `<strong>`):

| Case | Text |
|---|---|
| One non-target folder missing | "**Private/Safekeep** was not found. The other folder loaded." (3+ folders: "The other folders loaded.") |
| Target missing | "**Family/Safekeep** was not found. It is created with the first backup." |
| Several missing | "**2 folders** were not found: Private/Safekeep, Old/Safekeep." |
| Every folder missing, list of 1 | Only the target sentence above; the empty state shows below it. |

- A folder that failed with a network error is not "not found". It is covered by the existing "Could not update" state (plan: its cache is kept).

### Empty state (`pf-empty`, `cloud.counts().total === 0`)

| Folders | Title | Body |
|---|---|---|
| 1 | "No backups yet" | "Photos and videos you keep are backed up to **Family/Safekeep** and show up here." |
| 2 or more | "No backups yet" | "Photos and videos you keep are backed up to **Family/Safekeep**. Anything in your 2 folders shows up here." |

- **Loading** (`cloud.syncing()`): 1 folder: "Listing your backup folder." (unchanged); 2 or more: "Listing your folders."
- **Month sections:** one "December 2026" header per month across all folders, newest first. Nothing else changes visually.
- **Header subtitle:** the existing count line. The artboard uses "3,412 items in Nextcloud", per the "Copy: photo, video or item" rule for a total.

## 3. Icons (add to `app-icon`)

| Name | SVG body (24 grid, stroke) | Used |
|---|---|---|
| `plus` | `<path d="M12 5v14M5 12h14"></path>` | Add folder (18 px, stroke 2.2) |
| `folder` | `<path d="M3.5 7.5a2 2 0 0 1 2-2h3.6l2 2h7.4a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"></path>` | Path line (14 px, stroke 2.2), gallery note (18 px, stroke 2) |

- The existing `close` icon is used for remove, and `alert` for row errors.

## 4. Design rules added (Design rules board)
- **9. Show the real path.** Under a folder the user types, show the full path it becomes, such as `Family/Safekeep`. The fixed `Safekeep` folder is never typed.
- **10. Removing is not deleting.** Taking an entry off a list uses the × close icon and deletes nothing. The trash icon only stands for deleting photos or files.
- **"Nextcloud folders" section:** row anatomy (target / Gallery only / error), the radio, the `plus` and `folder` icons, and the neutral not-found note.

## Files
- `docs/design/remote-folders.md` (this spec).
- Canvas, new: the six artboards listed at the top.
- Canvas, changed: `project/Settings.dc.html`, `project/GalleryCloud.dc.html`, `project/StyleGuide.dc.html`, `project/canvas.json` (new row "Nextcloud folders"; Settings and Design rules taller; Videos row moved down).

## Open decisions for the manager
1. **Dismissing the not-found note.** As drawn, it has no OK button and reappears after each sync while the folder is missing. If the user keeps an intentionally empty folder, that may nag. Option: an OK that hides it until the list changes.
2. **Live validation timing.** As specified: on blur and on Save, then live. If the engineer prefers fully live checks, put a new empty row's duplicate check off until its first input.
3. **Reordering.** Not designed (out of the plan). The list keeps insertion order, and the gallery merges by month, so the order only affects Settings.
4. **Device check.** The settings card gets long at 10 folders (about 1,870 px page). Nothing is pinned; Save stays at the end of the card as today.
