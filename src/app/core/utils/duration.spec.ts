import { durationLabel, formatDuration } from './duration';
import { mediaCount } from './media-count';

describe('formatDuration', () => {
  it('formats seconds, minutes and hours', () => {
    expect(formatDuration(7000)).toBe('0:07');
    expect(formatDuration(65000)).toBe('1:05');
    expect(formatDuration(3723000)).toBe('1:02:03');
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(7999)).toBe('0:07');
  });
});

describe('durationLabel', () => {
  it('speaks the length', () => {
    expect(durationLabel(42000)).toBe('42 seconds');
    expect(durationLabel(65000)).toBe('1 minute 5 seconds');
    expect(durationLabel(3720000)).toBe('1 hour 2 minutes');
    expect(durationLabel(1000)).toBe('1 second');
  });
});

describe('mediaCount', () => {
  it('names photos and videos', () => {
    expect(mediaCount(3, 0)).toBe('3 photos');
    expect(mediaCount(0, 1)).toBe('1 video');
    expect(mediaCount(2, 1)).toBe('2 photos and 1 video');
    expect(mediaCount(1, 2)).toBe('1 photo and 2 videos');
  });
});
