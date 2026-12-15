import { failure, guardRequest, createRoom, session } from '@/server/runtime';
import { createSchema } from '@/server/schemas';
import { GameError } from '@/domain/game';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    guardRequest(request);
    const uid = await session();
    const body = createSchema.safeParse(await request.json());
    if (!body.success) throw new GameError('請確認暱稱與聚會設定。');
    const id = await createRoom(uid, body.data.nickname, body.data.mode, body.data.context);
    return Response.json({ id }, { status: 201 });
  } catch (e) {
    return failure(e);
  }
}
