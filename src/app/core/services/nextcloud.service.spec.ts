import { MemoryPhotoStore } from '../database/memory-photo.store';
import { NextcloudConnectionError } from '../errors/app-error';
import { NextcloudSession, RemoteFileMetadata, UploadRequest, UploadResult } from '../models/nextcloud.model';
import { CloudStorageProvider } from '../nextcloud/cloud-storage';
import { PhotoRepository } from '../repositories/photo.repository';
import { Logger } from './logger.service';
import { NextcloudService } from './nextcloud.service';
import { CredentialStore } from './secure-credential.store';

describe('NextcloudService', () => {
  let repository: PhotoRepository;
  let service: NextcloudService;

  beforeEach(async () => {
    const store = new MemoryPhotoStore();
    await store.initialize();
    repository = new PhotoRepository(store);
    service = new NextcloudService(repository, new UnusedStorage(), new MemoryCredentials(), new Logger());
  });

  function save(folders: string[], targetIndex: number): Promise<void> {
    return service.save({
      serverUrl: 'https://cloud.example.test',
      username: 'william',
      folders,
      targetIndex,
      appPassword: 'secret-value',
    });
  }

  it('saves several folders and stores the target as <parent>/Safekeep', async () => {
    await save(['Private', 'Family'], 1);

    expect(await repository.getNextcloudSettings()).toMatchObject({
      remoteFolders: ['Private', 'Family'],
      baseRemotePath: 'Family/Safekeep',
    });
    expect((await service.session()).galleryRoots).toEqual(['Private/Safekeep', 'Family/Safekeep']);
  });

  it('cleans the folders and strips a typed Safekeep', async () => {
    await save(['/Private/Safekeep/', ''], 0);

    expect(await repository.getNextcloudSettings()).toMatchObject({
      remoteFolders: ['Private', ''],
      baseRemotePath: 'Private/Safekeep',
    });
    expect((await service.session()).galleryRoots).toEqual(['Private/Safekeep', 'Safekeep']);
  });

  it('uses Safekeep at the top level when the target folder is empty', async () => {
    await save(['', 'Family'], 0);

    expect((await repository.getNextcloudSettings())?.baseRemotePath).toBe('Safekeep');
  });

  it('rejects duplicates after cleaning', async () => {
    await expect(save(['Private', 'Private/Safekeep'], 0)).rejects.toBeInstanceOf(
      NextcloudConnectionError,
    );
    await expect(save(['', 'Safekeep'], 0)).rejects.toBeInstanceOf(NextcloudConnectionError);
    expect(await repository.getNextcloudSettings()).toBeNull();
  });

  it('rejects a missing target, an empty list and a . or .. folder', async () => {
    await expect(save(['Private'], 3)).rejects.toBeInstanceOf(NextcloudConnectionError);
    await expect(save(['Private'], -1)).rejects.toBeInstanceOf(NextcloudConnectionError);
    await expect(save([], 0)).rejects.toBeInstanceOf(NextcloudConnectionError);
    await expect(save(['a/../b'], 0)).rejects.toBeInstanceOf(NextcloudConnectionError);
  });

  it('allows 10 folders and rejects 11', async () => {
    const ten = Array.from({ length: 10 }, (_, index) => `Folder ${index}`);
    await save(ten, 0);
    expect((await repository.getNextcloudSettings())?.remoteFolders).toHaveLength(10);

    await expect(save([...ten, 'One more'], 0)).rejects.toBeInstanceOf(NextcloudConnectionError);
  });
});

class UnusedStorage implements CloudStorageProvider {
  async testConnection(): Promise<void> {}
  async createDirectory(): Promise<void> {}
  async upload(_session: NextcloudSession, request: UploadRequest): Promise<UploadResult> {
    return { remotePath: request.remotePath };
  }
  async fileExists(): Promise<boolean> {
    return false;
  }
  async getFileMetadata(): Promise<RemoteFileMetadata | null> {
    return null;
  }
}

class MemoryCredentials implements CredentialStore {
  private value: string | null = null;
  async getAppPassword(): Promise<string | null> {
    return this.value;
  }
  async setAppPassword(value: string): Promise<void> {
    this.value = value;
  }
  async hasAppPassword(): Promise<boolean> {
    return this.value != null;
  }
}
