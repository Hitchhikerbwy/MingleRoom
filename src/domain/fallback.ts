import type { GatheringContext, Question, QuestionPack } from './types';
import { QUESTION_BANK, preferredTopic, type BankEntry } from './question-bank';

/** Each game covers three different topics. Replacing a pack excludes its previous six cards. */
export function fallbackPack(
  context: GatheringContext,
  options: { excludeIds?: string[]; random?: () => number } = {},
): QuestionPack {
  const random = options.random ?? Math.random;
  const excluded = new Set(options.excludeIds ?? []);
  const selected: BankEntry[] = [];
  for (const game of ['mind_match', 'spectrum'] as const) {
    const topics = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const candidates = QUESTION_BANK.filter(e => e.question.game === game &&
        !excluded.has(e.question.id) && !topics.has(e.topic));
      // With 24 entries per game and at most three excluded, candidates cannot be empty.
      const unusedTopics = candidates.filter(e => !selected.some(chosen => chosen.topic === e.topic));
      const pool = unusedTopics.length ? unusedTopics : candidates;
      const weighted = pool.flatMap(e => e.topic === preferredTopic[context.occasion] ? [e, e] : [e]);
      const entry = weighted[Math.min(weighted.length - 1, Math.floor(random() * weighted.length))];
      selected.push(entry);
      topics.add(entry.topic);
    }
  }
  return {
    questions: selected.map(e => ({ ...e.question })),
    opening: '從不同主題抽出六張卡片，先各自作答，再一起翻開話題。',
    source: 'fallback', modelId: null, promptVersion: 'fallback-v2', generatedAt: new Date().toISOString(),
    demoAnswers: Object.fromEntries(selected.filter(e => e.demoAnswers).map(e => [e.question.id, [...e.demoAnswers!]])),
  };
}
export function simulatedAnswer(question: Question, index: number) {
  if (question.game === 'spectrum') return {game:'spectrum' as const,value:[22,57,85][index]};
  // Compatibility for rooms created before the expanded bank. New packs use demoAnswers above.
  const choices: Record<string,string[]> = {m1:['火鍋','拉麵','火鍋'],m2:['海邊','日本','海邊'],m3:['咖啡','甜點','咖啡']};
  return {game:'mind_match' as const,text:(choices[question.id] ?? ['咖啡','甜點','咖啡'])[index]};
}
