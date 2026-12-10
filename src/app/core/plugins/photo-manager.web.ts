import { WebPlugin } from '@capacitor/core';

import { DeletePhotoRequest, DeletePhotoResult, OpenInPlayerRequest } from './media-library';
import { deleteWebPhoto, readWebPhoto } from './web-photo-library';

export interface PhotoManagerNative {
  deletePhoto(options: DeletePhotoRequest): Promise<DeletePhotoResult>;
  deletePhotos(options: { photos: DeletePhotoRequest[] }): Promise<{ results: DeletePhotoResult[] }>;
  openInPlayer(options: OpenInPlayerRequest): Promise<void>;
}

export class PhotoManagerWeb extends WebPlugin implements PhotoManagerNative {
  deletePhoto(options: DeletePhotoRequest): Promise<DeletePhotoResult> {
    return deleteWebPhoto(options.mediaStoreId, options.uri);
  }

  async deletePhotos(options: { photos: DeletePhotoRequest[] }): Promise<{ results: DeletePhotoResult[] }> {
    const results = await Promise.all(options.photos.map((photo) => this.deletePhoto(photo)));
    return { results };
  }

  /** In the browser the video opens in a new tab. */
  async openInPlayer(options: OpenInPlayerRequest): Promise<void> {
    const file = await readWebPhoto(options.uri);
    if (!file) {
      throw new Error('That file is no longer in the chosen folder.');
    }
    window.open(URL.createObjectURL(file), '_blank', 'noopener');
  }
}
