import { guardRequest, session, failure } from '@/server/runtime';
import { readCloud, roomRef } from '@/server/cloud-rooms';
import { cloud, db } from '@/server/firebase';
import { GameError } from '@/domain/game';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    guardRequest(request);
    if (!cloud) throw new GameError('本機模式使用輪詢。', 404);
    const { id } = await params;
    const view = await readCloud(id, await session());
    const version = roomRef(id).child('version');
    // A child set() can cancel an RTDB transaction at the room root.
    // Use the existing expiry-indexed store, outside the game transaction.
    const presence = db().ref('limits/presence_' + id);
    const heartbeat = presence.child('seen');
    const encoder = new TextEncoder();
    let dispose = () => {};
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;
        const send = (event: string, data: number) => {
          if (!closed) controller.enqueue(encoder.encode(`event: ${event}\ndata: ${data}\n\n`));
        };
        const changed = (snapshot: { val(): number }) => send('version', snapshot.val());
        const seen = (snapshot: { val(): number }) => send('heartbeat', snapshot.val() || 0);
        const beat = () => {
          void presence.set({seen:Date.now(),expires:Date.parse(view.room.expiresAt)}).catch(() => close());
        };
        const timer = setTimeout(close, Math.min(45000, Date.parse(view.room.expiresAt) - Date.now()));
        const interval = setInterval(() => {
          send('ping', Date.now());
          if (view.me.isHost && view.room.mode === 'live') beat();
        }, 15000);
        function close() {
          if (closed) return;
          closed = true;
          clearTimeout(timer);
          clearInterval(interval);
          version.off('value', changed);
          heartbeat.off('value', seen);
          request.signal.removeEventListener('abort', close);
          controller.close();
        }
        dispose = close;
        request.signal.addEventListener('abort', close);
        version.on('value', changed, close);
        if (view.me.isHost && view.room.mode === 'live') beat();
        else if (!view.me.isHost) heartbeat.on('value', seen, close);
        if (request.signal.aborted) close();
      },
      cancel() {
        dispose();
      },
    });
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store, no-transform',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    return failure(error);
  }
}
