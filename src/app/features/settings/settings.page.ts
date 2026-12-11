import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, Injector, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { ViewWillEnter } from '@ionic/angular';
import { IonContent, IonHeader, IonToolbar } from '@ionic/angular';

import { IconComponent } from '../../components/icon/icon.component';
import { APP_VERSION, DEFAULT_REMOTE_FOLDER, MAX_REMOTE_FOLDERS, SAFEKEEP_FOLDER } from '../../core/constants/app.constants';
import { AppError, toUserMessage } from '../../core/errors/app-error';
import { PhotoAccess } from '../../core/models/photo.model';
import { monthName, safekeepPath, sanitizeParentFolder, usesPlainHttp } from '../../core/nextcloud/remote-path';
import { CapacitorMediaLibrary } from '../../core/plugins/capacitor-media-library';
import { primeWebPhotoAccess } from '../../core/plugins/web-photo-library';
import { PhotoRepository } from '../../core/repositories/photo.repository';
import { DeletionService } from '../../core/services/deletion.service';
import { NextcloudService } from '../../core/services/nextcloud.service';
import { PhotoScannerService } from '../../core/services/photo-scanner.service';
import { SecureCredentialStore } from '../../core/services/secure-credential.store';
import { ThumbnailService } from '../../core/services/thumbnail.service';
import { UploadQueueService } from '../../core/services/upload-queue.service';

type StatusTone = 'idle' | 'busy' | 'ok' | 'error';

interface ConnectionStatus {
  tone: StatusTone;
  title: string;
  detail: string;
}

/** A folder row as typed. `live`: an error was shown once, so the row is checked on every keystroke. */
interface FolderEdit {
  id: number;
  value: string;
  live: boolean;
}

export interface FolderRow {
  id: number;
  value: string;
  target: boolean;
  /** Real path, for example `Family/Safekeep`. */
  path: string;
  /** Path line: the root reads "Safekeep · top level". */
  pathLabel: string;
  /** Name for the radio and remove buttons. */
  name: string;
  /** Why the row is not valid, whether or not it is shown yet. */
  problem: string | null;
  /** The problem, once it is due to be shown. */
  error: string | null;
  note: string | null;
}

const FOLDER_DUPLICATE = 'This folder is already in the list.';
const FOLDER_DOTS = 'Use a folder name, not . or ..';

class FoldersInvalidError extends Error {}

