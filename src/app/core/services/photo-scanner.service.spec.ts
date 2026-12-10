import { MemoryPhotoStore } from '../database/memory-photo.store';
import { isVideo, PhotoAccess, ScannedPhoto } from '../models/photo.model';
import { MediaLibrary, ScanPhotosOptions } from '../plugins/media-library';
import { PhotoRepository } from '../repositories/photo.repository';
import { MediaPermissionError } from '../errors/app-error';
import { Logger } from './logger.service';
import { PhotoScannerService } from './photo-scanner.service';

class FakeMediaLibrary implements MediaLibrary {
  access: PhotoAccess = 'granted';
  /** Leave unset for a platform with one permission for both. */
  videoAccess?: PhotoAccess;
  photos: ScannedPhoto[] = [];

  checkPermissions() {
    return Promise.resolve({ photos: this.access, videos: this.videoAccess });
  }

  requestPermissions() {
    return Promise.resolve({ photos: this.access, videos: this.videoAccess });
  }

  scanPhotos(options: ScanPhotosOptions) {
    const offset = options.offset ?? 0;
    const limit = options.limit ?? this.photos.length;
    return Promise.resolve({ photos: this.photos.slice(offset, offset + limit) });
  }

  listPhotoIds() {
    // Like the phone: kinds without permission are left out of the list.
    const visible = this.videoAccess === 'denied' ? this.photos.filter((photo) => !isVideo(photo)) : this.photos;
    return Promise.resolve({ ids: visible.map((photo) => photo.mediaStoreId) });
  }

  getPhotoThumbnail() {
    return Promise.resolve({ dataUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>' });
  }

  clearThumbnailCache() {
    return Promise.resolve();
  }

  openAppSettings() {
    return Promise.resolve();
  }
}

function photo(id: string, taken: number): ScannedPhoto {
  return {
    mediaStoreId: id,
    uri: `content://media/${id}`,
    fileName: `${id}.jpg`,
    mimeType: 'image/jpeg',
    sizeBytes: 20,
    width: 20,
    height: 20,
    dateTaken: taken,
    dateModified: taken,
  };
}

function video(id: string, taken: number, durationMs = 42_000): ScannedPhoto {
  return {
    ...photo(id, taken),
    fileName: `${id}.mp4`,
    mimeType: 'video/mp4',
    sizeBytes: 5_000_000,
    durationMs,
  };
}

describe('PhotoScannerService', () => {
  it('handles permission denial without writing photos', async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    const repository = new PhotoRepository(store);
    const media = new FakeMediaLibrary();
    media.access = 'denied';
    media.photos = [photo('1', 3), photo('2', 2)];
    const scanner = new PhotoScannerService(media, repository, new Logger(), 2);

    await expect(scanner.scan()).rejects.toBeInstanceOf(MediaPermissionError);
    expect(await repository.counts()).toMatchObject({ total: 0 });
  });

  it('pages through MediaStore results and does not duplicate them on a second scan', async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    const repository = new PhotoRepository(store);
    const media = new FakeMediaLibrary();
    media.photos = [photo('a', 30), photo('b', 20), photo('c', 10)];
    const scanner = new PhotoScannerService(media, repository, new Logger(), 2);

    const first = await scanner.scan();
    const second = await scanner.scan();

    expect(first).toMatchObject({ inserted: 3, updated: 0, access: 'granted' });
    expect(second).toMatchObject({ inserted: 0, updated: 3 });
    expect(await repository.counts()).toMatchObject({ total: 3, pending: 3 });
  });

  it('groups different photos that share size and modified time without hashing them', async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    const repository = new PhotoRepository(store);
    const media = new FakeMediaLibrary();
    const shared = { sizeBytes: 4096, dateModified: 50 };
    media.photos = [
      { ...photo('a', 30), ...shared },
      { ...photo('b', 20), ...shared },
      { ...photo('c', 10), sizeBytes: 10, dateModified: 10 },
    ];
    const scanner = new PhotoScannerService(media, repository, new Logger(), 10);

    await scanner.scan();
    await scanner.scan();

    const first = await repository.findByMediaStoreId('a');
    const second = await repository.findByMediaStoreId('b');
    const third = await repository.findByMediaStoreId('c');
    expect(first?.duplicateGroup).toBe('4096:50');
    expect(second?.duplicateGroup).toBe(first?.duplicateGroup);
    expect(first?.id).not.toBe(second?.id);
    expect(third?.duplicateGroup).toBeUndefined();
    expect(first?.sha256).toBeUndefined();
    expect(second?.sha256).toBeUndefined();
    expect(await repository.list({ limit: 10, offset: 0 })).toHaveLength(3);
    expect(await repository.counts()).toMatchObject({ total: 3, duplicatePhotos: 2 });
  });

