import 'server-only';
import { vercelCredential } from './vercel-credential';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { cookies } from 'next/headers';
import { GameError } from '../domain/game';

export const cloud = process.env.ROOM_BACKEND === 'firebase';
export const emulator = !!process.env.FIREBASE_AUTH_EMULATOR_HOST;
const projectId = process.env.FIREBASE_PROJECT_ID;
const configError = () => new GameError('Firebase 設定未完成。', 503);

function app() {
  if (!cloud || !projectId || emulator !== !!process.env.FIREBASE_DATABASE_EMULATOR_HOST)
    throw configError();
  if (
    emulator &&
    (process.env.VERCEL ||
      projectId !== 'demo-mingleroom' ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIREBASE_DATABASE_EMULATOR_HOST !== '127.0.0.1:9000')
  )
    throw configError();
  if (
    !emulator &&
    (!process.env.FIREBASE_DATABASE_URL ||
      !process.env.FIREBASE_WEB_API_KEY ||
      (!process.env.VERCEL && !process.env.FIREBASE_SERVICE_ACCOUNT))
  )
    throw configError();
  return (
    getApps().find((a) => a.name === 'mingle') ??
    initializeApp(
      {
        projectId,
        databaseURL: emulator
          ? 'https://demo-mingleroom-default-rtdb.firebaseio.com'
          : process.env.FIREBASE_DATABASE_URL,
        ...(emulator
          ? {}
          : {
              credential: process.env.VERCEL
                ? vercelCredential
                : cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT!)),
            }),
      },
      'mingle',
    )
  );
}
export const db = () => getDatabase(app());

export async function limit(key: string, max: number) {
  const result = await db()
    .ref('limits/' + key)
    .transaction(
      (current) => {
        const now = Date.now();
        const times: number[] = (current?.times ?? []).filter((t: number) => now - t < 60000);
        if (times.length >= max) return;
        return { times: [...times, now], expires: now + 60000 };
      },
      undefined,
      false,
    );
  if (!result.committed) throw new GameError('操作次數過多，請稍後再試。', 429);
}

// Keep the Firebase API key and refresh token out of browser JavaScript.
export async function anonymous(create: boolean) {
  const auth = getAuth(app());
  const jar = await cookies();
  const prefix = emulator ? 'mingle_test_' : '__Host-mingle_';
  const token = jar.get(prefix + 'id')?.value;
  const refresh = jar.get(prefix + 'refresh')?.value;
  const unauthorized = new GameError('登入已失效，請回首頁重新加入。', 401);
  async function verify(jwt: string) {
    const decoded = await auth.verifyIdToken(jwt);
    if (decoded.firebase.sign_in_provider !== 'anonymous') throw unauthorized;
    return decoded.uid;
  }
  if (token) {
    try {
      return await verify(token);
    } catch (e) {
      if ((e as { code?: string }).code !== 'auth/id-token-expired') throw unauthorized;
    }
  }
  if (!refresh && !create) throw unauthorized;
  if (!refresh) await limit('sessions', 60);
  const endpoint = refresh
    ? 'securetoken.googleapis.com/v1/token'
    : 'identitytoolkit.googleapis.com/v1/accounts:signUp';
  const base = emulator ? 'http://127.0.0.1:9099/' : 'https://';
  const response = await fetch(
    base + endpoint + '?key=' + (emulator ? 'demo' : process.env.FIREBASE_WEB_API_KEY),
    {
      method: 'POST',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': refresh ? 'application/x-www-form-urlencoded' : 'application/json' },
      body: refresh
        ? new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh })
        : JSON.stringify({ returnSecureToken: true }),
    },
  );
  if (!response.ok) {
    if (refresh && response.status === 400) {
      jar.delete(prefix + 'refresh');
      throw unauthorized;
    }
    throw new GameError('匿名登入暫時失敗，請稍後重試。', 503);
  }
  const data = await response.json();
  const id = data.idToken ?? data.id_token;
  const uid = await verify(id);
  const options = { httpOnly: true, secure: !emulator, sameSite: 'strict' as const, path: '/' };
  jar.set(prefix + 'id', id, { ...options, maxAge: 3300 });
  jar.set(prefix + 'refresh', data.refreshToken ?? data.refresh_token, { ...options, maxAge: 86400 });
  return uid;
}