interface Feedback {
  text: string;
  error: boolean;
}

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
  imports: [IonHeader, IonToolbar, IonContent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage implements ViewWillEnter {
  readonly web = Capacitor.getPlatform() === 'web';
  readonly appVersion = APP_VERSION;
  readonly concurrencyOptions = [1, 2] as const;

  readonly serverUrl = signal('');
  readonly username = signal('');
  readonly appPassword = signal('');
  readonly folderEdits = signal<FolderEdit[]>([{ id: 1, value: DEFAULT_REMOTE_FOLDER, live: false }]);
  readonly targetId = signal(1);
  /** Backup target path as last saved, to tell the user earlier backups stay put. */
  readonly savedTarget = signal<string | null>(null);
  /** Read aloud after a folder is removed. */
  readonly folderAnnouncement = signal('');
  readonly maxFolders = MAX_REMOTE_FOLDERS;
  readonly configured = signal(false);
  readonly passwordSaved = signal(false);
  readonly connectionBusy = signal(false);
  readonly authFailed = signal(false);
  /** Result of the last Save or Test connection on this screen. Cleared when a field changes. */
  readonly lastCheck = signal<ConnectionStatus | null>(null);

  readonly backupBeforeDelete = signal(true);
  readonly concurrency = signal(1);

  readonly access = signal<PhotoAccess>('denied');
  readonly videoAccess = signal<PhotoAccess>('denied');
  /** Photos can be read but videos cannot (Android only). */
  readonly photosOnly = computed(() => !this.web && this.access() !== 'denied' && this.videoAccess() === 'denied');
  readonly accessFeedback = signal<Feedback | null>(null);
  readonly libraryBusy = signal(false);
  readonly libraryFeedback = signal<Feedback | null>(null);
  readonly databaseVersion = signal(0);

  readonly usesHttp = computed(() => usesPlainHttp(this.serverUrl()));
  readonly folderRows = computed<FolderRow[]>(() => {
    const edits = this.folderEdits();
    const target = this.targetId();
    const earlier = new Set<string>();
    return edits.map((edit) => {
      const cleaned = sanitizeParentFolder(edit.value);
      let problem: string | null = null;
      if (cleaned === null) {
        problem = FOLDER_DOTS;
      } else if (earlier.has(cleaned)) {
        problem = FOLDER_DUPLICATE;
      } else {
        earlier.add(cleaned);
      }
      const path = cleaned === null ? '' : safekeepPath(cleaned);
      const typed = edit.value.trim();
      const last = typed.replace(/\\/g, '/').split('/').filter((part) => part.trim()).pop()?.trim().toLowerCase();
      return {
        id: edit.id,
        value: edit.value,
        target: edit.id === target,
        path,
        pathLabel: cleaned === '' ? `${SAFEKEEP_FOLDER} · top level` : path,
        name: typed || '(top level)',
        problem,
        error: edit.live ? problem : null,
        note: cleaned !== null && last === SAFEKEEP_FOLDER.toLowerCase() ? `${SAFEKEEP_FOLDER} is added for you.` : null,
      };
    });
  });
  /** Full path of the backup target, or the default when the target row cannot be read. */
  readonly targetPath = computed(
    () => this.folderRows().find((row) => row.target && !row.problem)?.path || safekeepPath(DEFAULT_REMOTE_FOLDER),
  );
  readonly targetChanged = computed(() => this.savedTarget() !== null && this.savedTarget() !== this.targetPath());
  readonly remotePreview = computed(() => {
    const now = new Date();
    return `${this.targetPath()}/${now.getFullYear()}/${monthName(now.getMonth())}/IMG_…jpg`;
  });
  readonly status = computed<ConnectionStatus>(() => {
    const check = this.lastCheck();
    if (check) {
      return check;
    }
    if (!this.configured()) {
      return { tone: 'idle', title: 'Not set up', detail: 'Add your server, username and app password.' };
    }
    if (!this.passwordSaved()) {
      return { tone: 'idle', title: 'App password missing', detail: 'Add an app password to connect.' };
    }
    return { tone: 'idle', title: 'Not checked yet', detail: 'Test the connection to make sure backups reach the server.' };
  });

  private readonly photos = inject(PhotoRepository);
  private readonly scanner = inject(PhotoScannerService);
  private readonly media = inject(CapacitorMediaLibrary);
  private readonly thumbnails = inject(ThumbnailService);
  private readonly nextcloud = inject(NextcloudService);
  private readonly credentials = inject(SecureCredentialStore);
  private readonly deletion = inject(DeletionService);
  private readonly uploads = inject(UploadQueueService);
  private readonly injector = inject(Injector);
  private nextFolderId = 2;

  ionViewWillEnter(): void {
    void this.refresh();
  }

  edit(field: 'serverUrl' | 'username' | 'appPassword', event: Event): void {
    this[field].set((event.target as HTMLInputElement).value);
    this.lastCheck.set(null);
    this.authFailed.set(false);
  }

  setFolder(id: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.folderEdits.update((edits) => edits.map((edit) => (edit.id === id ? { ...edit, value } : edit)));
    this.lastCheck.set(null);
  }

  /** Checks a row when the user leaves it; from then on a row with an error is checked live. */
  checkFolder(id: number): void {
    const row = this.folderRows().find((item) => item.id === id);
    if (row?.problem) {
      this.markLive([id]);
    }
  }

  setTarget(id: number): void {
    this.targetId.set(id);
    this.lastCheck.set(null);
  }

  addFolder(): void {
    if (this.folderEdits().length >= MAX_REMOTE_FOLDERS) {
      return;
    }
    const id = this.nextFolderId++;
    this.folderEdits.update((edits) => [...edits, { id, value: '', live: false }]);
    this.lastCheck.set(null);
    this.focusFolder(id);
  }

  removeFolder(id: number): void {
    const edits = this.folderEdits();
    const index = edits.findIndex((edit) => edit.id === id);
    if (index < 0 || edits.length < 2) {
      return;
    }
    const row = this.folderRows()[index];
    const rest = edits.filter((edit) => edit.id !== id);
    const wasTarget = this.targetId() === id;
    const nextTarget = wasTarget ? (rest[0]?.id ?? id) : this.targetId();
    this.folderEdits.set(rest);
    this.targetId.set(nextTarget);
    this.lastCheck.set(null);
    this.focusFolder((rest[index] ?? rest[index - 1])?.id);
    const nextPath = this.folderRows().find((item) => item.id === nextTarget)?.path;
    this.folderAnnouncement.set(
      `Removed ${row?.name ?? 'folder'}. Nothing is deleted on the server.` +
        (wasTarget && nextPath ? ` ${nextPath} is now the backup target.` : ''),
    );
  }

  async save(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.connectionBusy()) {
      return;
    }
    this.connectionBusy.set(true);
    try {
      await this.persistNextcloud();
      this.lastCheck.set({
        tone: 'idle',
        title: 'Saved',
        detail: this.passwordSaved() ? 'Test the connection to check it.' : 'Add an app password to connect.',
      });
    } catch (error) {
      this.lastCheck.set(
        error instanceof FoldersInvalidError
          ? { tone: 'error', title: 'Check the folders', detail: error.message }
          : {
              tone: 'error',
              title: 'Not saved',
              detail: toUserMessage(error, 'Nextcloud settings could not be saved.'),
            },
      );
    } finally {
      this.connectionBusy.set(false);
    }
  }

  async testConnection(): Promise<void> {
    if (this.connectionBusy()) {
      return;
    }
    this.connectionBusy.set(true);
    this.authFailed.set(false);
    this.lastCheck.set({ tone: 'busy', title: 'Testing connection…', detail: 'This can take a few seconds.' });
    try {
      await this.persistNextcloud();
      await this.nextcloud.testConnection();
      const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(new Date());
      this.lastCheck.set({ tone: 'ok', title: 'Connected', detail: `Checked at ${time}` });
    } catch (error) {
      if (error instanceof FoldersInvalidError) {
        this.lastCheck.set({ tone: 'error', title: 'Check the folders', detail: error.message });
        return;
      }
      const auth = error instanceof AppError && error.code === 'nextcloud_auth';
      this.authFailed.set(auth);
      this.lastCheck.set({
        tone: 'error',
        title: auth ? 'Authentication failed' : 'Connection failed',
        detail: toUserMessage(error, 'The Nextcloud server could not be reached.'),
      });
    } finally {
      this.connectionBusy.set(false);
    }
  }

  async toggleBackupBeforeDelete(): Promise<void> {
    const enabled = !this.backupBeforeDelete();
    this.backupBeforeDelete.set(enabled);
    await this.deletion.setBackupBeforeDelete(enabled);
  }

  async setConcurrency(value: number): Promise<void> {
    this.concurrency.set(await this.uploads.setConcurrency(value));
  }

  async allowAccess(): Promise<void> {
    primeWebPhotoAccess(this.web);
    this.accessFeedback.set(null);
    try {
      const status = await this.media.requestPermissions(this.web ? { pick: true } : {});
      this.access.set(status.photos);
      this.videoAccess.set(status.videos ?? status.photos);
      if (status.photos === 'granted' && this.web) {
        this.accessFeedback.set({ text: 'Folder ready. Rescan media to load it.', error: false });
      } else if (status.photos === 'denied') {
        this.accessFeedback.set({
          text: this.web ? 'No folder was chosen.' : 'Photo access is still off. You can allow it in system settings.',
          error: true,
        });
      }
    } catch (error) {
      this.accessFeedback.set({ text: toUserMessage(error, 'Photo access could not be requested.'), error: true });
    }
  }

  async allowVideoAccess(): Promise<void> {
    this.accessFeedback.set(null);
    const startedAt = Date.now();
    try {
      const status = await this.media.requestPermissions({});
      this.access.set(status.photos);
      this.videoAccess.set(status.videos ?? status.photos);
      if ((status.videos ?? status.photos) === 'denied') {
        this.accessFeedback.set({
          text: 'Video access is still off. You can allow it in system settings.',
          error: true,
        });
        // Android answers at once, without a dialog, after the user said no twice.
        if (Date.now() - startedAt < 400) {
          await this.media.openAppSettings();
        }
      }
    } catch (error) {
      this.accessFeedback.set({ text: toUserMessage(error, 'Video access could not be requested.'), error: true });
    }
  }

  async openSystemSettings(): Promise<void> {
    await this.media.openAppSettings();
  }

  async rescan(): Promise<void> {
    primeWebPhotoAccess();
    this.libraryBusy.set(true);
    this.libraryFeedback.set(null);
    try {
      const summary = await this.scanner.scan();
      this.access.set(summary.access);
      this.videoAccess.set(summary.videoAccess);
      this.libraryFeedback.set({
        text: `Scan finished. Added ${summary.inserted}, updated ${summary.updated}.`,
        error: false,
      });
    } catch (error) {
      this.libraryFeedback.set({
        text: toUserMessage(error, 'The photo library could not be read. Try again.'),
        error: true,
      });
    } finally {
      this.libraryBusy.set(false);
    }
  }

  async clearCache(): Promise<void> {
    this.libraryBusy.set(true);
    this.libraryFeedback.set(null);
    try {
      await this.thumbnails.clearCache();
      this.libraryFeedback.set({ text: 'Thumbnail cache cleared.', error: false });
    } catch (error) {
      this.libraryFeedback.set({
        text: toUserMessage(error, 'The thumbnail cache could not be cleared.'),
        error: true,
      });
    } finally {
      this.libraryBusy.set(false);
    }
  }

  accessLabel(): string {
    if (this.web) {
      return this.access() === 'granted' ? 'Folder chosen' : 'No folder chosen';
    }
    switch (this.access()) {
      case 'granted':
        return this.photosOnly() ? 'Photos only' : 'All photos and videos';
      case 'limited':
        return 'Selected items only';
      default:
        return 'Not allowed';
    }
  }

  accessPill(): string {
    switch (this.access()) {
      case 'granted':
        return this.photosOnly() ? 'Limited' : 'Allowed';
      case 'limited':
        return 'Limited';
      default:
        return 'Off';
    }
  }

  private markLive(ids: number[]): void {
    this.folderEdits.update((edits) => edits.map((edit) => (ids.includes(edit.id) ? { ...edit, live: true } : edit)));
  }

  private focusFolder(id: number | undefined): void {
    if (id === undefined) {
      return;
    }
    afterNextRender(() => document.getElementById(`folder-input-${id}`)?.focus(), { injector: this.injector });
  }

  private async persistNextcloud(): Promise<void> {
    const invalid = this.folderRows().filter((row) => row.problem);
    if (invalid.length > 0) {
      this.markLive(invalid.map((row) => row.id));
      this.focusFolder(invalid[0]?.id);
      throw new FoldersInvalidError('Fix the marked folders, then save.');
    }
    const rows = this.folderRows();
    await this.nextcloud.save({
      serverUrl: this.serverUrl(),
      username: this.username(),
      folders: rows.map((row) => row.value),
      targetIndex: Math.max(0, rows.findIndex((row) => row.target)),
      appPassword: this.appPassword(),
    });
    const settings = await this.photos.getNextcloudSettings();
    if (settings) {
      this.applyFolders(settings.remoteFolders, settings.baseRemotePath);
    }
    this.appPassword.set('');
    this.configured.set(true);
    this.passwordSaved.set(await this.credentials.hasAppPassword());
    if (this.passwordSaved()) {
      // Uploads that failed while the server or password was missing or wrong get another try.
      await this.uploads.retryFailed();
    }
  }

  /** Shows the saved folder list; the target is the row whose Safekeep folder is the saved target. */
  private applyFolders(folders: readonly string[], target: string | null): void {
    const list = folders.length > 0 ? folders : [DEFAULT_REMOTE_FOLDER];
    const edits = list.map((value, index) => ({ id: this.nextFolderId + index, value, live: false }));
    this.nextFolderId += edits.length;
    const targetEdit = edits.find((edit) => safekeepPath(edit.value) === target) ?? edits[0]!;
    this.folderEdits.set(edits);
    this.targetId.set(targetEdit.id);
    this.savedTarget.set(target);
  }

  private async refresh(): Promise<void> {
    const [databaseVersion, permissions, settings, passwordSaved, backupBeforeDelete, concurrency] =
      await Promise.all([
        this.photos.databaseVersion(),
        this.media.checkPermissions(),
        this.photos.getNextcloudSettings(),
        this.credentials.hasAppPassword(),
        this.deletion.backupBeforeDelete(),
        this.uploads.concurrency(),
      ]);
    this.databaseVersion.set(databaseVersion);
    this.access.set(permissions.photos);
    this.videoAccess.set(permissions.videos ?? permissions.photos);
    this.serverUrl.set(settings?.serverUrl ?? '');
    this.username.set(settings?.username ?? '');
    this.applyFolders(settings?.remoteFolders ?? [DEFAULT_REMOTE_FOLDER], settings?.baseRemotePath ?? null);
    this.configured.set(Boolean(settings?.serverUrl && settings.username));
    this.passwordSaved.set(passwordSaved);
    this.appPassword.set('');
    this.backupBeforeDelete.set(backupBeforeDelete);
    this.concurrency.set(concurrency);
  }
}
