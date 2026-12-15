import type { Answer, Question, RevealResult } from './types';

export class GameError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function normalizeAnswer(text: string) {
  return text.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
}
export function calculateResult(question: Question, answers: Record<string, Answer>): RevealResult {
  if (question.game === 'mind_match') {
    const groups = new Map<string, {label: string; playerIds: string[]}>();
    for (const [id, answer] of Object.entries(answers)) {
      if (answer.game !== 'mind_match') continue;
      const key = normalizeAnswer(answer.text);
      const group = groups.get(key) ?? {label: answer.text.trim(), playerIds: []};
      group.playerIds.push(id);
      groups.set(key, group);
    }
    return { game: 'mind_match', groups: [...groups.values()].sort((a,b) => b.playerIds.length-a.playerIds.length) };
  }
  return {game: 'spectrum', positions: Object.entries(answers).flatMap(([playerId, a]) => a.game === 'spectrum' ? [{playerId, value:a.value}] : [])};
}
export function validateAnswer(question: Question, answer: Answer): Answer {
  if (answer.game !== question.game) throw new GameError('答案類型不符合這一回合。');
  if (answer.game === 'mind_match') {
    const text = answer.text.trim();
    if (!text || [...text].length > 20) throw new GameError('請輸入 1～20 字的短答案。');
    return {game:'mind_match',text};
  }
  if (!Number.isInteger(answer.value) || answer.value < 0 || answer.value > 100) throw new GameError('請選擇 0～100 的整數。');
  return answer;
}
