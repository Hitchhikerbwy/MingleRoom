import { failure, guardRequest, session, roomResponse } from '@/server/runtime';
export const runtime = 'nodejs';
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    guardRequest(request);
    const { id } = await params;
    return Response.json(await roomResponse(id, await session()), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    return failure(e);
  }
}
