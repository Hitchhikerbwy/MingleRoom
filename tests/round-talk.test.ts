import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearby, roundTalk } from '../src/domain/round-talk';
import { calculateResult } from '../src/domain/game';
import type { Question, RevealResult } from '../src/domain/types';
const q: Question = { game: 'mind_match', id: 'm3', question: '賣什麼？' };
function match(...answers: string[]) {
  return calculateResult(
    q,
    Object.fromEntries(answers.map((text, i) => [String(i), { game: 'mind_match', text }])),
  );
}
test('single, unique, partial, unanimous and multiple matches describe submitted answers', () => {
  const title = (players: number, ...texts: string[]) =>
    roundTalk(q, match(...texts), players, 'fallback').headline;
  assert.match(title(2, 'ㄅ'), /1 份/);
  assert.match(title(2, 'ㄅ', 'ㄆ'), /2 種/);
  assert.match(title(2, 'Ａ', 'a'), /全員/);
  assert.match(title(3, '豆花', '豆花'), /2 份/);
  assert.match(title(3, '豆花', '豆花', '茶'), /2 人/);
  assert.match(title(4, 'a', 'a', 'b', 'b'), /2 組/);
  assert.equal(nearby(match('茶'), '0'), null);
  assert.equal(nearby(match('豆花', '豆花', '茶'), '2'), false);
  assert.equal(nearby(match('豆花', '豆花', '茶'), '1'), true);
  assert.equal(nearby(match('a', 'b'), '3'), null);
});
test('store prompt uses revealed answers only for the appropriate fallback question', () => {
  const result = match('拉麵', '花束');
  assert.match(roundTalk(q, result, 2, 'fallback').prompt, /拉麵.*花束.*店名/);
  assert.doesNotMatch(roundTalk({ ...q, question: '去哪裡？' }, result, 2, 'gemini').prompt, /店名/);
});
test('spectrum guesses use inclusive ten and do not count a lone response', () => {
  const spectrum = (...values: number[]): RevealResult => ({
    game: 'spectrum',
    positions: values.map((value, i) => ({ value, playerId: String(i) })),
  });
  assert.equal(nearby(spectrum(0), '0'), null);
  assert.equal(nearby(spectrum(0, 10, 100), '0'), true);
  assert.equal(nearby(spectrum(0, 11, 100), '0'), false);
  const question: Question = {
    game: 'spectrum',
    id: 's1',
    question: '週末？',
    leftLabel: '家',
    rightLabel: '外',
    followUp: '為什麼？',
  };
  assert.match(roundTalk(question, spectrum(40, 40), 2, 'fallback').headline, /都選了 40/);
  assert.match(roundTalk(question, spectrum(87, 12, 23), 3, 'fallback').headline, /75 格/);
});
