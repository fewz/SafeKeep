import { MemoryPhotoStore } from '../database/memory-photo.store';
import { PhotoRepository } from '../repositories/photo.repository';
import { Logger } from './logger.service';
import { ReviewService } from './review.service';
import { UploadQueueService } from './upload-queue.service';
import { NextcloudService } from './nextcloud.service';
import { CloudStorageProvider } from '../nextcloud/cloud-storage';

describe('ReviewService', () => {
  let repository: PhotoRepository;
  let review: ReviewService;

  beforeEach(async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    repository = new PhotoRepository(store);
    const cloud: CloudStorageProvider = {
      testConnection: async () => undefined,
      createDirectory: async () => undefined,
      upload: async () => ({ remotePath: 'PhotoFlow/photo.jpg', etag: 'etag' }),
      fileExists: async () => true,
      getFileMetadata: async () => ({ path: 'PhotoFlow/photo.jpg', etag: 'etag' }),
    };
    const nextcloud = new NextcloudService(repository, cloud, memoryCredentials(), new Logger());
    const queue = new UploadQueueService(repository, nextcloud, cloud, { isOnline: () => false }, new Logger());
    review = new ReviewService(repository, new Logger(), queue);
    await repository.upsertFromScan({
      mediaStoreId: '1',
      uri: 'content://media/1',
      fileName: 'Fixture_001.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 10,
      width: 10,
      height: 10,
      dateTaken: 10,
      dateModified: 10,
    });
  });

  it('swipe left sets reviewStatus to delete and keeps the photo', async () => {
    const photo = await repository.findByMediaStoreId('1');
    const updated = await review.decide(photo!.id, 'delete');

    expect(updated.reviewStatus).toBe('delete');
    expect(updated.uploadStatus).toBe('not_required');
    expect(await repository.findByMediaStoreId('1')).toMatchObject({ reviewStatus: 'delete' });
    expect(await repository.listJobs()).toHaveLength(0);
  });

  it('swipe right keeps the photo and creates an upload job', async () => {
    const photo = await repository.findByMediaStoreId('1');
    const updated = await review.decide(photo!.id, 'keep');
    const jobs = await repository.listJobs();

    expect(updated.reviewStatus).toBe('keep');
    expect(updated.uploadStatus).toBe('pending');
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.status).toBe('pending');
    expect(jobs[0]?.photoId).toBe(photo!.id);
  });

  it('undo restores the previous review status and drops the upload job', async () => {
    const photo = await repository.findByMediaStoreId('1');
    await review.decide(photo!.id, 'keep');
    const restored = await review.undo();

    expect(restored?.reviewStatus).toBe('pending');
    expect(restored?.uploadStatus).toBe('not_required');
    expect(await review.canUndo()).toBe(false);
    expect(await repository.listJobs()).toHaveLength(0);
  });

  describe('for a video', () => {
    beforeEach(async () => {
      await repository.upsertFromScan({
        mediaStoreId: '2',
        uri: 'content://media/external/video/media/2',
        fileName: 'VID_001.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 5_000_000,
        width: 1920,
        height: 1080,
        dateTaken: 20,
        dateModified: 20,
        durationMs: 42_000,
      });
    });

    it('swipe right keeps it and creates an upload job', async () => {
      const video = await repository.findByMediaStoreId('2');
      const updated = await review.decide(video!.id, 'keep');
      const jobs = await repository.listJobs();

      expect(updated).toMatchObject({ reviewStatus: 'keep', uploadStatus: 'pending' });
      expect(jobs).toHaveLength(1);
      expect(jobs[0]?.photoId).toBe(video!.id);
      expect(jobs[0]?.localUri).toBe('content://media/external/video/media/2');
    });

    it('swipe left only marks it, and undo puts it back', async () => {
      const video = await repository.findByMediaStoreId('2');
      const marked = await review.decide(video!.id, 'delete');

      expect(marked).toMatchObject({ reviewStatus: 'delete', uploadStatus: 'not_required' });
      expect(await repository.listJobs()).toHaveLength(0);

      const restored = await review.undo();
      expect(restored).toMatchObject({ reviewStatus: 'pending', durationMs: 42_000 });
    });
  });
});

function memoryCredentials() {
  let secret: string | null = null;
  return {
    getAppPassword: async () => secret,
    setAppPassword: async (value: string) => {
      secret = value;
    },
    hasAppPassword: async () => secret != null,
  };
}
