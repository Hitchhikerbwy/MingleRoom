import 'server-only';
import { GameError } from '../domain/game';
import { claim, claimRefusal, MINUTE_PAUSE_MS, quotaDay } from './quota';
import { QuotaError } from './generation';
import { db, limit } from './firebase';
import { MemoryRepository, RoomService, type RecordRoom } from './room-service';
import { generateQuestions } from './gemini';

// RTDB drops nulls and empty collections. Preserve the exact domain representation.
type Stored = { payload: string; version: number; expires: number };
function encode(room: RecordRoom): Stored {
  return {
    payload: JSON.stringify(room),
    version: room.public.version,
    expires: Date.parse(room.public.expiresAt),
  };
}
function unpack(id: string, value: Stored | null) {
  if (!value) throw new GameError('找不到這個房間，請確認房號。', 404);
  const room: RecordRoom = JSON.parse(value.payload);
  const memory = new MemoryRepository();
  memory.put(id, room);
  return { room, service: new RoomService(memory) };
}
export function roomRef(id: string) {
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(id)) throw new GameError('房號格式錯誤。');
  return db().ref('rooms/' + id);
}

async function cleanup() {
  for (const path of ['rooms', 'limits']) {
    const old = await db().ref(path).orderByChild('expires').endAt(Date.now()).limitToFirst(20).get();
    // Recheck in a transaction in case a limit was renewed after the query.
    await Promise.all(
      Object.keys(old.val() ?? {}).map((key) =>
        old.ref
          .child(key)
          .transaction(
            (value) => (!value || value.expires <= Date.now() ? null : undefined),
            undefined,
            false,
          ),
      ),
    );
  }
}

export async function createCloud(...args: Parameters<RoomService['create']>) {
  await limit('create_' + args[0], 5);
  await limit('creates', 30);
  await cleanup();
  for (let attempt = 0; attempt < 5; attempt++) {
    const memory = new MemoryRepository();
    const id = new RoomService(memory).create(...args);
    const data = encode(memory.get(id)!);
    if ((await roomRef(id).transaction((v) => (v ? undefined : data), undefined, false)).committed)
      return id;
  }
  throw new GameError('無法分配房號，請重試。', 503);
}

// The SDK may first invoke the callback with a cold (null) cache.
// Returning null forces a server comparison before reporting a missing room.
export async function change<T>(id: string, run: (service: RoomService) => T) {
  let output!: T;
  let failure: unknown;
  const result = await roomRef(id).transaction(
    (value: Stored | null) => {
      if (!value) return null;
      try {
        const { service, room } = unpack(id, value);
        output = run(service);
        return { ...value, ...encode(room) };
      } catch (error) {
        failure = error;
        return;
      }
    },
    undefined,
    false,
  );
  if (failure) throw failure;
  if (!result.snapshot.exists()) throw new GameError('找不到這個房間。', 404);
  return output;
}
export async function readCloud(id: string, uid: string) {
  const { room, service } = unpack(id, (await roomRef(id).get()).val());
  const view = service.view(id, uid);
  const request = room.private.generationRequestId;
  if (request && (room.private.deadline ?? Infinity) <= Date.now()) {
    return change(id, (s) => {
      if (s.view(id, uid).room.version === view.room.version)
        s.settle(id, request, new GameError('出題逾時，請重試或選備用題庫。', 504));
      return s.view(id, uid);
    });
  }
  return view;
}

export async function generateCloud(id: string, uid: string, version: number) {
  const { context, requestId } = await change(id, (s) => s.reserve(id, uid, version));
  let pack;
  try {
    const perMinute = (message: string) => (error: unknown) => {
      throw error instanceof GameError && error.status === 429 ? new GameError(message, 429) : error;
    };
    await limit('ai_' + uid, 3).catch(perMinute('你一分鐘內最多出題 3 次，請約 1 分鐘後再按，或改用備用題庫。'));
    await limit('generations', 6).catch(perMinute('全站這一分鐘的 AI 出題已滿 6 次，請約 1 分鐘後再按，或改用備用題庫。'));
    const now = Date.now();
    const budget = db().ref('limits/gemini_day_' + quotaDay(now));
    const slot = await budget.transaction(day => claim(day, requestId, now));
    if (!slot.committed) throw claimRefusal(slot.snapshot.val(), Date.now());
    let quota: QuotaError | undefined;
    try {
      pack = await generateQuestions(context, requestId);
    } catch (error) {
      if (error instanceof QuotaError) {
        quota = error;
        if (error.daily) throw claimRefusal({ count: 0, expires: 0, stopped: true }, Date.now());
      }
      throw error;
    } finally {
      // Google's daily quota stops Gemini until Pacific midnight; a per-minute limit pauses one minute.
      await budget.transaction(day => {
        if (day === null) return null;
        if (day.pending !== requestId) return;
        return {
          count: day.count, expires: day.expires, stopped: Boolean(quota?.daily),
          ...(quota && !quota.daily ? { pausedUntil: Date.now() + MINUTE_PAUSE_MS } : {}),
        };
      });
    }
  } catch (error) {
    const failure =
      error instanceof GameError ? error : new GameError('出題失敗，請重試或選備用題庫。', 502);
    await change(id, (s) => s.settle(id, requestId, failure));
    throw failure;
  }
  await change(id, (s) => s.settle(id, requestId, pack));
}
