import { failure, guardRequest, backend, session } from '@/server/runtime';
import { generationSettings } from '@/server/gemini';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    guardRequest(request);
    await session(true);
    return Response.json({ backend, generation: generationSettings() });
  } catch (e) {
    return failure(e);
  }
}
