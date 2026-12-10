/** `0:07`, `1:05`, `1:02:03`. Rounds down to whole seconds. */
export function formatDuration(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const two = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`;
}

/** Spoken length for screen readers: `42 seconds`, `1 minute 5 seconds`, `1 hour 2 minutes`. */
export function durationLabel(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const unit = (value: number, name: string) => `${value} ${name}${value === 1 ? '' : 's'}`;
  const parts: string[] = [];
  if (hours > 0) {
    parts.push(unit(hours, 'hour'));
    if (minutes > 0) {
      parts.push(unit(minutes, 'minute'));
    }
  } else {
    if (minutes > 0) {
      parts.push(unit(minutes, 'minute'));
    }
    if (seconds > 0 || minutes === 0) {
      parts.push(unit(seconds, 'second'));
    }
  }
  return parts.join(' ');
}
