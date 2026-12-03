import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { 되살리기 } from '../js/fsaccess.js';

// 12-03 흰 화면 — 폴더 권한 확인이 안 끝나 앱 시작이 멈췄습니다.
const 안끝남 = () => new Promise(() => {});
const 조용히 = async (fn) => { const w = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = w; } };

test('되살리기 — 핸들 읽기가 안 끝나도 null 로 끝난다', async () => {
  const r = await 조용히(() => 되살리기({ 늦음: 30, load: 안끝남 }));
  assert.equal(r, null);
});

test('되살리기 — 권한 확인이 안 끝나도 null', async () => {
  const r = await 조용히(() => 되살리기({ 늦음: 30, load: async () => ({}), check: 안끝남 }));
  assert.equal(r, null);
});

test('되살리기 — 터져도 null', async () => {
  const r = await 조용히(() => 되살리기({ 늦음: 30, load: async () => { throw new Error('IDB 깨짐'); } }));
  assert.equal(r, null);
  const r2 = await 조용히(() => 되살리기({ 늦음: 30, load: async () => ({ name: '핸들 아님' }), check: async (h) => h.queryPermission() }));
  assert.equal(r2, null);
});

test('되살리기 — 권한 있으면 핸들, 없으면 null', async () => {
  const h = { name: '중국' };
  assert.equal(await 되살리기({ load: async () => h, check: async () => true }), h);
  assert.equal(await 되살리기({ load: async () => h, check: async () => false }), null);
  assert.equal(await 되살리기({ load: async () => undefined }), null);
});

test('enterApp 은 폴더 확인을 기다리지 않는다', () => {
  const src = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const 몸 = src.slice(src.indexOf('async function enterApp('), src.indexOf('state.unsub.push(', src.indexOf('async function enterApp(')));
  assert.ok(몸.length > 0);
  assert.doesNotMatch(몸, /await\s+FS\./);
});
