import { signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { SCAN_PAGE_SIZE, SETTING_LAST_SCAN_ACCESS } from '../constants/app.constants';
import { MediaPermissionError, MediaStoreError } from '../errors/app-error';
import { PhotoAccess, isVideo } from '../models/photo.model';
import { MediaLibrary } from '../plugins/media-library';
import { PhotoRepository } from '../repositories/photo.repository';
import { Logger } from './logger.service';

export interface ScanSummary {
  /** New rows, photos and videos together. */
  inserted: number;
  /** How many of `inserted` are videos. */
  insertedVideos: number;
  updated: number;
  access: PhotoAccess;
  videoAccess: PhotoAccess;
}

/** Shown by the scan popup. `found` counts photos read so far in this run. */
export interface ScanStatus {
  state: 'idle' | 'scanning' | 'done';
  found: number;
  inserted: number;
  insertedVideos: number;
  hidden: boolean;
}

const IDLE_STATUS: ScanStatus = { state: 'idle', found: 0, inserted: 0, insertedVideos: 0, hidden: false };

export class PhotoScannerService {
  readonly status = signal<ScanStatus>(IDLE_STATUS);
  private running: Promise<ScanSummary> | null = null;

  constructor(
    private readonly media: MediaLibrary,
    private readonly photos: PhotoRepository,
    private readonly logger: Logger,
    private readonly pageSize = SCAN_PAGE_SIZE,
  ) {}

  /** Starts a scan, or joins the one already running. */
  scan(): Promise<ScanSummary> {
    if (!this.running) {
      this.running = this.run().finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  /** Hides the popup; a running scan keeps going. */
  dismissStatus(): void {
    const status = this.status();
    this.status.set(status.state === 'scanning' ? { ...status, hidden: true } : IDLE_STATUS);
  }

  private async run(): Promise<ScanSummary> {
    this.status.set({ ...IDLE_STATUS, state: 'scanning' });
    try {
      const summary = await this.scanLibrary();
      this.status.set({
        state: 'done',
        found: this.status().found,
        inserted: summary.inserted,
        insertedVideos: summary.insertedVideos,
        hidden: false,
      });
      return summary;
    } catch (error) {
      this.status.set(IDLE_STATUS);
      throw error;
    }
  }

  private async scanLibrary(): Promise<ScanSummary> {
    const permission = await this.media.requestPermissions();
    await this.photos.setSetting(SETTING_LAST_SCAN_ACCESS, permission.photos);
    if (permission.photos === 'denied') {
      this.logger.warn('PhotoScanner', 'Photo permission denied');
      throw new MediaPermissionError(
        Capacitor.getPlatform() === 'web'
          ? 'Choose a photo folder to scan. PhotoFlow only reads the folder you pick.'
          : 'Photo access is required to scan this device. You can allow it in system settings.',
      );
    }

    let offset = 0;
    const videoAccess = permission.videos ?? permission.photos;
    let inserted = 0;
    let insertedVideos = 0;
    let updated = 0;
    try {
      for (;;) {
        const page = await this.media.scanPhotos({ limit: this.pageSize, offset });
        if (page.photos.length === 0) {
          break;
        }
        for (const photo of page.photos) {
          const result = await this.photos.upsertFromScan(photo);
          if (result === 'inserted') {
            inserted += 1;
            if (isVideo(photo)) {
              insertedVideos += 1;
            }
          } else {
            updated += 1;
          }
        }
        offset += page.photos.length;
        this.status.update((status) => ({ ...status, found: offset }));
        if (page.photos.length < this.pageSize) {
          break;
        }
      }

      if (permission.photos === 'granted') {
        const ids = await this.media.listPhotoIds();
        // Without video access the id list has no videos; their rows must not be marked missing.
        await this.photos.markMissingExcept(ids.ids, { includeVideos: videoAccess === 'granted' });
      }
      await this.photos.refreshDuplicateGroups();
    } catch (error) {
      if (error instanceof MediaPermissionError) {
        throw error;
      }
      this.logger.error('PhotoScanner', 'Scan failed', { cause: String(error) });
      throw new MediaStoreError('The photo library could not be read. Try again.', { cause: error });
    }

    this.logger.info('PhotoScanner', 'Scan finished', {
      inserted,
      insertedVideos,
      updated,
      access: permission.photos,
      videoAccess,
    });
    return { inserted, insertedVideos, updated, access: permission.photos, videoAccess };
  }
}
