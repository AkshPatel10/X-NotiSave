import type { DateFilterOption } from '@/types/notification';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDayMs(timestampMs: number): number {
  const d = new Date(timestampMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function getDateRangeBounds(
  filter: DateFilterOption,
  customFromMs: number | null = null,
  customToMs: number | null = null,
  nowMs: number = Date.now(),
): { fromTimestamp: number | null; toTimestamp: number | null } {
  if (filter === 'all') {
    return { fromTimestamp: null, toTimestamp: null };
  }

  const todayStart = startOfDayMs(nowMs);

  if (filter === 'today') {
    return { fromTimestamp: todayStart, toTimestamp: null };
  }

  if (filter === 'yesterday') {
    return {
      fromTimestamp: todayStart - ONE_DAY_MS,
      toTimestamp: todayStart - 1,
    };
  }

  if (filter === 'last7days') {
    return { fromTimestamp: todayStart - 6 * ONE_DAY_MS, toTimestamp: null };
  }

  if (filter === 'last30days') {
    return { fromTimestamp: todayStart - 29 * ONE_DAY_MS, toTimestamp: null };
  }

  if (filter === 'custom') {
    return {
      fromTimestamp: customFromMs,
      toTimestamp: customToMs,
    };
  }

  return { fromTimestamp: null, toTimestamp: null };
}

export function getDateGroupLabel(
  timestampMs: number,
  nowMs: number = Date.now(),
): string {
  const todayStart = startOfDayMs(nowMs);
  const yesterdayStart = todayStart - ONE_DAY_MS;

  if (timestampMs >= todayStart) {
    return 'Today';
  }
  if (timestampMs >= yesterdayStart) {
    return 'Yesterday';
  }
  return new Date(timestampMs).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function parseIsoDateInput(
  value: string,
  endOfDay: boolean = false,
): number | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  if (endOfDay) {
    date.setHours(23, 59, 59, 999);
  } else {
    date.setHours(0, 0, 0, 0);
  }
  return date.getTime();
}

export function formatNotificationTime(
  timestampMs: number,
  nowMs: number = Date.now(),
): string {
  const diffMs = Math.max(0, nowMs - timestampMs);
  const diffMin = Math.floor(diffMs / 60_000);

  if (diffMin < 1) {
    return 'Just now';
  }
  if (diffMin < 60) {
    return `${diffMin}m ago`;
  }

  const date = new Date(timestampMs);
  const todayStart = startOfDayMs(nowMs);
  const yesterdayStart = todayStart - ONE_DAY_MS;

  const timePart = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (timestampMs >= todayStart) {
    return timePart;
  }
  if (timestampMs >= yesterdayStart) {
    return `Yesterday, ${timePart}`;
  }

  const datePart = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
  return `${datePart}, ${timePart}`;
}

export function formatFullTimestamp(timestampMs: number): string {
  return new Date(timestampMs).toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
