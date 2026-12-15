import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
const base = 'https://mingleroom-tw-26b7.vercel.app';
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = async (width) => {
    const c = await browser.newContext({ viewport: { width, height: 820 } });
    const p = await c.newPage();
    p.setDefaultTimeout(25000);
    p.on('response', (r) => {
      if (r.status() >= 400) console.log('UI', new URL(r.url()).pathname, r.status());
    });
    return p;
  };
  const host = await page(390),
    guest = await page(360);
  const click = (p, name) => p.getByRole('button', { name }).click();
  const response = await host.goto(base);
  assert.equal(response.status(), 200);
  assert.equal(new URL(host.url()).origin, base);
  await click(host, '開一間破冰房');
  await host.locator('#nickname').fill('房主測試');
  await click(host, '建立房間');
  await host.waitForURL('**/room/*');
  const id = host.url().split('/').at(-1);
  const room = base + '/api/rooms/' + id;
  const call = async (p, path = '', data) => {
    const res = await p.request.fetch(room + path, { method: data ? 'POST' : 'GET', data });
    return { status: res.status(), ...(await res.json()) };
  };
  assert.equal((await call(host)).backend, 'firebase');
  await guest.goto(base + '/join?code=' + id);
  await guest.locator('#join-name').fill('玩家測試');
  await click(guest, '入座，開始破冰');
  await guest.waitForURL('**/room/*');
  await host.getByText('玩家測試', { exact: true }).waitFor({ state: 'attached' });
  await click(host, '先用備用題庫');
  await guest.getByText('等待房主開始遊戲').waitFor();
  assert.equal((await call(guest)).preview, null);
  assert.equal((await call(guest, '/start', { expectedVersion: 2 })).status, 403);
  await click(host, '人到齊了，開始玩');
  await guest.locator('#answer').fill('揭曉前私密內容');
  await click(guest, '鎖定我的答案');
  await host.getByText('1 / 2 人已回答').waitFor();
  assert.ok(!JSON.stringify(await call(host)).includes('揭曉前私密內容'));
  await guest.context().clearCookies({ name: '__Host-mingle_id' });
  await guest.reload();
  await guest.getByText('「揭曉前私密內容」').waitFor();
  console.log(
    'PASS two isolated Chrome contexts, anonymous auth, live updates, preview, Host gate, hidden answer and token renewal after reload on the public production site',
  );
  const outsider = await page(400);
  assert.equal((await call(outsider)).status, 401);
  await outsider.request.post(base + '/api/session', { data: {} });
  assert.equal((await call(outsider)).status, 403);
  await host.screenshot({ path: 'evidence/screenshots/20261215_production_host.png', fullPage: true });
  await guest.screenshot({ path: 'evidence/screenshots/20261215_production_guest.png', fullPage: true });
  for (let i = 0; i < 6; i++) {
    const answer = i < 3 ? { game: 'mind_match', text: '答案' } : { game: 'spectrum', value: 100 };
    const submit = (p) => call(p, '/answers', { roundIndex: i, answer });
    if (i === 1)
      assert.deepEqual(
        (await Promise.all([submit(host), submit(guest), submit(guest)])).map((r) => r.status).sort(),
        [200, 200, 409],
      );
    if (i === 3) await guest.context().setOffline(true);
    if (i > 1) assert.equal((await submit(host)).status, 200);
    const v = (await call(host)).room.version;
    const reveal = () => call(host, '/reveal', { expectedVersion: v });
    assert.deepEqual((await Promise.all([reveal(), reveal()])).map((r) => r.status).sort(), [200, 409]);
    if (i === 3) {
      await guest.context().setOffline(false);
      await guest.getByText('等待房主進入下一回合。').waitFor();
      console.log('PASS browser offline during reveal, restored latest phase');
    }
    if (i === 0) {
      await host.getByText('這題收到 1 份回答。').waitFor();
      await host.screenshot({
        path: 'evidence/screenshots/20261215_production_single.png',
        fullPage: true,
        animations: 'disabled',
      });
    }
    const revealed = await call(guest);
    assert.equal(revealed.history.length, i + 1);
    assert.equal((await call(host, '/next', { expectedVersion: revealed.room.version })).status, 200);
  }
  await guest.getByText('6', { exact: true }).first().waitFor({ state: 'attached' });
  assert.equal((await call(guest)).room.phase, 'finished');
  await guest.getByText('再開一場好話題').waitFor();
  await guest.screenshot({
    path: 'evidence/screenshots/20261215_production_finished.png',
    fullPage: true,
  });
  console.log('PASS 6 rounds, concurrent submissions, partial reveal, stale and double reveal');
} finally {
  await browser?.close();
}
