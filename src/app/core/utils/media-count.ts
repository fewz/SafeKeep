/** `3 photos`, `1 video`, `2 photos and 1 video`. Zero counts are left out; both zero gives `0 photos`. */
export function mediaCount(photos: number, videos: number): string {
  const photoText = `${photos} ${photos === 1 ? 'photo' : 'photos'}`;
  const videoText = `${videos} ${videos === 1 ? 'video' : 'videos'}`;
  if (photos > 0 && videos > 0) {
    return `${photoText} and ${videoText}`;
  }
  return videos > 0 ? videoText : photoText;
}

/** Counts the rows by kind and formats them with `mediaCount`. */
export function mediaCountOf(items: readonly { mimeType: string }[]): string {
  const videos = items.filter((item) => item.mimeType.toLowerCase().startsWith('video/')).length;
  return mediaCount(items.length - videos, videos);
}
