import { GameError } from '../domain/game';

/** Site-wide Gemini attempts per Pacific day. Google enforces its own free limit too; going over never bills an unlinked project. */
export const DAILY_LIMIT = 200;
/** A request still marked pending after this long was cut off (route limit is 60 s). */
export const STALE_PENDING_MS = 120000;
export const MINUTE_PAUSE_MS = 60000;

export function quotaDay(now: number) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now).replace(/[^0-9]/g, '');
}

/** Next Pacific midnight, shown in Taiwan time, e.g. "12/20 16:00". */
export function resetTime(now: number) {
  const today = quotaDay(now);
  let t = Math.ceil(now / 3600000) * 3600000;
  while (quotaDay(t) === today) t += 3600000;
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(t).replace(/\s+/gu, ' ');
}

export type Budget = {
  count: number; expires: number; pending?: string; pendingAt?: number;
  stopped?: boolean; pausedUntil?: number;
};

function busy(day: Budget, now: number) {
  return Boolean(day.pending) && now - (day.pendingAt ?? 0) < STALE_PENDING_MS;
}

// A cut-off request unlocks after STALE_PENDING_MS instead of blocking the whole day.
export function claim(day: Budget | null, requestId: string, now: number) {
  if (day !== null && (day.stopped || !Number.isSafeInteger(day.count) || day.count < 0 ||
      day.count >= DAILY_LIMIT || busy(day, now) || (day.pausedUntil ?? 0) > now)) return;
  return { count: (day?.count ?? 0) + 1, pending: requestId, pendingAt: now, expires: now + 172800000 };
}

/** Why claim() refused, in words the Host can act on. */
export function claimRefusal(day: Budget | null, now: number) {
  const reset = resetTime(now);
  const fallback = '現在可以改用備用題庫，遊戲照常進行。';
  if (day?.stopped)
    return new GameError(`Google 今天給這個免費專案的 Gemini 額度已用完（不會產生任何費用），預計台灣時間 ${reset} 恢復。${fallback}`, 429);
  if (day && day.count >= DAILY_LIMIT)
    return new GameError(`今天全站的 Gemini 出題次數已達上限（每日 ${DAILY_LIMIT} 次），預計台灣時間 ${reset} 恢復。${fallback}`, 429);
  if (day && busy(day, now))
    return new GameError(`另一間房正在用 Gemini 出題（一次只能一間），請等幾秒再按一次。也可以${fallback.slice(4)}`, 429);
  if (day && (day.pausedUntil ?? 0) > now)
    return new GameError(`Gemini 這一分鐘的請求太多，請約 ${Math.ceil(((day.pausedUntil ?? 0) - now) / 1000)} 秒後再按一次。也可以${fallback.slice(4)}`, 429);
  return new GameError(`目前無法確認今天的 Gemini 出題次數，已暫停出題。${fallback}`, 429);
}
