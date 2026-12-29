const wholeNumber = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const monthAndYear = new Intl.DateTimeFormat('en', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatPlaytime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return `${(hours < 10 ? oneDecimal : wholeNumber).format(hours)} h`;
}

export function formatDate(iso: string): string {
  return shortDate.format(new Date(iso));
}

/** Like Steam, which counts 1,024 MB in a GB. */
export function formatSize(bytes: number): string {
  const megabytes = bytes / 1024 ** 2;
  if (megabytes < 1024) return `${wholeNumber.format(Math.max(megabytes, 1))} MB`;
  const gigabytes = megabytes / 1024;
  return `${(gigabytes < 10 ? oneDecimal : wholeNumber).format(gigabytes)} GB`;
}

export function formatMonth(date: string): string {
  return monthAndYear.format(new Date(date));
}

export function formatCount(count: number): string {
  return wholeNumber.format(count);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatCount(count)} ${count === 1 ? singular : plural}`;
}
