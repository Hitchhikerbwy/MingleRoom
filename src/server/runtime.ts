import 'server-only';
import { anonymous, cloud, emulator } from './firebase';
import { change, createCloud, generateCloud, readCloud } from './cloud-rooms';
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { MemoryRepository, RoomService } from './room-service';
import { generationSettings, generateQuestions } from './gemini';
import { generationPrompt, PROMPT_VERSION } from './generation';
import { GameError } from '../domain/game';

const globalLocal = globalThis as unknown as {
  mingle?: { service: RoomService; secret: Buffer; serviceRevision?: number };
};
// Bump when service instances gain constructor state; do not reuse stale HMR instances.
const SERVICE_REVISION = 3;
if (globalLocal.mingle?.serviceRevision !== SERVICE_REVISION) {
  globalLocal.mingle = {
    service: new RoomService(new MemoryRepository()),
    secret: randomBytes(32),
    serviceRevision: SERVICE_REVISION,
  };
}
const runtime = globalLocal.mingle!;
export const service = runtime.service;
function signature(uid: string) {
  return createHmac('sha256', runtime.secret).update(uid).digest('hex');
}
export async function session(create = false) {
  if (cloud) return anonymous(create);
  const jar = await cookies();
  const token = jar.get('mingle_local')?.value ?? '';
  const [uid, sig] = token.split('.');
  if (
    uid &&
    sig &&
    /^[a-f0-9]{64}$/.test(sig) &&
    timingSafeEqual(Buffer.from(signature(uid), 'hex'), Buffer.from(sig, 'hex'))
  )
    return uid;
  if (!create) throw new GameError('連線已過期，請回首頁重新加入。', 401);
  const next = randomBytes(24).toString('hex');
  jar.set('mingle_local', `${next}.${signature(next)}`, {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 86400,
    secure: false,
  });
  return next;
}
export function guardRequest(request: Request) {
  if (
    !cloud &&
    (process.env.VERCEL || (process.env.ROOM_BACKEND && process.env.ROOM_BACKEND !== 'local'))
  )
    throw new GameError('雲端連線尚未設定。', 503);
  const url = new URL(request.url);
  const host = request.headers.get('host') ?? url.host;
  const hostname = new URL(`http://${host}`).hostname;
  if (
    (!cloud || emulator) &&
    process.env.NODE_ENV === 'production' &&
    !['localhost', '127.0.0.1', '[::1]'].includes(hostname)
  )
    throw new GameError('本機預覽模式尚未開放公開部署。', 503);
  const origin = request.headers.get('origin');
  if (request.method !== 'GET' && origin && new URL(origin).host !== request.headers.get('host'))
    throw new GameError('請從同一個網站操作。', 403);
}
export function failure(error: unknown) {
  if (error instanceof GameError)
    return Response.json({ error: error.message }, { status: error.status });
  console.error('Room request failed', error instanceof Error ? error.name : 'unknown');
  return Response.json({ error: '暫時無法完成，請稍後重試。' }, { status: 500 });
}

export const backend = cloud ? (emulator ? 'emulator' : 'firebase') : 'local';
export const createRoom = cloud ? createCloud : service.create.bind(service);
export function mutate(id: string, run: (s: RoomService) => void) {
  return cloud ? change(id, run) : run(service);
}
export function generate(id: string, uid: string, version: number) {
  return cloud
    ? generateCloud(id, uid, version)
    : service.generateAI(id, uid, version, generateQuestions);
}
export async function roomResponse(id: string, uid: string) {
  const view = cloud ? await readCloud(id, uid) : service.view(id, uid);
  return {
    ...view,
    backend,
    generation: generationSettings(),
    generationTrace:
      view.preview?.source === 'gemini'
        ? {
            prompt: view.preview.prompt ?? (view.preview.promptVersion === PROMPT_VERSION ? generationPrompt(view.context) : '此舊版題包未保留原始 Prompt，請參考當時的生成紀錄。'),
            promptVersion: view.preview.promptVersion,
            generatedAt: view.preview.generatedAt,
          }
        : null,
  };
}
