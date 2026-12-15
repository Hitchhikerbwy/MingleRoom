import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unbilled, verifyFreeProject } from '../src/server/free-only';
test('free-only rejects linked, enabled, unavailable or ambiguous billing', () => {
  assert.ok(unbilled({ billingEnabled: false, billingAccountName: '' }));
  for (const info of [
    null,
    {},
    { billingEnabled: true },
    { billingEnabled: 'false' },
    { billingEnabled: false, billingAccountName: 'linked' },
    { billingEnabled: false, billingAccountName: null },
  ]) {
    assert.equal(unbilled(info), false);
  }
});
test('missing lookup permissions stop the check before any model request', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }));
  await assert.rejects(verifyFreeProject('test', 'fixture'));
  assert.equal(mock.mock.calls.length, 1);
  assert.equal(new URL(String(mock.mock.calls[0].arguments[0])).hostname, 'apikeys.googleapis.com');
});

test('cloud deployment blocks a standalone key without verified configuration', async (t) => {
  const original = process.env.VERCEL;
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }));
  try {
    process.env.VERCEL = '1';
    const { generateGeminiPack, DEFAULT_MODEL } = await import('../src/server/generation');
    await assert.rejects(
      generateGeminiPack(
        { occasion: 'friends', atmosphere: 'lively', playerCount: 3, familiarity: 'friends' },
        { apiKey: 'fixture', modelId: DEFAULT_MODEL },
      ),
      /已停止出題/,
    );
    assert.equal(mock.mock.calls.length, 0);
  } finally {
    if (original === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = original;
  }
});

import { claim, quotaDay } from '../src/server/quota';
import { checkOwner } from '../src/server/free-only';
test('site quota serializes rooms, locks on 429 or 20 attempts and rolls at Pacific midnight', () => {
  const now = Date.parse('2026-12-15T08:00:00Z');
  assert.notEqual(quotaDay(now - 1), quotaDay(now));
  const day = { count: 19, expires: now + 10000 };
  const last = claim(day, 'a', now);
  assert.equal(last?.count, 20);
  assert.equal(claim({ ...day, pending: 'a' }, 'b', now), undefined);
  assert.equal(claim({ ...day, stopped: true }, 'b', now), undefined);
  assert.equal(claim({ ...day, count: 20 }, 'b', now), undefined);
  assert.equal(claim(null, 'b', now)?.count, 1);
});
test('only a fresh unlinked billing result for the bound owner passes', async (t) => {
  let data = { projectId: 'other', billingEnabled: false };
  t.mock.method(globalThis, 'fetch', async () => Response.json(data));
  await assert.rejects(checkOwner('fixture', 'owner'));
  data = { projectId: 'owner', billingEnabled: true };
  await assert.rejects(checkOwner('fixture', 'owner'));
  data.billingEnabled = false;
  await checkOwner('fixture', 'owner');
});
