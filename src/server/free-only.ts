// Only a freshly verified, unlinked project may make a real model request.
import { createHash } from 'node:crypto';
import { GameError } from '../domain/game';

export function unbilled(info: unknown): boolean {
  if (!info || typeof info !== 'object') return false;
  const data = info as Record<string, unknown>;
  return (
    data.billingEnabled === false &&
    (data.billingAccountName === undefined || data.billingAccountName === '')
  );
}

export async function verifyFreeProject(token: string, apiKey?: string) {
  if (!token) throw Error();
  async function read(url: string) {
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error();
    return response.json();
  }
  let project = 'mingleroom-tw-26b7';
  if (apiKey !== undefined) {
    if (!apiKey.trim()) throw Error();
    const key = await read(
      'https://apikeys.googleapis.com/v2/keys:lookupKey?' +
        new URLSearchParams({ keyString: apiKey.trim() }),
    );
    const id = key.parent?.match(/^projects\/(\d+)\/locations\//)?.[1];
    if (!id || !key.name) throw Error();
    project = id;
  }
  const info = await read('https://cloudbilling.googleapis.com/v1/projects/' + project + '/billingInfo');
  if (!unbilled(info)) throw Error();
}

// Bind the secret and its verified owner together at provisioning time.
export function publicConfig() {
  if (!process.env.VERCEL || process.env.VERCEL_ENV !== 'production' ||
      process.env.ROOM_BACKEND !== 'firebase' ||
      process.env.FIREBASE_PROJECT_ID !== 'mingleroom-tw-26b7') return;
  try {
    const { key, id, digest } = JSON.parse(process.env.GEMINI_FREE_CONFIG || '{}');
    if (typeof key !== 'string' || !key.trim() || typeof id !== 'string' ||
        !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(id)) return;
    if (createHash('sha256').update(id + ':' + key).digest('hex') === digest)
      return { key, id };
  } catch { return; }
}

export async function checkOwner(token: string, id: string) {
  if (!token) throw Error();
  const response = await fetch('https://cloudbilling.googleapis.com/v1/projects/' + id + '/billingInfo', {
    headers: { Authorization: 'Bearer ' + token },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000),
  });
  const info = await response.json();
  if (!response.ok) {
    console.error('Billing check denied', response.status,
      info?.error?.details?.[0]?.reason === 'SERVICE_DISABLED' ? 'disabled' : 'denied');
    throw Error();
  }
  if (info?.projectId !== id || !unbilled(info)) throw Error();
}

export async function requireFreeGemini(apiKey: string, model: string) {
  try {
    if (process.env.VERCEL || process.env.ROOM_BACKEND === 'firebase') {
      const config = publicConfig();
      if (!config || apiKey !== config.key || model !== 'gemini-3.5-flash-lite') throw Error();
      const { billingToken } = await import('./vercel-credential');
      await checkOwner(await billingToken(), config.id);
    } else {
      // Run outside Next so no key lookup URL goes through framework request logs.
      const { execFile } = await import('node:child_process');
      await new Promise<void>((resolve, reject) => {
        execFile(
          process.execPath,
          ['--import', 'tsx', 'scripts/free-only.ts', '--model-only'],
          { env: { ...process.env, GEMINI_API_KEY: apiKey }, timeout: 25000 },
          (error) => (error ? reject(new Error()) : resolve()),
        );
      });
    }
  } catch {
    throw new GameError('無法確認 Gemini 專案未綁定帳單，已停止出題。請使用備用題庫。', 503);
  }
}
