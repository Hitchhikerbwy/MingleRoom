import type { Question, RevealResult, QuestionSource } from './types';

// Only evaluate against a revealed result. A lone answer can't settle a prediction.
export function nearby(result: RevealResult, me: string): boolean | null {
  if (result.game === 'mind_match') {
    const mine = result.groups.find((g) => g.playerIds.includes(me));
    if (!mine || (result.groups.length === 1 && mine.playerIds.length === 1)) return null;
    return mine.playerIds.length > 1;
  }
  const mine = result.positions.find((p) => p.playerId === me);
  if (!mine || result.positions.length < 2) return null;
  return result.positions.some((p) => p.playerId !== me && Math.abs(p.value - mine.value) <= 10);
}

export function roundTalk(
  question: Question,
  result: RevealResult,
  players: number,
  source: QuestionSource | null,
) {
  const solo = { headline: '這題收到 1 份回答。', prompt: '還有別的想法嗎？想補答的人可以直接說出來。' };
  if (result.game === 'spectrum') {
    const values = result.positions.map((p) => p.value);
    if (values.length < 2) return solo;
    const spread = Math.max(...values) - Math.min(...values);
    return {
      headline:
        spread === 0
          ? `${values.length} 人都選了 ${values[0]}！`
          : spread <= 10
            ? `最遠也只差 ${spread} 格！`
            : `兩端相差 ${spread} 格。`,
      prompt:
        spread === 0
          ? '位置一樣，理由也一樣嗎？找個人交換一下想法。'
          : spread >= 50 && source === 'fallback' && question.id === 's2'
            ? '如果要一起旅行，你們會先訂好哪件事，哪件事留給當天決定？'
            : question.game === 'spectrum'
              ? question.followUp
              : '你為什麼選這個位置？',
    };
  }
  const groups = result.groups;
  const count = groups.reduce((n, g) => n + g.playerIds.length, 0);
  if (count < 2) return solo;
  const matches = groups.filter((g) => g.playerIds.length > 1);
  const headline =
    groups.length === 1
      ? count === players
        ? '全員同答！'
        : `${count} 份回答都一樣！`
      : !matches.length
        ? `${count} 人，${count} 種答案！`
        : matches.length === 1
          ? `${matches[0].playerIds.length} 人想到一起了！`
          : `有 ${matches.length} 組人想到一起！`;
  const a = groups[0].label,
    b = groups[1]?.label;
  const prompts: Record<string, string> = {
    m1:
      groups.length === 1
        ? `既然都選「${a}」，你們連吃法也一樣嗎？`
        : '把兩個答案湊成一餐，這份套餐要叫什麼名字？',
    m2:
      groups.length === 1
        ? `到了「${a}」，大家第一件想做的事一樣嗎？`
        : '挑一個別人選的地方，問他願意帶你去哪一站。',
    m3:
      groups.length === 1
        ? `一起替「${a}」想一句讓人記得住的廣告詞吧！`
        : `如果「${a}」和「${b}」要在同一家店賣，店名叫什麼？`,
  };
  const general = matches.length
    ? '選到一樣答案的人，腦中想的是同一個畫面嗎？'
    : '挑一個你沒想到的答案，問問對方是怎麼想到的。';
  return { headline, prompt: source === 'fallback' ? (prompts[question.id] ?? general) : general };
}
