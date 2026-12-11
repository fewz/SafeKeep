import { AppError, NextcloudConnectionError } from '../errors/app-error';
import { NextcloudSession } from '../models/nextcloud.model';
import { CloudStorageProvider } from '../nextcloud/cloud-storage';
import { MAX_REMOTE_FOLDERS } from '../constants/app.constants';
import { normalizeServerUrl, safekeepPath, sanitizeParentFolder } from '../nextcloud/remote-path';
import { PhotoRepository } from '../repositories/photo.repository';
import { CredentialStore } from './secure-credential.store';
import { Logger } from './logger.service';

export class NextcloudService {
  constructor(
    private readonly photos: PhotoRepository,
    private readonly cloud: CloudStorageProvider,
    private readonly credentials: CredentialStore,
    private readonly logger: Logger,
  ) {}

  async save(input: {
    serverUrl: string;
    username: string;
    /** Parent folders as typed (`""` = Nextcloud root). Each holds a Safekeep folder. */
    folders: string[];
    /** Index in `folders` of the backup target. */
    targetIndex: number;
    appPassword?: string;
  }): Promise<void> {
    const serverUrl = normalizeServerUrl(input.serverUrl);
    const username = input.username.trim();
    if (!username) {
      throw new NextcloudConnectionError('A Nextcloud username is required.');
    }
    const { remoteFolders, baseRemotePath } = cleanFolders(input.folders, input.targetIndex);
    await this.photos.saveNextcloudSettings({
      serverUrl,
      username,
      remoteFolders,
      baseRemotePath,
      enabled: true,
    });
    if (input.appPassword?.trim()) {
      await this.credentials.setAppPassword(input.appPassword);
    }
    this.logger.info('Nextcloud', 'Nextcloud settings saved', { serverUrl, username });
  }

  async testConnection(): Promise<string> {
    const session = await this.session();
    try {
      await this.cloud.testConnection(session);
      this.logger.info('Nextcloud', 'Connection test succeeded', { serverUrl: session.serverUrl });
      return 'Connected successfully';
    } catch (error) {
      this.logger.warn('Nextcloud', 'Connection test failed', {
        code: error instanceof AppError ? error.code : 'unknown',
        message: error instanceof Error ? error.message : 'unknown',
      });
      throw error;
    }
  }

  async session(): Promise<NextcloudSession> {
    const settings = await this.photos.getNextcloudSettings();
    const appPassword = await this.credentials.getAppPassword();
    if (!settings?.serverUrl || !settings.username || !appPassword) {
      throw new NextcloudConnectionError('Add the server, username, and app password first.');
    }
    return { ...settings, appPassword, galleryRoots: galleryRoots(settings) };
  }
}

/** Cleans the typed folders and returns them with the full path of the target. Throws a plain message when invalid. */
export function cleanFolders(
  folders: readonly string[],
  targetIndex: number,
): { remoteFolders: string[]; baseRemotePath: string } {
  if (folders.length === 0) {
    throw new NextcloudConnectionError('Add at least one folder.');
  }
  if (folders.length > MAX_REMOTE_FOLDERS) {
    throw new NextcloudConnectionError(`You can list up to ${MAX_REMOTE_FOLDERS} folders.`);
  }
  const remoteFolders: string[] = [];
  for (const folder of folders) {
    const cleaned = sanitizeParentFolder(folder);
    if (cleaned === null) {
      throw new NextcloudConnectionError('Use a folder name, not . or ..');
    }
    if (remoteFolders.includes(cleaned)) {
      throw new NextcloudConnectionError('A folder is in the list twice.');
    }
    remoteFolders.push(cleaned);
  }
  const target = remoteFolders[targetIndex];
  if (target === undefined) {
    throw new NextcloudConnectionError('Choose one folder for new backups.');
  }
  return { remoteFolders, baseRemotePath: safekeepPath(target) };
}

/** Full path of every listed folder's Safekeep folder; the backup target is always one of them. */
export function galleryRoots(settings: { remoteFolders: readonly string[]; baseRemotePath: string }): string[] {
  const roots = settings.remoteFolders.map((folder) => safekeepPath(folder));
  if (!roots.includes(settings.baseRemotePath)) {
    roots.push(settings.baseRemotePath);
  }
  return [...new Set(roots)];
}
