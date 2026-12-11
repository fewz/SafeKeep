export interface NextcloudSettings {
  serverUrl: string;
  username: string;
  /** Parent folders the user listed (`""` = Nextcloud root). Each holds a `Safekeep` folder. */
  remoteFolders: string[];
  /** Full path of the backup target, a listed folder plus `Safekeep` (`Family/Safekeep`). */
  baseRemotePath: string;
  enabled: boolean;
}

export interface NextcloudSession extends NextcloudSettings {
  appPassword: string;
  /** Full path of every listed folder's `Safekeep` folder, in list order. */
  galleryRoots: string[];
}

export interface RemoteFileMetadata {
  path: string;
  etag?: string;
  size?: number;
}

export interface UploadRequest {
  jobId: string;
  localUri: string;
  remotePath: string;
  mimeType: string;
  fileName: string;
}

export interface UploadResult {
  remotePath: string;
  etag?: string;
  sha256?: string;
}
