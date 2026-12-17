import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryRepository, RoomService } from '../src/server/room-service';
import { normalizeAnswer } from '../src/domain/game';
import type { GatheringContext } from '../src/domain/types';
const context:GatheringContext={occasion:'orientation',familiarity:'strangers',atmosphere:'relaxed',playerCount:1};
function setup(mode:'live'|'demo'='demo') { const repo=new MemoryRepository();const service=new RoomService(repo);const id=service.create('host','房主',mode,{...context});return {repo,service,id}; }
function prepare(service:RoomService,id:string) {service.generate(id,'host',service.view(id,'host').room.version);service.start(id,'host',service.view(id,'host').room.version);}
test('normalization preserves semantic differences but folds spacing and full-width latin',()=>{
 assert.equal(normalizeAnswer('  ＣＡＦＥ   Latte  '),'cafe latte');assert.notEqual(normalizeAnswer('拉麵'),normalizeAnswer('日式拉麵'));
});
test('six demo rounds complete, with explicit simulated players and fallback source',()=>{
 const {service,id}=setup();prepare(service,id);
 for(let round=0;round<6;round++){
   const view=service.view(id,'host');assert.equal(view.room.roundIndex,round);assert.equal(view.room.submittedCount,3);assert.equal(view.room.source,'fallback');
   service.submit(id,'host',round,round<3?{game:'mind_match',text:'火鍋'}:{game:'spectrum',value:50});
   service.reveal(id,'host',service.view(id,'host').room.version);
   assert.ok(service.view(id,'host').room.result);
   service.next(id,'host',service.view(id,'host').room.version);
 }
 const end=service.view(id,'host');assert.equal(end.room.phase,'finished');assert.equal(end.history.length,6);assert.equal(end.room.players.filter(p=>p.simulated).length,3);
});
test('players cannot read unrevealed answers, future questions or another player submission',()=>{
 const {service,id}=setup('live');service.join(id,'guest','玩家');service.generate(id,'host',service.view(id,'host').room.version);
 const futureQuestions=service.view(id,'host').preview!.questions.slice(1);
 assert.equal(service.view(id,'guest').preview,null);service.start(id,'host',service.view(id,'host').room.version);
 service.submit(id,'host',0,{game:'mind_match',text:'秘密火鍋'});
 const guest=service.view(id,'guest');assert.equal(guest.me.answer,null);assert.equal(guest.room.result,null);assert.equal(guest.history.length,0);assert.equal(guest.preview,null);
 assert.ok(!JSON.stringify(guest).includes('秘密火鍋'));
 for(const q of futureQuestions) assert.ok(!JSON.stringify(guest).includes(q.question));
 assert.equal(service.view(id,'host').me.answer?.game,'mind_match');assert.throws(()=>service.view(id,'outsider'),/先加入/);
});
test('only host controls lifecycle; snapshots cannot mutate stored state',()=>{
 const {service,id}=setup('live');service.join(id,'guest','玩家');
 assert.throws(()=>service.generate(id,'guest',1),/只有房主/);prepare(service,id);
 const view=service.view(id,'host');view.room.players.length=0;assert.equal(service.view(id,'host').room.players.length,2);
 assert.throws(()=>service.reveal(id,'guest',service.view(id,'guest').room.version),/只有房主/);
 assert.throws(()=>service.reveal(id,'host',service.view(id,'host').room.version),/至少需要一份/);
});
test('concurrent participants can submit without conflicting over shared answer count',()=>{
 const {service,id}=setup('live');service.join(id,'guest','玩家');prepare(service,id);
 service.submit(id,'host',0,{game:'mind_match',text:' 火鍋 '});service.submit(id,'guest',0,{game:'mind_match',text:'火鍋'});
 assert.throws(()=>service.submit(id,'guest',0,{game:'mind_match',text:'咖啡'}),/已經提交/);
 service.reveal(id,'host',service.view(id,'host').room.version);const result=service.view(id,'guest').room.result;
 assert.equal(result?.game,'mind_match');if(result?.game==='mind_match')assert.equal(result.groups[0].playerIds.length,2);
 assert.throws(()=>service.submit(id,'guest',0,{game:'mind_match',text:'咖啡'}),/已結束/);
});
test('invalid input and stale lifecycle commands fail without changing state',()=>{
 const {service,id}=setup('live');assert.throws(()=>service.generate(id,'host',0),/至少需要/);service.join(id,'guest','玩家');
 assert.throws(()=>service.join(id,'guest2',' 玩家 '),/暱稱有人/);assert.throws(()=>service.generate(id,'host',0),/進度已更新/);
 prepare(service,id);assert.throws(()=>service.submit(id,'guest',0,{game:'spectrum',value:50}),/類型不符合/);
 assert.throws(()=>service.submit(id,'guest',0,{game:'mind_match',text:'   '}),/1～20/);assert.equal(service.view(id,'guest').room.submittedCount,0);
 assert.throws(()=>service.join(id,'late','遲到'),/遊戲已開始/);service.join(id,'guest','玩家'); // existing member restores after start
});
test('expired rooms reject access and are cleared by local repository',()=>{
 const {service,repo,id}=setup();repo.get(id)!.public.expiresAt='2000-01-01T00:00:00Z';assert.throws(()=>service.view(id,'host'),/過期/);assert.equal(repo.get(id),undefined);
});
