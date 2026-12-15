import { execFileSync } from 'node:child_process';
import { verifyFreeProject } from '../src/server/free-only';

async function main() {
  const modelOnly = process.argv.includes('--model-only');
  if (!modelOnly) process.loadEnvFile('.env.local');
  const cli = (name: string) => require('../node_modules/firebase-tools/lib/' + name);
  const opts = { project: 'mingleroom-tw-26b7', nonInteractive: true };
  const auth = cli('auth');
  auth.setActiveAccount(opts, auth.getGlobalDefaultAccount());
  await cli('requireAuth').requireAuth(opts);
  const token = await cli('apiv2').getAccessToken();
  await verifyFreeProject(token, process.env.GEMINI_API_KEY ?? '');
  if (modelOnly) return;
  console.log('Gemini：未綁定帳單，未啟用計費。');
  await verifyFreeProject(token);
  console.log('MingleRoom：未綁定帳單，未啟用計費。');
  const output = execFileSync(
    'npx',
    ['--offline', '--yes', 'vercel@54.5.1', 'api', '/v2/teams?limit=100', '--non-interactive'],
    { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const { teams } = JSON.parse(output);
  if (teams?.length !== 1 || teams[0].billing?.plan !== 'hobby') throw Error();
  console.log('Vercel：唯一團隊為 Hobby。');
}
main().catch(() => {
  console.error('無法確認全部為免費狀態，請停止操作。');
  process.exitCode = 1;
});
