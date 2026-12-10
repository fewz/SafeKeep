import { WebPlugin } from '@capacitor/core';

import { ThumbnailRequest, ThumbnailResult } from './media-library';
import { readWebPhoto } from './web-photo-library';

export interface PhotoThumbnailNative {
  getPhotoThumbnail(options: ThumbnailRequest): Promise<ThumbnailResult>;
  clearThumbnailCache(): Promise<void>;
}

export class PhotoThumbnailWeb extends WebPlugin implements PhotoThumbnailNative {
  async getPhotoThumbnail(options: ThumbnailRequest): Promise<ThumbnailResult> {
    const file = await readWebPhoto(options.uri);
    if (!file) {
      throw new Error('Preview unavailable');
    }
    const size = Math.max(options.width, options.height, 1);
    return { dataUrl: await thumbnailDataUrl(file, size) };
  }

  async clearThumbnailCache(): Promise<void> {
    return;
  }
}

const VIDEO_NAME = /\.(3gp|avi|m4v|mkv|mov|mp4|mpe?g|webm)$/i;

async function thumbnailDataUrl(file: File, size: number): Promise<string> {
  if (file.type.startsWith('video/') || VIDEO_NAME.test(file.name)) {
    return videoFrameDataUrl(file, size);
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Preview unavailable');
    }
    context.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    bitmap.close();
  }
}

/** Draws one frame of a video (a little after the start, to skip a black first frame) onto a canvas. */
function videoFrameDataUrl(file: File, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.playsInline = true;
    const finish = (action: () => void) => {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      action();
    };
    video.onerror = () => finish(() => reject(new Error('Preview unavailable')));
    video.onloadedmetadata = () => {
      const target = Number.isFinite(video.duration) ? Math.min(0.5, video.duration / 2) : 0;
      video.currentTime = target;
    };
    video.onseeked = () => {
      try {
        const longest = Math.max(video.videoWidth, video.videoHeight, 1);
        const scale = Math.min(1, size / longest);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) {
          throw new Error('Preview unavailable');
        }
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        finish(() => resolve(dataUrl));
      } catch (error) {
        finish(() => reject(error));
      }
    };
    video.src = url;
  });
}
