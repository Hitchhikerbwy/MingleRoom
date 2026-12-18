import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MODEL, BACKUP_MODEL, QuotaError, generateGeminiPack, generationPrompt, parseGeneratedPack, type GenerationEvidence, GENERATION_SYSTEM_INSTRUCTION, generationContext } from '../src/server/generation';
import { MemoryRepository, RoomService } from '../src/server/room-service';
import { GameError } from '../src/domain/game';
import type { GatheringContext, QuestionPack } from '../src/domain/types';
const context:GatheringContext={occasion:'orientation',familiarity:'strangers',atmosphere:'relaxed',playerCount:4};
const valid={opening:'從一點日常開始。',mindMatch:[{question:'聚會點一杯飲料，你會選什麼？',exampleAnswers:['紅茶','綠茶','咖啡']},{question:'最想帶去野餐的一種食物？',exampleAnswers:['飯糰','三明治','麵包']},{question:'最想一起玩的球類是什麼？',exampleAnswers:['籃球','排球','羽球']}],spectrum:[{question:'你比較喜歡怎樣的週末？',leftLabel:'留在家',rightLabel:'往外跑',followUp:'去哪裡最放鬆？'},{question:'你比較喜歡怎樣的旅行？',leftLabel:'做計畫',rightLabel:'隨興走',followUp:'最想去哪一站？'},{question:'你怎麼選一份午餐？',leftLabel:'熟悉口味',rightLabel:'嘗試新菜',followUp:'推薦一道菜吧。'}]};
function setup(){const service=new RoomService(new MemoryRepository());const id=service.create('host','房主','demo',{...context});return {service,id};}
test('validates exact six-question structure, distinct questions and spectrum endpoints',()=>{
 const pack=parseGeneratedPack(valid,DEFAULT_MODEL);assert.equal(pack.questions.length,6);assert.equal(pack.source,'gemini');assert.equal(pack.questions[3].game,'spectrum');
 assert.throws(()=>parseGeneratedPack({...valid,mindMatch:valid.mindMatch.slice(0,2)},DEFAULT_MODEL),/格式/);
 const duplicate=structuredClone(valid);duplicate.spectrum[0].question=duplicate.mindMatch[0].question;assert.throws(()=>parseGeneratedPack(duplicate,DEFAULT_MODEL),/重複/);
 const endpoints=structuredClone(valid);endpoints.spectrum[0].rightLabel='留在家';assert.throws(()=>parseGeneratedPack(endpoints,DEFAULT_MODEL),/端點/);
});
test('prompt changes with context and never needs player names or answers',()=>{
 const a=generationPrompt(context),b=generationPrompt({...context,occasion:'friends',familiarity:'friends',atmosphere:'lively'});
 assert.notEqual(a,b);assert.ok(a.includes('初次見面'));assert.ok(b.includes('熟朋友'));
});
test('Gemini transport uses header key, bounded output, and saves only sanitized evidence',async()=>{
 const evidence:GenerationEvidence[]=[];let sent='';const secret='TEST_SECRET_NEVER_LOG';
 const background={...context,description:'北科社團新朋友聚餐等餐，想互相認識'};
 const pack=await generateGeminiPack(background,{apiKey:secret,modelId:DEFAULT_MODEL,fetcher:async(input,init)=>{
  assert.ok(!String(input).includes(secret));assert.equal((init?.headers as Record<string,string>)['x-goog-api-key'],secret);
  sent=String(init?.body);const body=JSON.parse(sent);assert.equal(body.generationConfig.responseMimeType,'application/json');assert.equal(body.generationConfig.maxOutputTokens,4096);
  assert.equal(body.systemInstruction.parts[0].text,GENERATION_SYSTEM_INSTRUCTION);
  assert.equal(body.contents[0].parts[0].text,generationContext(background));assert.equal(body.tools,undefined);
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(valid)}]}}]});
 },saveEvidence:async e=>{evidence.push(e);}});
 assert.equal(pack.source,'gemini');assert.ok(!sent.includes(secret));assert.equal(evidence[0].status,'success');assert.equal(pack.prompt,generationPrompt(background));assert.ok(!JSON.stringify(evidence).includes(secret));
});
test('429 never retries the same model, tries the backup once, and tells daily quota from rate limit',async()=>{
 let urls:string[]=[];const records:GenerationEvidence[]=[];
 const daily=()=>Response.json({error:{message:'SECRET',details:[{'@type':'type.googleapis.com/google.rpc.QuotaFailure',violations:[{quotaId:'GenerateRequestsPerDayPerProjectPerModel-FreeTier'}]}]}},{status:429});
 await assert.rejects(generateGeminiPack(context,{apiKey:'SECRET',modelId:DEFAULT_MODEL,fetcher:async input=>{urls.push(String(input));return daily();},saveEvidence:async e=>{records.push(e);}}),(e:unknown)=>e instanceof QuotaError&&e.daily&&/不會產生任何費用/.test(e.message));
 assert.equal(urls.length,2);assert.ok(urls[0].includes(DEFAULT_MODEL)&&urls[1].includes(BACKUP_MODEL));
 assert.equal(records[0].errorCode,'HTTP_429');assert.equal(records[0].rawOutput,null);assert.ok(!JSON.stringify(records).includes('SECRET'));
 urls=[];
 await assert.rejects(generateGeminiPack(context,{apiKey:'SECRET',modelId:DEFAULT_MODEL,fetcher:async input=>{urls.push(String(input));return Response.json({error:{message:'x'}},{status:429});}}),(e:unknown)=>e instanceof QuotaError&&!e.daily);
 assert.equal(urls.length,2);
 urls=[];
 const ok=await generateGeminiPack(context,{apiKey:'SECRET',modelId:DEFAULT_MODEL,fetcher:async input=>{urls.push(String(input));return urls.length===1?daily():Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(valid)}]}}]});}});
 assert.equal(ok.modelId,BACKUP_MODEL);
});
test('transient Gemini overload (503) retries once, then uses the fixed backup model and records it',async()=>{
 const models:string[]=[];
 const ok=Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(valid)}]}}]});
 const pack=await generateGeminiPack(context,{apiKey:'SECRET',modelId:DEFAULT_MODEL,retryDelaysMs:[1,1],fetcher:async input=>{models.push(String(input));return models.length<3?Response.json({error:{status:'UNAVAILABLE'}},{status:503}):ok;}});
 assert.equal(pack.source,'gemini');assert.equal(models.length,3);assert.ok(models[0].includes(DEFAULT_MODEL)&&models[1].includes(DEFAULT_MODEL)&&models[2].includes(BACKUP_MODEL));assert.equal(pack.modelId,BACKUP_MODEL);
 let calls=0;const records:GenerationEvidence[]=[];
 await assert.rejects(generateGeminiPack(context,{apiKey:'SECRET',modelId:DEFAULT_MODEL,retryDelaysMs:[1,1],fetcher:async()=>{calls++;return Response.json({error:{message:'SECRET'}},{status:503});},saveEvidence:async e=>{records.push(e);}}),/忙碌/);
 assert.equal(calls,3);assert.equal(records[0].errorCode,'HTTP_503');assert.equal(records[0].modelId,BACKUP_MODEL);assert.ok(!JSON.stringify(records).includes('SECRET'));
});
test('malformed and incomplete output is rejected before becoming a question pack',async()=>{
 for(const candidate of [{finishReason:'STOP',content:{parts:[{text:'not json'}]}},{finishReason:'MAX_TOKENS',content:{parts:[{text:JSON.stringify(valid)}]}}]){
 await assert.rejects(generateGeminiPack(context,{apiKey:'SECRET',modelId:DEFAULT_MODEL,fetcher:async()=>Response.json({candidates:[candidate]})}),GameError);
 }
});
test('async generation reserves room, rejects duplicate requests, keeps pack private and commits atomically',async()=>{
 const {service,id}=setup();let resolve!:(value:QuestionPack)=>void;
 const pending=service.generateAI(id,'host',0,()=>new Promise(r=>{resolve=r;}));
 const during=service.view(id,'host');assert.equal(during.room.phase,'generating');assert.equal(during.preview,null);
 await assert.rejects(service.generateAI(id,'host',during.room.version,async()=>parseGeneratedPack(valid,DEFAULT_MODEL)),/準備/);
 assert.throws(()=>service.generate(id,'host',during.room.version),/無法準備/);
 resolve(parseGeneratedPack(valid,DEFAULT_MODEL));await pending;
 const after=service.view(id,'host');assert.equal(after.room.phase,'preview');assert.equal(after.room.modelId,DEFAULT_MODEL);
 service.start(id,'host',after.room.version);const started=service.view(id,'host');assert.equal(started.preview,null);assert.equal(started.room.submittedCount,3);
 service.reveal(id,'host',started.room.version);const result=service.view(id,'host').room.result;
 assert.equal(result?.game,'mind_match');if(result?.game==='mind_match')assert.equal(result.groups[0].label,'紅茶');
});
test('failed regeneration preserves previous preview and records an actionable error',async()=>{
 const {service,id}=setup();service.generate(id,'host',0);
 await assert.rejects(service.generateAI(id,'host',1,async()=>{throw new GameError('額度不足',429);}),/額度不足/);
 const after=service.view(id,'host');assert.equal(after.room.phase,'preview');assert.equal(after.preview?.source,'fallback');assert.equal(after.room.generationError,'額度不足');
 service.start(id,'host',after.room.version);assert.equal(service.view(id,'host').room.phase,'answering');
});
test('local generation rate limit is per identity across rooms',async()=>{
 const repo=new MemoryRepository(),service=new RoomService(repo);
 for(let i=0;i<3;i++){const id=service.create('host','房主','demo',{...context});await assert.rejects(service.generateAI(id,'host',0,async()=>{throw new GameError('額度不足',429);}));}
 const id=service.create('host','房主','demo',{...context});await assert.rejects(service.generateAI(id,'host',0,async()=>parseGeneratedPack(valid,DEFAULT_MODEL)),/每分鐘/);
});
