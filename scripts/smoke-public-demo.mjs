import { chromium, devices } from '@playwright/test';
import assert from 'node:assert/strict';
const local = process.argv.includes('--local');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const p = await browser.newPage({ ...devices['iPhone 14'], deviceScaleFactor: 1, locale: 'zh-TW' });
  p.setDefaultTimeout(45000);
  p.on("response",r=>{if(new URL(r.url()).pathname.startsWith("/api/") && r.request().method()==="POST")console.log(new URL(r.url()).pathname.split("/").pop(),r.status());});
  const click = (name) => p.getByRole('button', { name }).click();
  const shot = async (name) => {
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await p.screenshot({
      animations: 'disabled',
      path:
        (local ? '/private/tmp/mingle1215_' : 'evidence/screenshots/20261215_demo_public_') +
        name +
        '.png',
      fullPage: true,
    });
  };
  await p.goto(local ? 'http://127.0.0.1:3270/' : 'https://mingleroom-tw-26b7.vercel.app/');
  await click('先自己玩玩看');
  await click('開始暖身');
  await p.getByText('展示模式 · 含模擬玩家').waitFor();
  await click('先用備用題庫');
  await click('人到齊了，開始玩');
  for (let i = 0; i < 6; i++) {
    if (i < 3) assert.equal(await p.locator('#answer').getAttribute('placeholder'), null);
    if (i === 1) {
      await p.locator('.question-deco svg.burst').waitFor();
      assert.ok(!(await p.locator('body').innerText()).includes('✳'));
      await shot('answer');
    }
    if (i < 3) await p.locator('#answer').fill(['火鍋', '山頂', '鮮花'][i]);
    else await p.locator('#spectrum-answer').fill(String([75, 20, 90][i - 3]));
    await click('鎖定我的答案');
    await p.getByText('4 / 4 人已回答').waitFor();
    if (i === 0 || i === 3) {
      await click('我猜有');
      assert.equal(await p.getByRole('button', { name: '我猜有' }).getAttribute('aria-pressed'), 'true');
      if (i === 3) await shot('guess');
    }
    await click('一起揭曉');
    const next = i === 5 ? '看看這一局' : '下一張話題';
    await p.getByRole('button', { name: next }).waitFor();
    if (i === 0 || i === 3) await p.getByText(/猜中了/).waitFor();
    else assert.equal(await p.locator('.guess-result').count(), 0);
    if (i === 2) await p.getByText(/店名叫什麼/).waitFor();
    if (i === 0 || i === 2 || i === 3) await shot(String(i + 1));
    await click(next);
  }
  await p.getByText('再開一場好話題').waitFor();
  await p.locator('.finish-star svg').waitFor();
  await shot('finished');
  console.log('PASS demo, mobile Chrome simulation, six UI rounds');
} finally {
  await browser.close();
}
