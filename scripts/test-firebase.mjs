import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { setTimeout as wait } from 'node:timers/promises';

const base = 'http://127.0.0.1:3267';
const project = 'demo-mingleroom';
const db = 'http://127.0.0.1:9000';
const auth = 'http://127.0.0.1:9099';
const env = {
  ...process.env,
  ROOM_BACKEND: 'firebase',
  FIREBASE_PROJECT_ID: project,
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
  FIREBASE_DATABASE_EMULATOR_HOST: '127.0.0.1:9000',
  GEMINI_API_KEY: '',
};
const start = (port) =>
  spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port], {
    env,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
const servers = [start('3267'), start('3269')];
let browser;
try {
  for (let i = 0; i < 60; i++) {
    if (servers.some((server) => server.exitCode !== null)) throw Error('server failed');
    if (
      (
        await Promise.all(
          [base, base.replace('3267', '3269')].map((url) =>
            fetch(url)
              .then((r) => r.ok)
              .catch(() => false),
          ),
        )
      ).every(Boolean)
    )
      break;
    await wait(250);
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = async (width) => {
    const c = await browser.newContext({ viewport: { width, height: 820 } });
    const p = await c.newPage();
    p.setDefaultTimeout(8000);
    p.on('response', (r) => {
      if (r.status() >= 400) console.log('UI', new URL(r.url()).pathname, r.status());
    });
    return p;
  };
  const host = await page(390),
    guest = await page(360);
  const click = (p, name) => p.getByRole('button', { name }).click();
  await host.goto(base);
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
  assert.equal((await call(host)).backend, 'emulator');
  await guest.goto(base.replace('3267', '3269') + '/join?code=' + id);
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
  await guest.context().clearCookies({ name: 'mingle_test_id' });
  await guest.reload();
  await guest.getByText('「揭曉前私密內容」').waitFor();
  console.log(
    'PASS two isolated Chrome contexts, anonymous auth, live updates, preview, Host gate, hidden answer and token renewal after reload across two Next processes',
  );
  const outsider = await page(400);
  assert.equal((await call(outsider)).status, 401);
  await outsider.request.post(base + '/api/session', { data: {} });
  assert.equal((await call(outsider)).status, 403);
  const jwt = (await guest.context().cookies()).find((c) => c.name === 'mingle_test_id').value;
  const direct = (path, method = 'GET', body, admin = false) =>
    fetch(
      db +
        '/' +
        path +
        '.json?ns=' +
        project +
        '-default-rtdb' +
        (admin ? '' : '&auth=' + encodeURIComponent(jwt)),
      {
        method,
        body: JSON.stringify(body),
        headers: admin ? { Authorization: 'Bearer owner' } : {},
      },
    );
  for (const path of ['rooms', 'rooms/' + id, 'rooms/' + id + '/payload', 'limits']) {
    assert.equal((await direct(path)).status, 401);
  }
  assert.equal((await direct('rooms/' + id + '/version', 'PUT', 999)).status, 401);
  assert.equal((await direct('rooms/' + id, 'GET', undefined, true)).status, 200);
  console.log('PASS member direct RTDB read/write denied, outsider denied');
  await host.screenshot({ path: 'evidence/screenshots/20261214_emulator_host.png', fullPage: true });
  await guest.screenshot({ path: 'evidence/screenshots/20261214_emulator_guest.png', fullPage: true });
  await host.goto('about:blank');
  await direct('limits/presence_' + id + '/seen', 'PUT', Date.now() - 60000, true);
  await guest.getByText(/暫時收不到房主/).waitFor();
  await host.goto(base + '/room/' + id);
  await guest.getByText(/暫時收不到房主/).waitFor({ state: 'hidden' });
  console.log('PASS simulated stale Host heartbeat and original browser reconnection');
  for (let i = 0; i < 6; i++) {
    const answer = i < 3 ? { game: 'mind_match', text: '答案' } : { game: 'spectrum', value: 100 };
    const submit = (p) => call(p, '/answers', { roundIndex: i, answer });
    if (i === 1)
      assert.deepEqual(
        (await Promise.all([submit(host), submit(guest), submit(guest)])).map((r) => r.status).sort(),
        [200, 200, 409],
      );
    if (i > 1) assert.equal((await submit(host)).status, 200);
    const v = (await call(host)).room.version;
    const reveal = () => call(host, '/reveal', { expectedVersion: v });
    assert.deepEqual((await Promise.all([reveal(), reveal()])).map((r) => r.status).sort(), [200, 409]);
    const revealed = await call(guest);
    assert.equal(revealed.history.length, i + 1);
    assert.equal((await call(host, '/next', { expectedVersion: revealed.room.version })).status, 200);
  }
  await guest.getByText('6', { exact: true }).first().waitFor({ state: 'attached' });
  assert.equal((await call(guest)).room.phase, 'finished');
  await guest.getByText('再開一場好話題').waitFor();
  await guest.screenshot({ path: 'evidence/screenshots/20261214_emulator_finished.png', fullPage: true });
  console.log('PASS 6 rounds, concurrent submissions, partial reveal, stale and double reveal');
  const record = await (await direct('rooms/' + id, 'GET', undefined, true)).json();
  const r = JSON.parse(record.payload);
  await guest.goto('about:blank');
  await host.goto('about:blank');
  const interrupted = structuredClone(r);
  interrupted.public.phase = 'generating';
  interrupted.private.generationRequestId = 'synthetic';
  interrupted.private.deadline = 1;
  await direct('rooms/' + id, 'PUT', { ...record, payload: JSON.stringify(interrupted) }, true);
  const recovered = await call(host);
  assert.equal(recovered.room.phase, 'preview');
  assert.match(recovered.room.generationError, /逾時/);
  console.log('PASS interrupted generation recovery (synthetic fixture)');
  r.public.expiresAt = new Date(0).toISOString();
  await direct('rooms/' + id, 'PUT', { ...record, payload: JSON.stringify(r), expires: 1 }, true);
  assert.equal((await call(host)).status, 410);
  const create = () =>
    host.request.post(base + '/api/rooms', {
      data: { nickname: '測試', mode: 'demo', context: r.context },
    });
  for (let i = 0; i < 4; i++) assert.equal((await create()).status(), 201);
  assert.equal((await create()).status(), 429);
  assert.equal(await (await direct('rooms/' + id, 'GET', undefined, true)).json(), null);
  console.log('PASS expiry, cleanup and shared creation quota');
} finally {
  await browser?.close();
  servers.forEach((server) => server.kill());
}
