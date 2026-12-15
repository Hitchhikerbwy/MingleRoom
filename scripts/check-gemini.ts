import { mkdir, writeFile } from 'node:fs/promises';
import { generateGeminiPack, DEFAULT_MODEL } from '../src/server/generation';
import { GameError } from '../src/domain/game';
import type { GatheringContext } from '../src/domain/types';
async function main(){
process.loadEnvFile('.env.local');
const contexts:GatheringContext[]=process.argv.includes('--compare')?[
  {occasion:'orientation',familiarity:'strangers',atmosphere:'relaxed',playerCount:4},
  {occasion:'class_group',familiarity:'acquaintances',atmosphere:'lively',playerCount:6},
  {occasion:'friends',familiarity:'friends',atmosphere:'lively',playerCount:4},
]:[{occasion:'orientation',familiarity:'strangers',atmosphere:'relaxed',playerCount:4}];
for(const context of contexts){
  try {
    const start=Date.now();
    const pack=await generateGeminiPack(context,{apiKey:process.env.GEMINI_API_KEY??'',modelId:process.env.GEMINI_MODEL?.trim()||DEFAULT_MODEL,saveEvidence:async record=>{
      await mkdir('evidence/prompts/gemini',{recursive:true});
      await writeFile(`evidence/prompts/gemini/${record.id}.json`,JSON.stringify(record,null,2)+'\n',{mode:0o600});
    }});
    console.log(JSON.stringify({status:'success',model:pack.modelId,context:context.occasion,questions:pack.questions.length,durationMs:Date.now()-start}));
  }catch(error){console.error(error instanceof GameError?error.message:'Verification failed; no credential details printed.');process.exitCode=1;break;}
}

}
void main();
