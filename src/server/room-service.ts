import { randomInt, randomUUID } from 'node:crypto';
import type {
  Answer,
  GatheringContext,
  PrivateRoomData,
  PublicRoom,
  RoomMode,
  RoomView,
  RoundSummary,
  QuestionPack,
} from '../domain/types';
import { calculateResult, GameError, normalizeAnswer, validateAnswer } from '../domain/game';
import { fallbackPack, simulatedAnswer } from '../domain/fallback';

export type RecordRoom = {
  public: PublicRoom;
  private: PrivateRoomData;
  context: GatheringContext;
  history: RoundSummary[];
};
export interface RoomRepository {
  get(id: string): RecordRoom | undefined;
  put(id: string, room: RecordRoom): void;
  delete(id: string): void;
}
export class MemoryRepository implements RoomRepository {
  private data = new Map<string, RecordRoom>();
  get(id: string) {
    return this.data.get(id);
  }
  put(id: string, room: RecordRoom) {
    this.data.set(id, room);
  }
  delete(id: string) {
    this.data.delete(id);
  }
}
/** Synchronous mutations are atomic in this single-process LOCAL adapter only. */
export class RoomService {
  private generationAttempts = new Map<string, number[]>();
  constructor(private repository: RoomRepository) {}
  private load(id: string) {
    const room = this.repository.get(id.toUpperCase());
    if (!room) throw new GameError('找不到這個房間，請確認房號或重新建立。', 404);
    if (Date.parse(room.public.expiresAt) <= Date.now()) {
      this.repository.delete(id);
      throw new GameError('房間已過期，請重新建立。', 410);
    }
    return room;
  }
  private member(room: RecordRoom, uid: string) {
    const id = room.private.memberPlayerIds[uid];
    if (!id) throw new GameError('請先加入房間。', 403);
    return id;
  }
  private host(room: RecordRoom, uid: string, version: number) {
    this.member(room, uid);
    if (room.private.hostUid !== uid) throw new GameError('只有房主可以進行這個操作。', 403);
    if (version !== room.public.version) throw new GameError('房間進度已更新，請再試一次。', 409);
  }
  private nickname(value: string) {
    const name = value.trim();
    if (!name || [...name].length > 12) throw new GameError('暱稱請使用 1～12 字。');
    return name;
  }
  create(uid: string, nickname: string, mode: RoomMode, context: GatheringContext) {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let id: string;
    do {
      id = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
    } while (this.repository.get(id));
    const playerId = randomUUID();
    const room: RecordRoom = {
      public: {
        id,
        mode,
        phase: 'lobby',
        version: 0,
        players: [{ id: playerId, nickname: this.nickname(nickname), simulated: false }],
        roundIndex: null,
        totalRounds: 6,
        currentQuestion: null,
        submittedCount: 0,
        result: null,
        source: null,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      },
      private: {
        hostUid: uid,
        memberPlayerIds: { [uid]: playerId },
        pack: null,
        submissions: {},
        generationRequestId: null,
      },
      context,
      history: [],
    };
    if (mode === 'demo')
      for (const nickname of ['小橙', '阿森', '米米'])
        room.public.players.push({ id: randomUUID(), nickname, simulated: true });
    room.context.playerCount = room.public.players.length;
    this.repository.put(id, room);
    return id;
  }
  join(id: string, uid: string, nickname: string) {
    const room = this.load(id);
    if (room.private.memberPlayerIds[uid]) return;
    if (room.public.mode === 'demo') throw new GameError('這是單人展示房間，請另外建立多人房間。', 403);
    if (room.public.phase !== 'lobby') throw new GameError('遊戲已開始，暫時不能加入。');
    if (room.public.players.length >= 10) throw new GameError('房間已滿，最多 10 人。');
    const name = this.nickname(nickname);
    if (room.public.players.some((p) => normalizeAnswer(p.nickname) === normalizeAnswer(name)))
      throw new GameError('這個暱稱有人用了，換一個吧。');
    const playerId = randomUUID();
    room.public.players.push({ id: playerId, nickname: name, simulated: false });
    room.private.memberPlayerIds[uid] = playerId;
    room.context.playerCount = room.public.players.length;
    room.public.version++;
  }
  view(id: string, uid: string): RoomView {
    const room = this.load(id),
      playerId = this.member(room, uid),
      isHost = room.private.hostUid === uid;
    const index = room.public.roundIndex;
    return structuredClone({
      room: room.public,
      me: {
        playerId,
        isHost,
        answer: index === null ? null : (room.private.submissions[index]?.[playerId] ?? null),
      },
      context: isHost ? room.context : {
        occasion: room.context.occasion, familiarity: room.context.familiarity,
        atmosphere: room.context.atmosphere, playerCount: room.context.playerCount,
      },
      preview: isHost && room.public.phase === 'preview' ? room.private.pack : null,
      history: room.history,
    });
  }
  generate(id: string, uid: string, version: number) {
    const room = this.load(id);
    this.host(room, uid, version);
    if (!['lobby', 'preview'].includes(room.public.phase)) throw new GameError('目前無法準備題目。');
    if (room.public.players.length < 2) throw new GameError('至少需要 2 人，建議 4～10 人一起玩。');
    room.private.pack = fallbackPack(room.context, { excludeIds: room.private.pack?.questions.map(q => q.id) });
    room.public.modelId = null;
    room.public.generationError = null;
    room.public.source = 'fallback';
    room.public.phase = 'preview';
    room.public.version++;
  }
  reserve(id: string, uid: string, version: number) {
    const room = this.load(id);
    this.host(room, uid, version);
    if (!['lobby', 'preview'].includes(room.public.phase))
      throw new GameError('題目正在準備或遊戲已開始，請稍候。', 409);
    if (room.public.players.length < 2) throw new GameError('至少需要 2 人，建議 4～10 人一起玩。');
    const now = Date.now(),
      attempts = (this.generationAttempts.get(uid) ?? []).filter((t) => now - t < 60000);
    if (attempts.length >= 3)
      throw new GameError('為了保留免費額度，每人每分鐘最多生成三次；也可以先使用備用題庫。', 429);
    attempts.push(now);
    this.generationAttempts.set(uid, attempts);
    const requestId = randomUUID();
    room.private.generationRequestId = requestId;
    room.private.deadline = now + 50000;
    room.public.phase = 'generating';
    room.public.generationError = null;
    room.public.version++;
    return { context: structuredClone(room.context), requestId };
  }
  settle(id: string, requestId: string, outcome: QuestionPack | GameError) {
    const room = this.load(id);
    if (room.private.generationRequestId !== requestId || room.public.phase !== 'generating')
      throw new GameError('生成請求已失效，請重新整理。', 409);
    room.private.generationRequestId = null;
    delete room.private.deadline;
    if (outcome instanceof GameError) {
      room.public.phase = room.private.pack ? 'preview' : 'lobby';
      room.public.generationError = outcome.message;
    } else {
      room.private.pack = outcome;
      room.public.source = outcome.source;
      room.public.modelId = outcome.modelId;
      room.public.phase = 'preview';
    }
    room.public.version++;
  }
  async generateAI(
    id: string,
    uid: string,
    version: number,
    generator: (context: GatheringContext, requestId: string) => Promise<QuestionPack>,
  ) {
    const { context, requestId } = this.reserve(id, uid, version);
    let pack: QuestionPack;
    try {
      pack = await generator(context, requestId);
    } catch (error) {
      const failure =
        error instanceof GameError
          ? error
          : new GameError('Gemini 暫時無法出題，請重試或改用備用題庫。', 502);
      this.settle(id, requestId, failure);
      throw failure;
    }
    this.settle(id, requestId, pack);
  }
  private setRound(room: RecordRoom, index: number) {
    const question = room.private.pack!.questions[index];
    room.public.roundIndex = index;
    room.public.currentQuestion = question;
    room.public.phase = 'answering';
    room.public.result = null;
    const answers: Record<string, Answer> = {};
    room.public.players
      .filter((p) => p.simulated)
      .forEach((p, i) => {
        const examples = room.private.pack?.demoAnswers?.[question.id];
        answers[p.id] =
          question.game === 'mind_match' && examples?.length
            ? { game: 'mind_match', text: examples[[0, 1, 0][i]] }
            : simulatedAnswer(question, i);
      });
    room.private.submissions[index] = answers;
    room.public.submittedCount = Object.keys(answers).length;
  }
  start(id: string, uid: string, version: number) {
    const room = this.load(id);
    this.host(room, uid, version);
    if (room.public.phase !== 'preview' || !room.private.pack) throw new GameError('請先準備題目。');
    this.setRound(room, 0);
    room.public.version++;
  }
  submit(id: string, uid: string, roundIndex: number, answer: Answer) {
    const room = this.load(id),
      playerId = this.member(room, uid);
    if (room.public.phase !== 'answering' || room.public.roundIndex !== roundIndex)
      throw new GameError('這一題已結束，請查看目前進度。', 409);
    const answers = room.private.submissions[roundIndex];
    if (answers[playerId]) throw new GameError('你已經提交這一題的答案。', 409);
    answers[playerId] = validateAnswer(room.public.currentQuestion!, answer);
    room.public.submittedCount = Object.keys(answers).length;
    room.public.version++;
  }
  reveal(id: string, uid: string, version: number) {
    const room = this.load(id);
    this.host(room, uid, version);
    if (room.public.phase !== 'answering' || room.public.roundIndex === null)
      throw new GameError('現在沒有可揭曉的題目。');
    const answers = room.private.submissions[room.public.roundIndex];
    if (!Object.keys(answers).length) throw new GameError('至少需要一份答案才能揭曉。');
    const result = calculateResult(room.public.currentQuestion!, answers);
    room.public.result = result;
    room.public.phase = 'revealed';
    room.public.version++;
    room.history.push({ question: room.public.currentQuestion!, result });
  }
  next(id: string, uid: string, version: number) {
    const room = this.load(id);
    this.host(room, uid, version);
    if (room.public.phase !== 'revealed' || room.public.roundIndex === null)
      throw new GameError('請先揭曉這一題。');
    if (room.public.roundIndex === 5) {
      room.public.phase = 'finished';
      room.public.currentQuestion = null;
      room.public.result = null;
    } else this.setRound(room, room.public.roundIndex + 1);
    room.public.version++;
  }
}
