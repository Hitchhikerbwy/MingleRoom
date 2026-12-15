import { failure, guardRequest, session, roomResponse, mutate, generate } from '@/server/runtime';
import { answerSchema, commandSchema } from '@/server/schemas';
import { cloud, limit } from '@/server/firebase';
export const maxDuration = 60;
import { GameError } from '@/domain/game';
export const runtime = 'nodejs';
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; action: string }> },
) {
  try {
    guardRequest(request);
    const uid = await session();
    const { id, action } = await params;
    const body = await request.json();
    if (action === 'join') {
      if (typeof body.nickname !== 'string') throw new GameError('請輸入暱稱。');
      if (cloud) await limit('join_' + uid, 20);
      const nickname = body.nickname;
      await mutate(id, (s) => s.join(id, uid, nickname));
    } else if (action === 'answers') {
      const parsed = answerSchema.safeParse(body);
      if (!parsed.success) throw new GameError('請確認答案格式。');
      await mutate(id, (s) => s.submit(id, uid, parsed.data.roundIndex, parsed.data.answer));
    } else {
      const parsed = commandSchema.safeParse(body);
      if (!parsed.success) throw new GameError('房間進度不正確，請重新整理。');
      const version = parsed.data.expectedVersion;
      if (action === 'generate') {
        if (body.source === 'gemini') await generate(id, uid, version);
        else if (body.source === 'fallback' || body.source === undefined)
          await mutate(id, (s) => s.generate(id, uid, version));
        else throw new GameError('請選擇 Gemini 或備用題庫。');
      } else if (action === 'start') await mutate(id, (s) => s.start(id, uid, version));
      else if (action === 'reveal') await mutate(id, (s) => s.reveal(id, uid, version));
      else if (action === 'next') await mutate(id, (s) => s.next(id, uid, version));
      else throw new GameError('找不到這個操作。', 404);
    }
    return Response.json(await roomResponse(id, uid));
  } catch (e) {
    return failure(e);
  }
}