  it('does not mark unseen photos missing when access is limited', async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    const repository = new PhotoRepository(store);
    await repository.upsertFromScan(photo('hidden', 1));
    const media = new FakeMediaLibrary();
    media.access = 'limited';
    media.photos = [photo('visible', 2)];
    const scanner = new PhotoScannerService(media, repository, new Logger(), 10);

    await scanner.scan();

    expect((await repository.findByMediaStoreId('hidden'))?.mediaMissing).toBe(false);
    expect(await repository.counts()).toMatchObject({ total: 2 });
  });

  it('reports progress while scanning and joins a scan that is already running', async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    const repository = new PhotoRepository(store);
    const media = new FakeMediaLibrary();
    media.photos = [photo('a', 30), photo('b', 20), photo('c', 10)];
    const scanner = new PhotoScannerService(media, repository, new Logger(), 2);
    const found: number[] = [];
    const original = media.scanPhotos.bind(media);
    media.scanPhotos = (options) => {
      found.push(scanner.status().found);
      expect(scanner.status().state).toBe('scanning');
      return original(options);
    };

    const first = scanner.scan();
    const second = scanner.scan();

    expect(second).toBe(first);
    await first;
    expect(found).toEqual([0, 2]);
    expect(scanner.status()).toEqual({ state: 'done', found: 3, inserted: 3, insertedVideos: 0, hidden: false });

    scanner.dismissStatus();
    expect(scanner.status().state).toBe('idle');
  });

  it('keeps scanning when the popup is hidden and resets the status when a scan fails', async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    const repository = new PhotoRepository(store);
    const media = new FakeMediaLibrary();
    media.photos = [photo('a', 30)];
    const scanner = new PhotoScannerService(media, repository, new Logger(), 2);

    const running = scanner.scan();
    scanner.dismissStatus();
    expect(scanner.status()).toMatchObject({ state: 'scanning', hidden: true });
    await running;
    expect(scanner.status()).toMatchObject({ state: 'done', hidden: false });

    media.access = 'denied';
    await expect(scanner.scan()).rejects.toBeInstanceOf(MediaPermissionError);
    expect(scanner.status().state).toBe('idle');
  });

  it('stores a scanned video with its MIME type and length and counts it separately', async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    const repository = new PhotoRepository(store);
    const media = new FakeMediaLibrary();
    media.photos = [video('v1', 30), photo('p1', 20), video('v2', 10, 65_000)];
    const scanner = new PhotoScannerService(media, repository, new Logger(), 2);

    const summary = await scanner.scan();

    expect(summary).toMatchObject({ inserted: 3, insertedVideos: 2 });
    expect(scanner.status()).toMatchObject({ inserted: 3, insertedVideos: 2 });
    expect(await repository.findByMediaStoreId('v1')).toMatchObject({
      mimeType: 'video/mp4',
      durationMs: 42_000,
      reviewStatus: 'pending',
    });
    expect(await repository.findByMediaStoreId('v2')).toMatchObject({ durationMs: 65_000 });
    expect((await repository.findByMediaStoreId('p1'))?.durationMs).toBeUndefined();
  });

  it('keeps the review status of a video on rescan', async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    const repository = new PhotoRepository(store);
    const media = new FakeMediaLibrary();
    media.photos = [video('v1', 30)];
    const scanner = new PhotoScannerService(media, repository, new Logger(), 10);
    await scanner.scan();
    const saved = await repository.findByMediaStoreId('v1');
    await repository.update({ ...saved!, reviewStatus: 'delete' });

    const second = await scanner.scan();

    expect(second).toMatchObject({ inserted: 0, insertedVideos: 0, updated: 1 });
    expect(await repository.findByMediaStoreId('v1')).toMatchObject({ reviewStatus: 'delete', durationMs: 42_000 });
  });

  it('does not mark video rows missing when video access is off', async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    const repository = new PhotoRepository(store);
    const media = new FakeMediaLibrary();
    media.photos = [video('v1', 30), photo('p1', 20)];
    const scanner = new PhotoScannerService(media, repository, new Logger(), 10);
    await scanner.scan();

    // The user turns video access off: the scan sees photos only.
    media.videoAccess = 'denied';
    media.photos = [photo('p1', 20)];
    const summary = await scanner.scan();

    expect(summary.videoAccess).toBe('denied');
    expect((await repository.findByMediaStoreId('v1'))?.mediaMissing).toBe(false);
    expect((await repository.findByMediaStoreId('p1'))?.mediaMissing).toBe(false);

    // With video access a video that is really gone is marked missing, as a photo would be.
    media.videoAccess = 'granted';
    media.photos = [photo('p1', 20)];
    await scanner.scan();
    expect((await repository.findByMediaStoreId('v1'))?.mediaMissing).toBe(true);
  });
});
