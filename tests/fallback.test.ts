import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUESTION_BANK } from '../src/domain/question-bank';
import { FALLBACK_QUESTION_COUNT } from '../src/domain/constants';
import { fallbackPack } from '../src/domain/fallback';
import { validateAnswer } from '../src/domain/game';
import { roundTalk } from '../src/domain/round-talk';
import { MemoryRepository, RoomService } from '../src/server/room-service';
import type { GatheringContext } from '../src/domain/types';
const context: GatheringContext = { occasion:'orientation', familiarity:'strangers', atmosphere:'relaxed', playerCount:4 };

test('expanded bank has unique cards, playable examples and question-specific follow-ups', () => {
  assert.equal(QUESTION_BANK.length, FALLBACK_QUESTION_COUNT);
  assert.equal(new Set(QUESTION_BANK.map(e => e.question.id)).size, QUESTION_BANK.length);
  assert.equal(new Set(QUESTION_BANK.map(e => e.question.question)).size, QUESTION_BANK.length);
  for (const entry of QUESTION_BANK) {
    const q = entry.question;
    assert.ok(q.followUp);
    if (q.game === 'mind_match') {
      assert.equal(entry.demoAnswers?.length, 3);
      for (const text of entry.demoAnswers!) assert.doesNotThrow(() => validateAnswer(q, {game:'mind_match',text}));
      assert.equal(roundTalk(q, {game:'mind_match',groups:[{label:'a',playerIds:['1','2']}]}, 2, 'fallback').prompt, q.followUp);
    } else assert.notEqual(q.leftLabel, q.rightLabel);
  }
});
test('each pack has three questions per game with diverse topics, and replacements avoid the previous pack', () => {
  for (const occasion of ['orientation','class_group','friends'] as const) {
    for (const value of [0,0.17,0.5,0.99]) {
      const first = fallbackPack({...context,occasion}, {random:()=>value});
      const ids = first.questions.map(q=>q.id);
      const next = fallbackPack({...context,occasion}, {random:()=>value,excludeIds:ids});
      assert.equal(first.questions.length, 6);
      assert.equal(new Set(first.questions.map(q=>QUESTION_BANK.find(e=>e.question.id===q.id)!.topic)).size,6);
      assert.deepEqual(first.questions.map(q=>q.game), ['mind_match','mind_match','mind_match','spectrum','spectrum','spectrum']);
      assert.equal(next.questions.some(q=>ids.includes(q.id)), false);
      for (const game of ['mind_match','spectrum']) {
        const topics = first.questions.filter(q=>q.game===game).map(q=>QUESTION_BANK.find(e=>e.question.id===q.id)!.topic);
        assert.equal(new Set(topics).size, 3);
      }
    }
  }
});
test('Host can replace basic questions, previews stay private and demo answers match the selected card', () => {
  const service = new RoomService(new MemoryRepository());
  const id=service.create('host','房主','demo',{...context});
  service.generate(id,'host',0);
  const first=service.view(id,'host').preview!;
  service.generate(id,'host',1);
  const second=service.view(id,'host').preview!;
  assert.equal(second.questions.some(q=>first.questions.some(old=>old.id===q.id)),false);
  service.start(id,'host',2);
  service.reveal(id,'host',3);
  const result=service.view(id,'host').room.result;
  assert.equal(result?.game,'mind_match');
  if(result?.game==='mind_match') {
    const answers=second.demoAnswers![second.questions[0].id];
    assert.equal(result.groups[0].label, answers[0]);
    assert.equal(result.groups[0].playerIds.length, 2);
  }
});
