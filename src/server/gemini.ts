import 'server-only';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { GatheringContext } from '../domain/types';
import { DEFAULT_MODEL, generateGeminiPack } from './generation';

import { publicConfig } from './free-only';

const deployed = () => process.env.VERCEL || process.env.ROOM_BACKEND === 'firebase';
function modelKey() {
  return (deployed() ? publicConfig()?.key : process.env.GEMINI_API_KEY)?.trim() || '';
}

export function generationSettings() {
  return {
    available: Boolean(modelKey()),
    modelId: deployed() ? DEFAULT_MODEL : process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL,
  };
}
export async function generateQuestions(context: GatheringContext, requestId: string) {
  const config = generationSettings();
  return generateGeminiPack(context, {
    apiKey: modelKey(),
    modelId: config.modelId,
    requestId,
    saveEvidence: async (record) => {
      // Local evidence only. Deployment needs a durable server-side evidence sink.
      if (process.env.NODE_ENV === 'production' && process.env.SAVE_GENERATION_EVIDENCE !== 'true')
        return;
      const dir = path.join(process.cwd(), 'evidence', 'prompts', 'gemini');
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, `${record.id}.json`), JSON.stringify(record, null, 2) + '\n', {
        encoding: 'utf8',
        mode: 0o600,
      });
    },
  });
}
