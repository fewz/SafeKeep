import { Capacitor } from '@capacitor/core';

import { readWebPhoto } from './web-photo-library';

export interface VideoPlayback {
  /** Address for a `<video>` element. */
  src: string;
  /** Frees the address (browser object URLs only). */
  release(): void;
}

/**
 * Where a `<video>` element can stream a video from. Only called after the user taps Play: the
 * WebView streams the original through Capacitor's content handler, nothing goes into a JS buffer.
 * In the browser the picked file gets an object URL.
 */
export async function openVideoPlayback(uri: string): Promise<VideoPlayback | null> {
  if (Capacitor.getPlatform() === 'web') {
    const file = await readWebPhoto(uri);
    if (!file) {
      return null;
    }
    const url = URL.createObjectURL(file);
    return { src: url, release: () => URL.revokeObjectURL(url) };
  }
  return { src: Capacitor.convertFileSrc(uri), release: () => undefined };
}
