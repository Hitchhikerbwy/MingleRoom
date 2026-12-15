export function quotaDay(now: number) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now).replace(/[^0-9]/g, '');
}

type Budget = { count: number; expires: number; pending?: string; stopped?: boolean };

// A lost worker or failed final write leaves the day locked, never silently open.
export function claim(day: Budget | null, requestId: string, now: number) {
  if (day !== null && (day.pending || day.stopped || !Number.isSafeInteger(day.count) ||
      day.count < 0 || day.count >= 20)) return;
  return { count: (day?.count ?? 0) + 1, pending: requestId, expires: now + 172800000 };
}
