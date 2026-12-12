import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildBatches } from '../js/parse.js';
import { 슬랙상태 } from '../js/progress.js';

const gs = vm.createContext({});
vm.runInContext(readFileSync(new URL('../appsscript/sync.gs', import.meta.url), 'utf8'), gs);
const 열쇠들 = (상태) => Object.fromEntries(상태.map((b) => [b.id, gs.슬랙열쇠_(b)]));

const 차수 = (stages, issues = []) => ({
  id: '제헤우드::26-18', vendor: '제헤우드', batch: '26-18', done: stages.length, total: 7,
  stages: ['발주서', '계약금서류 (PI 30%)', '계약금영수증', '상차이미지', '잔액서류 (CI&PL 70%)', '잔액입금영수증', '선하증권']
    .map((label, n) => ({ key: ['order', 'pi', 'piReceipt', 'loading', 'cipl', 'balReceipt', 'bl'][n], label, docs: stages.includes(n + 1) ? [{}] : [] })),
  issues,
});

test('슬랙상태 — 화면 표기 그대로, 빠진 서류는 「없음」「빔」 경고만', () => {
  const [b] = 슬랙상태([차수([1, 3], [
    { level: 'warn', text: 'PI 원본 없음' },
    { level: 'warn', text: '3단계 진행 · 2단계 빔' },
    { level: 'warn', text: '"a.pdf" · 해피코 폴더 → 제헤우드' },
    { level: 'info', text: '"a.pdf" 2벌' },
  ])]);
  assert.deepEqual(b, { id: '제헤우드::26-18', v: '제헤우드', b: '26-18', w: '생산중', n: 2, t: 7,
    s: ['발주서', '계약금영수증'], i: ['PI 원본 없음', '3단계 진행 · 2단계 빔'] });
});

test('슬랙글_ — 바뀐 차수만 한두 줄, 같으면 빈 글자', () => {
  const 앞 = 슬랙상태([차수([1])]);
  const 뒤 = 슬랙상태([차수([1, 3], [{ level: 'warn', text: '3단계 진행 · 2단계 빔' }])]);
  assert.equal(gs.슬랙글_(열쇠들(앞), 앞), '');
  assert.equal(gs.슬랙글_(열쇠들(앞), 뒤),
    '*제헤우드 26-18* · 생산중 · 7단계 진행 2/7 · +계약금영수증\n⚠ 3단계 진행 · 2단계 빔');
  // 빠진 서류가 채워지면 칸만 적힘(⚠ 없음)
  const 끝 = 슬랙상태([차수([1, 2, 3])]);
  assert.equal(gs.슬랙글_(열쇠들(뒤), 끝), '*제헤우드 26-18* · 생산중 · 7단계 진행 3/7 · +계약금서류 (PI 30%)');
});

test('슬랙글_ — 새 차수는 올리고 빈 차수 틀은 안 올림 · 20개 넘으면 「외 n」', () => {
  const 새 = 슬랙상태([차수([1])]);
  assert.equal(gs.슬랙글_({}, 새), '*제헤우드 26-18* · 발주시작 · 7단계 진행 1/7 · +발주서');
  assert.equal(gs.슬랙글_({}, 슬랙상태([차수([])])), '');
  const 많이 = Array.from({ length: 23 }, (_, n) => ({ ...차수([1]), id: `x::${n}`, batch: `26-${n}` }));
  const 글 = gs.슬랙글_({ dummy: {} }, 슬랙상태(많이));
  assert.equal(글.split('\n').length, 21);
  assert.match(글, /\n외 3$/);
});

test('슬랙정리글_ — 처음 연결은 정리 한 줄', () => {
  assert.equal(gs.슬랙정리글_(슬랙상태([차수([1, 3], [{ level: 'warn', text: 'PI 원본 없음' }]), { ...차수([1]), id: 'b' }])),
    '서류관리 · 차수 2 · 발주시작 1 · 생산중 1 · ⚠ 1');
});

test('슬랙상태 — buildBatches 결과에 바로 붙는다', () => {
  const { batches } = buildBatches([{ path: '제헤우드/26-18/ZHW-26-18 PO.pdf', name: 'ZHW-26-18 PO.pdf' }]);
  const 상태 = 슬랙상태(batches);
  assert.ok(상태.length >= 1);
  assert.ok(상태.every((b) => b.t === 7 && Array.isArray(b.s)));
});
