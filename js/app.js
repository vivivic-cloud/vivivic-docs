import { STAGES, STAGE_BY_KEY, ASIDE, 단서종류, buildBatches, extOf, glossCJK, readCipl, parseBatch, KINDS, kindOf, 제품줄인가, 글귀_, 코드열쇠, 밑줄보기, 올릴이름, 파일째공유되나, PDF로바꿀꼴, SUBDIRS, summarize, 다음차수, batchFromPath, 임시발주묶기 } from './parse.js';
import { progressWord, 슬랙상태 } from './progress.js';
import { itemRows, 맞춰보기, 맞춤판정, 제품차이, 적합성, 차수수량, 발주대조, 벤더피아단품사전, 벤더피아상품연결, 벤더피아맞대기, 이름후보, 찾을이름들, 가격칸, 양식묶기 } from './match.js';
import { 워크북읽기, 양식분석, 표로양식, 머리기본값, 발주이력, 최근발주표, 담을줄, 직접줄, 직접줄쓰기, 빈직접줄, 줄값, 발주합계, 가격칸키, 칸이름 } from './order.js';
import { 엑셀표본, 시트표본, 모양읽기, 꼬리값 } from './sheet.js';
import { 구성분석, 틀구성, 구성어긋남, 구성맞대기, 구성보강, 구성가림, PDF시트, 뜻말, 뜻차례, 머리뜻말, 열글 } from './form.js';
import * as FS from './fsaccess.js';
import * as DB from './firebase.js';

const state = {
  user: null,
  demo: false,
  root: null,        // 저장된 폴더 핸들 (있으면 파일을 바로 열 수 있습니다)
  files: [],
  열린파일: [],       // docs_files 그대로 — 금액은 「•」. state.files 는 담당자 자료를 합친 것
  담당: null,         // Map 문서 id → { md5, cipl } — 승인된 로그인일 때만
  batches: [],
  unassigned: [],
  boxes: [],            // 거래처 안에 손으로 만든 박스
  kinds: {},            // 파일 갈래 구분저장 — 경로 → cad/spread/ppt/pdf/etc
  loading: {},          // 차수별 상차일 — 고른 날(pick) · 확정한 날(fixed)
  quotes: [],           // 견적서 관리 — 드라이브에서 불러와 글자로 바꿔 둔 견적 파일
  overlay: {},
  rules: [],
  excluded: [],
  filter: { vendor: null, status: null, q: '' },
  openId: null,
  ciplBusy: new Set(),
  viewer: { list: [], idx: 0 },
  unsub: [],
  임시차수: [],         // 임시통합 — 연 구매사명의 차수(벤더피아 구매발주목록). 드라이브 차수와 따로 둡니다
  단서: {},                                         // docs_config/서류단서 — 거래처별 대표양식 단서
  캐시: { files: true, rules: true, kinds: true, 단서: true, overlay: true },   // 아직 서버 값을 못 봤으면 true — 그동안은 안 씁니다
};

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 텍스트화 표의 칸 글자 — 밑줄 꼴을 표준 _ 로 찍습니다(parse.js 밑줄보기). 날것은 그대로 둡니다.
const 보임 = (s) => esc(밑줄보기(s));
window.밑줄보기 = 밑줄보기;   // index.html 표(제품관리·단품관리·코드관리)도 같은 것을 씁니다
const fmtNum = (n) => (n == null ? '' : Number(n).toLocaleString('ko-KR'));
/* 차수가 어디까지 왔는지 한 마디 — 차수 카드와 차수 서랍 머리, 두 자리에 같은 것을 답니다.
   넷 가운데 하나도 없으면 아무것도 안 답니다(빈 글자). */
const 진행알약 = (b) => {
  const 말 = progressWord(b);
  return 말 ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-md bg-ink text-white shrink-0">${말}</span>` : '';
};

/* 차수 목록·서랍이 보는 차수 — 드라이브 차수 + 임시통합에서 연 차수. 셈(거래처 박스·제품관리·수량 건네기)은 state.batches 만 봅니다. */
const 모든차수 = () => (state.임시차수.length ? [...state.batches, ...state.임시차수] : state.batches);
const 차수이름 = (b) => b.제목 ?? `${b.batch}차`;
const fmtSize = (b) => (b == null ? '' : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);

/* ── 부팅 ─────────────────────────────────────────────── */

async function boot() {
  $('#loginForm').onsubmit = doSignIn;
  // 지난번 이메일을 채워 둔다 (비밀번호는 저장하지 않는다 — 폰 암호 관리자가 채운다)
  try {
    const last = localStorage.getItem('docs.lastEmail');
    if (last) {
      $('#email').value = last;
      setTimeout(() => $('#password').focus(), 60);
    }
  } catch (e) {}
  $('#demoLink').onclick = loadDemo;
  $('#btnSignOut').onclick = () => DB.signOut();
  $('#btnSync').onclick = $('#btnSync2').onclick = syncFromFolder;
  $('#scrim').onclick = closeDrawer;
  $('#viewerClose').onclick = closeViewer;
  $('#viewerPrev').onclick = () => stepViewer(-1);
  $('#viewerNext').onclick = () => stepViewer(1);
  $('#btnConnect').onclick = () => connectFolder().then((ok) => ok && renderConnectState());
  $('#search').oninput = (e) => { state.filter.q = e.target.value.trim(); render(); };
  document.addEventListener('keydown', (e) => {
    if (!$('#viewerScrim').hidden && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      return stepViewer(e.key === 'ArrowLeft' ? -1 : 1);
    }
    if (e.key !== 'Escape') return;
    const 단품판 = [...document.querySelectorAll('.vpm')].pop();   // 벤더피아 단품·상품 팝업이 맨 위
    if (단품판) return 단품판.remove();
    if (!$('#viewerScrim').hidden) return closeViewer();
    closeDrawer();
  });

  if (!FS.supported) {
    $('#unsupported').hidden = false;
    $('#btnSync2').disabled = true;
  }

  const forced = typeof SINGLE_FILE !== 'undefined' && SINGLE_FILE;
  if (forced || new URLSearchParams(location.search).has('demo')) return loadDemo();

  showLogin();
  try {
    await DB.watchAuth(async (user) => {
      state.user = user;
      if (!user) return showLogin();
      try {
        await 벤더피아문();   // 확장이 깔린 크롬이면 벤더피아에 로그인돼야 엽니다(11-02)
      } catch (e) {
        console.error('벤더피아 확인 실패', e);   // 문 때문에 앱이 안 열리면 안 됩니다
      }
      if (state.user !== user) return;
      try {
        await enterApp(user);
      } catch (e) {
        console.error('앱 열기 실패', e);
      }
    });
  } catch {
    const err = $('#loginError');
    err.textContent = '연결 실패 · 새로고침';
    err.hidden = false;
    $('#loginBtn').disabled = true;
  }
}

function showLogin() {
  $('#vpGate').hidden = true;
  for (const u of state.unsub) u();
  state.unsub = [];
  window.docs견적듣기(false);
  $('#login').hidden = false;
  $('#app').hidden = true;
}

async function enterApp(user) {
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#userEmail').textContent = user.email ?? '';
  가격허락 = null; state.담당 = null;         // 아이디가 바뀌면 가격 허락도 다시 봅니다
  $('#btnSignOut').hidden = false;
  $('#btnSync').hidden = !FS.supported;
  cloud('연결됨');

  renderConnectState();
  // 이 기기에 폴더 권한이 남아 있으면 파일을 바로 열 수 있습니다.
  // ⚠ 기다리지 않습니다(12-03) — 이 확인이 안 끝나 듣기가 안 켜지고 본문이 빈 채 멈췄습니다.
  if (FS.supported) FS.되살리기().then((h) => { if (h && state.user === user) { state.root = h; renderConnectState(); } });
  checkForUpdate();
  askSync();
  // 거래처 단서 — 듣지 않고 열 때 한 번. 못 읽어도 공통 낱말·이름 규칙은 그대로 돕니다.
  DB.서류단서읽기().then((r) => {
    if (r.ok) state.단서 = r.값;
    else console.warn('단서 못 읽음', r.why);
    state.캐시.단서 = false;
    applyParse();
  });

  state.unsub.push(
    DB.watchFiles((files, 캐시) => { state.열린파일 = files; 파일합치기(); state.캐시.files = 캐시; applyParse(); }),
    // 금액 — 벤더피아 로그인(화면 조건) + 입력폼 승인(저장소 규칙)일 때만(v0.126.0)
    ...(작업자.로그인 === true ? [DB.담당자듣기(담당자받기)] : []),
    DB.watchOverlay((ov, 캐시) => {
      state.overlay = ov; state.캐시.overlay = 캐시;
      칸그리기('빈 차수', () => { state.batches = 빈차수더하기(state.파일차수 ?? []); });
      render(); 칸그리기('첫 판', () => window.docsHomeRefresh?.());
      window.docs수량건네기?.().catch(() => {});   // 확정 발주서가 바뀌면 벤더피아로 가는 수량도 바뀝니다
    }),
    DB.watchRules((rules, 캐시) => { state.rules = rules; state.캐시.rules = 캐시; applyParse(); }),
    DB.watchBoxes((boxes) => { state.boxes = boxes; window.docsBoxesChanged?.(); }),
    DB.watchKinds((map, 캐시) => { state.kinds = map; state.캐시.kinds = 캐시; window.docsBoxesChanged?.(); saveKindsIfNew(); }),
    DB.watchLoading((map) => { state.loading = map; if (state.openId) renderDrawer(state.openId); })
  );
  // docs_quotes 는 견적서 판·제품관리에 있을 때만 듣습니다 (index.html docsPaint).
}

/* ── 벤더피아 로그인 문 · 작업자 (11-02 사장님) ─────────────────
   「일단 서류관리는 벤더피아연동과 깊은 관계가 있으니 프로그램이 시작되면 벤더피아연동의 로그인이 되어야
    서류관리 화면이 열리게 해주세요 … 사용자의 이름이나 아이디를 헤더에 작게 표기하여 모든 로그인한 작업자가
    어떤작업을 했는지 기록되게 해주세요」.
   · 벤더피아연동 확장(0.34.84~)의 `서류다리.js` 가 문서 뿌리에 `data-벤더피아연동` 을 달고, 물으면 배경 글이
     벤더피아에 (그 크롬의 로그인으로) 물어 { 로그인, 아이디, 이름 } 만 알려 줍니다. 비밀번호·쿠키는 안 옵니다.
   · 확장이 있으면: 로그인 안 됨(false) → 문(#vpGate). 됨 → 열림. 모름(null — 벤더피아에 못 닿음 등) → 열되 머리에 「벤더피아 ?」.
   · 확장이 없으면(폰·확장 없는 PC·옛 판): 여태처럼 Firebase 로그인만으로 열리고 머리에 「벤더피아 연동 없음」.
   · 열린 뒤에도 5분마다 다시 묻습니다 — 그 물음이 벤더피아 세션을 늘려 주고, 끊겼으면 문이 다시 덮습니다.
   ⚠ 문은 화면에서만 막습니다. 자료 권한은 여전히 Firebase 로그인(규칙)입니다. */
const 작업자 = { 확장: '', 로그인: null, 아이디: '', 이름: '', 까닭: '' };
let 벤더피아표 = 0;
const 확장판 = () => document.documentElement.getAttribute('data-벤더피아연동') ?? '';
function 벤더피아묻기(다시 = false) {
  return new Promise((ok) => {
    const 표 = ++벤더피아표;
    const 듣개 = (e) => {
      if (e.source !== window || e.data?.__vp !== '서류누구답' || e.data.표 !== 표) return;
      removeEventListener('message', 듣개);
      clearTimeout(시계);
      ok(e.data.답 ?? { 로그인: null, 까닭: '답 빔' });
    };
    const 시계 = setTimeout(() => { removeEventListener('message', 듣개); ok({ 로그인: null, 까닭: '답 없음' }); }, 25_000);
    addEventListener('message', 듣개);
    window.postMessage({ __vp: '서류누구', 표, 다시 }, location.origin);
  });
}
function 작업자칠하기() {
  const el = $('#vpWho');
  if (!el) return;
  const 누구 = 작업자.이름 && 작업자.아이디 ? `${작업자.이름}(${작업자.아이디})` : 작업자.이름 || 작업자.아이디;
  el.textContent = !작업자.확장 ? '벤더피아 연동 없음'
    : 작업자.로그인 === true ? `벤더피아 ${누구 || '✓'}`
    : 작업자.로그인 === false ? '벤더피아 끊김' : '벤더피아 ?';
  el.title = 작업자.까닭 || '';
  el.hidden = false;
}
function 작업자받기(r) {
  Object.assign(작업자, { 로그인: r?.로그인 ?? null, 까닭: r?.까닭 ?? '' });
  // 끊긴 동안에도 마지막 아이디는 들고 있습니다(기록에는 로그인일 때만 실림)
  if (r?.아이디) 작업자.아이디 = String(r.아이디);
  if (r?.이름) 작업자.이름 = String(r.이름);
  작업자칠하기();
}
let 문기다림 = null;
let 벤더피아시계 = null;
async function 벤더피아문() {
  // 확장 표는 document_start 에 달립니다. 늦게 달리는 경우만 잠깐 기다립니다.
  for (let i = 0; i < 8 && !확장판(); i++) await new Promise((r) => setTimeout(r, 100));
  작업자.확장 = 확장판();
  if (!작업자.확장) return 작업자칠하기();
  $('#vpGateWhy').textContent = '확인 중';
  작업자받기(await 벤더피아묻기());
  if (작업자.로그인 === false) await 문열어두기();
  벤더피아시계 ??= setInterval(async () => {
    if (문기다림) return;
    작업자받기(await 벤더피아묻기());
    if (작업자.로그인 === false) 문열어두기();
  }, 5 * 60_000);
}
/* 문을 덮고 로그인될 때까지 기다립니다 — 5초마다 · 이 탭으로 돌아올 때 · 「다시 확인」. */
function 문열어두기() {
  if (문기다림) return 문기다림;
  const 문 = $('#vpGate');
  문.hidden = false;
  document.documentElement.dataset.vpgate = '1';
  문기다림 = new Promise((ok) => {
    let 묻는중 = false;
    const 보기 = async (다시) => {
      if (묻는중) return;
      묻는중 = true;
      $('#vpGateWhy').textContent = '확인 중';
      const r = await 벤더피아묻기(다시);
      묻는중 = false;
      작업자받기(r);
      if (r?.로그인 === false) return void ($('#vpGateWhy').textContent = '로그인 안 됨');
      clearInterval(시계);
      removeEventListener('focus', 돌아옴);
      document.removeEventListener('visibilitychange', 돌아옴);
      문.hidden = true;
      delete document.documentElement.dataset.vpgate;
      문기다림 = null;
      ok();
    };
    const 돌아옴 = () => { if (document.visibilityState === 'visible') 보기(true); };
    const 시계 = setInterval(() => 보기(false), 5000);
    addEventListener('focus', 돌아옴);
    document.addEventListener('visibilitychange', 돌아옴);
    $('#vpGateRe').onclick = () => 보기(true);
    $('#vpGateWhy').textContent = '로그인 안 됨';
  });
  return 문기다림;
}
$('#vpGateOpen')?.addEventListener('click', () => window.open('https://vendorpia.com/', '_blank', 'noopener'));

/* 작업 기록 — 저장·변경 동작 한 번에 한 건(docs_작업기록). 실패해도 그 일은 막지 않습니다. 보기만 하는 동작은 안 적습니다. */
function 기록(일, 대상, 값) {
  if (state.demo || !state.user) return;
  const vp = 작업자.로그인 === true && (작업자.아이디 || 작업자.이름) ? { id: 작업자.아이디, name: 작업자.이름 } : null;
  DB.작업적기({
    일, 대상: String(대상 ?? '').slice(0, 300),
    값: 값 == null ? null : JSON.stringify(값).slice(0, 1000),
    vp, fb: state.user.email ?? '', uid: state.user.uid,
    확장: 작업자.확장 || null, 판: document.querySelector('.tracking-wider')?.textContent ?? '',
  }).catch((e) => console.warn('기록 못 함', e?.message));
}

/* 견적서 듣기 켜고 끄기 — 다른 판에서는 안 듣습니다(읽기 비용). 끈 뒤에도 마지막 목록은 남겨 둡니다. */
let 견적끄기 = null;
let 견적읽음 = false;
window.docs견적듣기 = (켜기) => {
  if (켜기 && !견적끄기 && state.user && !state.demo) {
    견적끄기 = DB.watchQuotes((list) => { state.quotes = list; 견적읽음 = true; window.docsQuotesChanged?.(); });
  } else if (!켜기 && 견적끄기) {
    견적끄기();
    견적끄기 = null;
  }
};
window.docs견적읽음 = () => 견적읽음 || state.demo;

async function doSignIn(e) {
  e.preventDefault();
  const btn = $('#loginBtn');
  const err = $('#loginError');
  err.hidden = true;
  btn.disabled = true;
  btn.textContent = '들어가는 중…';
  try {
    const _email = $('#email').value.trim();
    await DB.signIn(_email, $('#password').value);
    try { localStorage.setItem('docs.lastEmail', _email); } catch (e) {}
  } catch (ex) {
    err.textContent = DB.authMessage(ex.code);
    err.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = '로그인';
  }
}

async function loadDemo() {
  const data = typeof DEMO !== 'undefined' ? DEMO : await fetch('./data/demo.json').then((r) => r.json());
  state.demo = true;
  state.files = data.files;
  state.overlay = data.overlay ?? {};
  state.데모임시 = data.임시 ?? null;
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#userEmail').textContent = '데모';
  cloud('데모 데이터');
  if (new URLSearchParams(location.search).has('vp')) await 벤더피아문();   // 로컬 확인용 — 문만 봅니다
  renderConnectState();
  applyParse();
}

function cloud(text) {
  $('#cloudState').textContent = text;
}

function applyParse() {
  칸그리기('판정', () => {
    const { batches: 낱개, unassigned, excluded } = buildBatches(state.files, state.rules, state.단서, 구성일);
    // 내용이 같고 양식만 다른 발주서는 발주서 칸에서 한 판으로 접습니다(11-07, js/match.js 같은발주인가).
    const batches = 낱개.map((b) => 칸그리기(`양식 묶기 ${b.id}`, () => 양식묶기(b)) ?? b);
    state.파일차수 = batches;
    state.batches = 빈차수더하기(batches);
    state.unassigned = unassigned;
    state.excluded = excluded;
  });
  const has = state.files.length > 0;
  $('#empty').hidden = has;
  $('#dash').hidden = !has;
  render();
  칸그리기('첫 판', () => window.docsHomeRefresh?.());
  saveKindsIfNew();
  // 차수별 수량을 창고에 얹습니다 — 벤더피아가 읽어 갑니다. 바뀐 것이 없으면 아무 일도 안 합니다.
  window.docs수량건네기?.().catch(() => {});
  슬랙알리기();
}

/* 슬랙 서류관리 채널 알림 (12-13) — 판정은 여기(앱)서 하니, 판정한 상태를 `docs_config/슬랙` 한 건에 적고
   웹앱에 「슬랙」 한 번 부릅니다. 지난번과 견줘 바뀐 차수만 올리는 일·웹훅 주소(스크립트 속성 slackHook)는 서버가 맡습니다.
   ⚠ 서버 값을 본 뒤에만 · 이 브라우저가 이미 적은 것과 같으면 쓰지도 부르지도 않습니다(쓰기 +1 은 바뀔 때만). */
let 슬랙시계 = null;
function 슬랙알리기() {
  if (state.demo || !state.user) return;
  if (state.캐시.files || state.캐시.rules || state.캐시.단서) return;
  clearTimeout(슬랙시계);
  슬랙시계 = setTimeout(async () => {
    try {
      const 상태 = 슬랙상태(state.파일차수);
      if (!상태.length) return;
      const 글 = JSON.stringify(상태);
      if (localStorage.getItem('슬랙지문') === 글) return;
      await DB.슬랙상태쓰기(글, state.user?.email);
      localStorage.setItem('슬랙지문', 글);
      const url = await DB.syncUrl();
      if (url) await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ 일: '슬랙' }) });
    } catch (e) {
      console.warn('슬랙 알림 실패:', e?.message);
    }
  }, 3000);
}

/* 발주하기로 만든 빈 차수(11-02) — 파일이 아직 없어 buildBatches 에는 안 나옵니다.
   서버가 overlay 에 적은 folder 칸으로 빈 박스를 세웁니다. 파일이 들어오면 같은 id 의 차수가 그 자리를 갖습니다. */
function 빈차수더하기(batches) {
  const 있는 = new Set(batches.map((b) => b.id));
  const 빈 = Object.entries(state.overlay ?? {})
    .filter(([id, ov]) => ov?.folder && /^.+::\d{2}-\d{2}$/.test(id) && !있는.has(id))
    .map(([id]) => {
      const [vendor, batch] = id.split('::');
      const [year, no] = batch.split('-').map(Number);
      return summarize({ id, vendor, batch, year, no, docs: [] });
    });
  if (!빈.length) return batches;
  return [...batches, ...빈].sort((a, b) => b.year - a.year || b.no - a.no || a.vendor.localeCompare(b.vendor));
}

/* 갈래를 적어 둡니다 — 새로 들어온 파일 것만. 이미 적힌 것은 그대로 둡니다
   (사람이 옮겨 놓은 것을 확장자로 되돌리면 안 됩니다).
   달라진 것이 없으면 아예 쓰지 않습니다 — 매번 다 쓰면 무료 한도를 넘습니다. */
let 갈래쓴적 = '';     // 같은 것을 두 번 쓰지 않게 — 실패해도 매번 다시 쓰지 않습니다
async function saveKindsIfNew() {
  if (state.demo || !state.user) return;
  if (state.캐시.files || state.캐시.rules || state.캐시.kinds || state.캐시.단서) return;   // 캐시 값으로 쓰면 남이 고친 갈래를 덮습니다
  const 적힌것 = state.kinds ?? {};
  const 새것 = {};
  for (const d of state.unassigned)
    if (!(d.path in 적힌것)) 새것[d.path] = kindOf(d.name ?? d.display ?? '');
  const 열쇠 = Object.keys(새것).sort().join('|');
  if (!열쇠 || 열쇠 === 갈래쓴적) return;
  갈래쓴적 = 열쇠;
  try {
    await DB.saveKinds({ ...적힌것, ...새것 }, state.user?.email);
  } catch (e) {
    console.warn('종류 저장 실패:', e.message);
  }
}

/* ── 켤 때 드라이브 한 번 확인 ────────────────────────── */

/**
 * 앱을 켜거나 새로고침하면 Apps Script 에 "드라이브 좀 봐줘" 하고 부릅니다.
 * 바뀐 게 없으면 저쪽에서 지문만 비교하고 끝나므로 부담이 없습니다.
 * 답은 안 받습니다 — 결과는 어차피 Firestore 구독으로 흘러들어옵니다.
 *
 * 새로고침을 연달아 눌러도 1분에 한 번만 부릅니다.
 */
const SYNC_GAP = 60_000;

async function askSync() {
  if (state.demo) return;
  try {
    const last = Number(sessionStorage.getItem('lastAsk') ?? 0);
    if (Date.now() - last < SYNC_GAP) return;

    const url = await DB.syncUrl();
    if (!url) return; // 아직 웹앱을 배포하지 않았으면 조용히 넘어갑니다

    sessionStorage.setItem('lastAsk', String(Date.now()));
    cloud('드라이브 확인 중…');
    // 다른 출처라 응답은 못 읽습니다. 부르기만 하면 됩니다.
    await fetch(url, { mode: 'no-cors', cache: 'no-store' });
    cloud('연결됨');
  } catch {
    cloud('연결됨');
  }
}

/* ── 드라이브 스캔 → 클라우드 업로드 ──────────────────── */

async function syncFromFolder() {
  if (state.demo) return toast('데모 · 못 올림');
  try {
    const root = state.root ?? (await FS.pickFolder());
    if (!(await FS.ensurePermission(root, { prompt: true }))) return toast('폴더 권한 필요');
    state.root = root;

    cloud('폴더 읽는 중…');
    const { files } = await FS.scan(root, { onProgress: (n) => cloud(`${n}개 읽는 중…`) });

    cloud('올리는 중…');
    await DB.replaceFiles(files, (done, total) => cloud(`올리는 중 ${done}/${total}`));
    기록('드라이브 스캔', root.name, { n: files.length });
    cloud('연결됨');
    toast(`${files.length}개 올림`);
  } catch (e) {
    cloud('연결됨');
    if (e?.name !== 'AbortError') toast(`실패: ${e.message}`);
  }
}

/* ── 렌더 ─────────────────────────────────────────────── */

function visible() {
  const { vendor, status, q } = state.filter;
  const needle = q.toLowerCase();
  return 모든차수().filter((b) => {
    if (vendor && b.vendor !== vendor) return false;
    if (!vendor && b.임시) return false;
    if (status === 'issue' && !b.issues.length) return false;
    if (status && status !== 'issue' && b.status !== status) return false;
    if (needle) {
      const hay = `${b.vendor} ${b.batch} ${b.제목 ?? ''} ${b.docs.map((d) => d.display).join(' ')}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}

/**
 * 파일 위에 마우스를 올렸을 때 뜨는 설명.
 * 중국어 파일명이면 대충이라도 무슨 서류인지 같이 보여줍니다.
 */
function fileTitle(d) {
  const gloss = glossCJK(d.name ?? d.display);
  return gloss ? `${d.path}\n\n${gloss}` : d.path;
}

/**
 * 이름에 차수가 없는데 묶음에 들어온 서류에 근거를 달아 줍니다.
 * 번호로 이은 건 확실하고, 선적일로 이은 건 추정입니다.
 */
function linkBadge(d) {
  /* 세 등급을 **한 자**에서 가져옵니다(js/match.js 적합성). 여기서 또 가르지 마십시오.
     이름·폴더에 차수가 적힌 서류는 딱지를 안 답니다 — 볼 것이 없는데 줄만 늘립니다. */
  const { 등급, 까닭, 갈자리 } = 적합성(d);
  if (등급 === '맞음')
    return d.joinedBy
      ? `<span class="text-[10px] font-bold text-info bg-chip rounded px-1.5 py-0.5 shrink-0"
               title="${esc(`${까닭} 같음`)}">번호</span>`
      : '';
  if (등급 === '아마')
    return `<span class="text-[10px] font-bold text-warn bg-[#fdf3e3] rounded px-1.5 py-0.5 shrink-0"
                  title="${esc(`${까닭} — 추정`)}">추정</span>`;
  /* 못 붙은 서류 — 가까웠던 차수를 딱지에 적습니다.
     사장님 10-15 「어느 차수에 맞는지 그 차수 이름을 같이 적으십시오」.
     물음표를 답니다 — 짐작이지 정한 것이 아닙니다. */
  const 가까운 = 갈자리?.[0];
  return `<span class="text-[10px] font-bold text-danger bg-[#fdeaea] rounded px-1.5 py-0.5 shrink-0"
                title="${esc(가까운 ? `${까닭} · ${가까운.batch} 와 ${가까운.gap}일 차이` : 까닭)}">${
    가까운 ? esc(`${가까운.batch}?`) : '끈 없음'}</span>`;
}

/**
 * 같은 파일이 여러 벌이면 몇 벌인지 배지로 붙입니다.
 * 목록에는 한 건만 나오므로, 나머지가 어디 있는지는 툴팁으로 봅니다.
 */
function copyBadge(d) {
  if (!d.copies?.length) return '';
  const where = d.copies.join('\n');
  return `<span class="text-[10px] font-bold text-faint bg-chip rounded px-1.5 py-0.5 shrink-0"
                title="${esc(`같은 파일:\n${where}`)}">${d.copies.length + 1}벌</span>`;
}

/** 단계 키 → 짧은 이름. 검색 결과에 배지로 붙입니다. */
const STAGE_LABEL = Object.fromEntries([...STAGES, ...ASIDE].map((s) => [s.key, s.short ?? s.label]));

/**
 * 검색어에 걸리는 파일을 전부 모읍니다.
 * 차수에 붙은 것뿐 아니라 미분류·제외된 것까지 — 스캔한 파일이면 다 나옵니다.
 */
function fileHits() {
  const { vendor, q } = state.filter;
  const needle = q.toLowerCase();
  if (!needle) return [];
  const all = [
    ...state.batches.flatMap((b) => b.docs.map((d) => ({ ...d, where: `${b.batch}차`, batchId: b.id }))),
    ...state.unassigned.map((d) => ({ ...d, where: '차수 없음' })),
    ...state.excluded.map((d) => ({ ...d, where: '제외됨', off: true })),
  ];
  return all.filter((d) => {
    if (vendor && d.vendor !== vendor) return false;
    return `${d.display} ${d.path}`.toLowerCase().includes(needle);
  });
}

function renderFileHits() {
  const box = $('#fileHits');
  box.hidden = !state.filter.q;
  if (box.hidden) return;

  const hits = fileHits();
  const shown = hits.slice(0, 200);
  const row = (d) => `
    <li class="py-2 flex items-center gap-3 ${d.off ? 'opacity-55' : ''}">
      <button data-file="${esc(d.path)}" title="${esc(fileTitle(d))}"
              class="text-left text-[13px] text-info hover:underline truncate min-w-0 flex-1">${esc(d.display)}</button>
      ${linkBadge(d)}${copyBadge(d)}
      <span class="text-[11px] font-semibold text-faint shrink-0">${esc(d.vendor)}</span>
      <span class="text-[11px] font-bold shrink-0 w-[64px] text-right ${d.off ? 'text-faint' : ''}">${esc(d.where)}</span>
      <span class="text-[11px] text-faint shrink-0 w-[80px] text-right">${esc(STAGE_LABEL[d.stageKey] ?? '')}</span>
      <span class="text-[11px] text-faint shrink-0 w-[74px] text-right leading-tight">${esc(d.date ?? '')}${
        (() => { const o = 올린날(d); return o ? `<br /><span class="text-[10px]">${esc(o)}</span>` : ''; })()}</span>
    </li>`;

  box.innerHTML = `
    <div class="card p-5">
      <div class="flex items-center gap-2 mb-3">
        <h2 class="text-[13px] font-bold text-faint tracking-wide">파일 검색</h2>
        <span class="text-[12px] text-faint font-semibold">${hits.length}건</span>
        ${hits.length > shown.length ? `<span class="text-[11px] text-faint">· 앞 ${shown.length}건</span>` : ''}
      </div>
      ${hits.length
        ? `<ul class="divide-y divide-line">${shown.map(row).join('')}</ul>`
        : '<p class="text-[13px] text-muted">걸리는 파일 없음</p>'}
    </div>`;

  for (const el of box.querySelectorAll('[data-file]')) {
    el.onclick = () => openDoc(hits.find((d) => d.path === el.dataset.file));
  }
}

/* 한 칸이 터져도 나머지는 그립니다(12-03). 무엇이 터졌는지는 콘솔에. */
function 칸그리기(이름, fn) {
  try {
    return fn();
  } catch (e) {
    console.error(`그리기 실패 · ${이름}`, e);
  }
}

function render() {
  if ($('#dash').hidden) return;
  칸그리기('거래처 칩', renderChips);
  칸그리기('파일 찾기', renderFileHits);
  칸그리기('차수 목록', renderGrid);
  칸그리기('첫 판', () => window.docsHomeRefresh?.());
  if (state.openId) 칸그리기('차수 서랍', () => renderDrawer(state.openId));
}

function renderChips() {
  const vendors = [...new Set(state.batches.map((b) => b.vendor))].sort();
  const chip = (label, on, act) =>
    `<button class="chip ${on ? 'chip-on' : 'chip-off'}" data-act="${act}">${esc(label)}</button>`;

  $('#vendorChips').innerHTML =
    chip('전체 거래처', !state.filter.vendor, 'v:') + vendors.map((v) => chip(v, state.filter.vendor === v, `v:${v}`)).join('');

  $('#statusChips').innerHTML = [
    chip('전체', !state.filter.status, 's:'),
    chip('진행 중', state.filter.status === 'active', 's:active'),
    chip('완료', state.filter.status === 'done', 's:done'),
    chip('문제 있음', state.filter.status === 'issue', 's:issue'),
  ].join('');

  for (const el of document.querySelectorAll('[data-act]')) {
    el.onclick = () => {
      const [kind, val] = el.dataset.act.split(':');
      if (kind === 'v') state.filter.vendor = val || null;
      else state.filter.status = val || null;
      render();
    };
  }
}

/* 일곱 단계를 동그란 점 일곱 개로 — 끝난 것은 찬 점, 아직은 빈 점.
   에이엠티 공정관리의 그 점과 같은 크기(6px)로 맞췄습니다. 단계는 늘 일곱이라
   줄을 넘지 않습니다. 무엇이 끝났는지는 원래 쓰던 판정을 그대로 씁니다. */
function stageDots(b) {
  return STAGES.map((s) => {
    const filled = b.stages.find((x) => x.key === s.key).docs.length > 0;
    return `<span title="${s.id}. ${esc(s.label)}" class="w-1.5 h-1.5 rounded-full shrink-0 ${filled ? 'bg-ink' : 'bg-line'}"></span>`;
  }).join('');
}

function renderGrid() {
  const list = visible();
  $('#emptyState').hidden = list.length > 0;
  // 발주하기 — 차수 폴더를 만드는 거래처(제헤우드·해피코)로 걸렀을 때만, 맨 앞에.
  const 발주곳 = state.filter.vendor && 발주되나(state.filter.vendor) ? state.filter.vendor : '';
  $('#grid').innerHTML = (발주곳 ? `<button type="button" class="dhh-newbox" id="btnNewBatch">
       <b>＋</b><span>발주하기</span></button>` : '') + list
    .map((b) => {
      const warn = b.issues.filter((i) => i.level === 'warn').length;
      const info = b.issues.filter((i) => i.level === 'info').length;
      return `
      <button class="card p-3.5 text-left hover:border-ink/25 hover:shadow transition-all" data-open="${esc(b.id)}">
        <div class="flex items-start justify-between gap-3 mb-2">
          <div>
            <div class="text-[11px] font-bold text-faint tracking-wide">${esc(b.vendor)}${b.임시 ? ` · PO ${esc(b.batch)}` : ''}</div>
            <div class="text-[16px] font-bold leading-tight">${esc(차수이름(b))}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-[15px] font-bold leading-tight">${b.done}<span class="text-faint text-[12px]">/7</span></div>
          </div>
        </div>
        <div class="flex items-center gap-[3px] mb-2">${stageDots(b)}</div>
        <div class="flex items-center gap-2 flex-wrap text-[11px] font-semibold">
          ${진행알약(b)}
          ${b.lastDate ? `<span class="text-faint">최근 ${esc(b.lastDate)}</span>` : ''}
          <span class="text-faint">${b.임시 ? `${b.docs[0]?.임시?.줄수 ?? 0}줄` : `서류 ${b.docs.length}건`}</span>
          ${warn ? `<span class="text-warn">이상 ${warn}</span>` : ''}
          ${info ? `<span class="text-faint">중복 ${info}</span>` : ''}
        </div>
      </button>`;
    })
    .join('');

  for (const el of document.querySelectorAll('[data-open]')) el.onclick = () => openDrawer(el.dataset.open);
  if (발주곳) $('#btnNewBatch').onclick = () => 발주하기(발주곳);
}

/* ── 드라이브 미리보기 ───────────────────────────────── */

const driveEmbed = (id) => `https://drive.google.com/file/d/${id}/preview`;
const driveOpen = (id) => `https://drive.google.com/file/d/${id}/view`;
const driveThumb = (id, w) => `https://drive.google.com/thumbnail?id=${id}&sz=w${w}`;

/* 새로 올린 사진은 드라이브가 썸네일을 다 만들기 전이라 처음 받기에 실패하곤 합니다.
   그때 지우지 말고 「준비 중」 딱지를 두고 5초 → 15초 → 30초 뒤 다시 받습니다.
   세 번 다 못 받으면 「그림 없음」 — 누르면 여는 건 그대로입니다. */
const THUMB_RETRY = [5, 15, 30];
const thumbImg = (id, w, cls, extra = '') =>
  `<img src="${driveThumb(id, w)}" data-thumb="${esc(id)}" data-w="${w}" class="${cls}" ${extra} />`;

function thumbChip(img, 말) {
  let chip = img.parentElement?.querySelector(':scope > [data-thumb-chip]');
  if (!chip && img.parentElement) {
    const id = img.dataset.thumb;
    const 덩이 = img.closest('button, a');
    chip = document.createElement(덩이 ? 'span' : 'a');
    if (!덩이) { chip.href = driveOpen(id); chip.target = '_blank'; chip.rel = 'noopener'; }
    chip.dataset.thumbChip = '';
    const 겹침 = getComputedStyle(img.parentElement).position !== 'static';
    chip.className = `${겹침 ? 'absolute inset-0 m-auto w-fit h-fit ' : ''}text-[10px] font-bold text-faint bg-chip rounded px-1.5 py-0.5`;
    img.after(chip);
  }
  if (chip) chip.textContent = 말;
}

document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.dataset.thumb) return;
  const n = Number(img.dataset.try ?? 0);
  if (n >= THUMB_RETRY.length) { thumbChip(img, '그림 없음'); img.remove(); return; }
  img.dataset.try = n + 1;
  img.style.opacity = '0';
  thumbChip(img, '준비 중');
  setTimeout(() => {
    if (!img.isConnected) return; // 서랍이 다시 그려졌으면 새 그림이 알아서 받습니다
    img.loading = 'eager';
    img.src = `${driveThumb(img.dataset.thumb, img.dataset.w)}&t=${Date.now()}`;
  }, THUMB_RETRY[n] * 1000);
}, true);

document.addEventListener('load', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.dataset.thumb || !img.dataset.try) return;
  img.style.opacity = '';
  img.parentElement?.querySelector(':scope > [data-thumb-chip]')?.remove();
}, true);

const driveSearch = (name) => `https://drive.google.com/drive/search?q=${encodeURIComponent(name)}`;

/** 브라우저가 그대로 그려줄 수 있는 확장자 */
const INLINE_KIND = {
  pdf: 'pdf',
  jpg: 'img', jpeg: 'img', png: 'img', gif: 'img', webp: 'img', bmp: 'img', svg: 'img',
  txt: 'txt', csv: 'txt', json: 'txt', md: 'txt',
  // html은 살아있는 도구인 경우가 많습니다 — 눈으로만 보게 따로 다룹니다.
  html: 'tool',
  // 거래처 발주서·인보이스 대부분이 엑셀입니다 — 표로 직접 그려서 보여줍니다.
  xlsx: 'sheet', xls: 'sheet', xlsm: 'sheet',
};

/* 드라이브에 올린 날 — 가장 최근 파일을 찾으시라고 함께 적습니다.
   ⚠ 보여 주기에만 씁니다. 차수 묶기·정렬은 예전대로 d.date(파일 이름에서 읽은 날)입니다.
   ⚠ 날은 한국 기준으로 자릅니다. UTC 로 자르면 아침 9시 전에 올린 것이 전날로
     밀려서, 가장 최근 파일을 찾으시는 데 되레 방해가 됩니다. */
const 한국날 = (ms) => {
  const t = new Date(ms + 9 * 60 * 60 * 1000);   // +9 를 더하고 UTC 로 읽으면 한국 날입니다
  return { 해: t.getUTCFullYear(), 달: t.getUTCMonth() + 1, 날: t.getUTCDate() };
};
const 날적기 = (ms) => {
  const { 해, 달, 날 } = 한국날(ms);
  const 짧게 = String(달).padStart(2, '0') + '-' + String(날).padStart(2, '0');
  // 올해 것은 MM-DD 로 짧게, 지난해 것은 해까지 적습니다 — 여러 해가 섞여도 헷갈리지 않습니다.
  return 해 === 한국날(Date.now()).해 ? 짧게 : `${해}-${짧게}`;
};

/* ctime 이 있으면 '올린', 아직 안 올라왔으면 mtime 으로 갈음해 '고친' 이라 적습니다.
   드라이브가 마지막으로 고친 날을 올린 날이라고 단정하지 않습니다.
   ctime 이 다 차면 '고친' 은 저절로 사라집니다. */
function 올린날(d) {
  const c = Number(d?.ctime) || 0;
  if (c) return `올린 ${날적기(c)}`;
  const m = Number(d?.mtime) || 0;
  return m ? `고친 ${날적기(m)}` : '';
}

/** 파일 한 줄에 붙는 '날짜 · 올린날 · 크기'. 네 자리가 같은 말을 쓰게 한 군데서 만듭니다. */
function 파일메타(d) {
  return [d.date, 올린날(d), fmtSize(d.size)].filter(Boolean).join(' · ');
}

/** 브라우저가 못 그리는 형식인지 — 도면(dxf·dwg) 처럼 INLINE_KIND 에 없는 것들입니다. */
const 못그리는형식 = (doc) =>
  !INLINE_KIND[(String(doc?.name ?? doc?.display ?? '').split('.').pop() ?? '').toLowerCase()];

/* 서류 보내기 — 카톡·위챗·메일로 넘깁니다.
   링크로는 중국 거래처가 못 엽니다(중국에서 구글 드라이브가 막혀 있습니다).
   그래서 파일째 보냅니다 — 웹앱이 사장님 계정으로 파일 알맹이를 내주고, 폰이 그것을
   공유판에 넘깁니다.

   ⚠ 두 걸음입니다. navigator.share 는 손가락이 닿은 그 순간에 불러야 해서, 파일을
     받아오는 동안 기다리면 아이폰이 막습니다.
       첫 탭 — 받아 둡니다(단추가 '보내기 ✓' 로 바뀝니다).
       둘째 탭 — 기다림 없이 바로 보냅니다.
   ⚠ 크롬 계열은 파일째 나가는 꼴이 정해져 있습니다(PDF·사진 등 — parse.js 파일째공유되나).
     엑셀은 canShare 가 참이라 해 놓고 share 에서 거절합니다(크롬 156 으로 재 봤습니다).
     거절당하면 탭의 힘이 이미 써 버려져 다음 share 도 막혀, 예전엔 메일 창으로 떨어졌습니다.
     그래서 안 나갈 꼴은 파일을 시도하지 않습니다.
       엑셀·워드·피피티 — 첫 탭에 서버가 PDF 로 바꿔 받아 둡니다(「변환 중」 → 「PDF ✓」), 둘째 탭에 파일째.
         링크가 먼저 나가지 않게 공유판을 띄우지 않습니다. 중국에서 드라이브 링크는 안 열립니다.
       도면·zip, 또는 PDF 를 못 받으면 — 곧장 공유판(링크, 카톡·위챗이 뜹니다). 단추 「링크만」.
   ⚠ 웹앱에 그 자리가 아직 없으면(배포 전) 조용히 옛 길(링크)로 갑니다. 안 깨집니다. */
const 받아둔파일 = new Map();      // 경로 → File. 서랍을 닫으면 비웁니다.
const 파일막힘 = new Set();        // 파일째 보내다 거절당한 경로. 다음 탭부터 공유판(링크)으로 갑니다.
const PDF받는중 = new Set();       // 지금 변환 받는 경로
let PDF길없음 = false;             // 서버가 PDF 를 못 줍니다(자물쇠·옛 판 등). 한 번 겪으면 이 창에서는 곧장 링크로.
const PDF말 = { off: 'PDF 꺼짐 · 설정 필요', who: 'PDF 권한 없음', big: 'PDF 너무 큼', read: 'PDF 변환 실패', kind: 'PDF 안 되는 꼴' };
const 크롬계열 = !!navigator.userAgentData;   // 크롬·엣지·삼성. 사파리·아이폰 크롬은 없습니다.
const 파일째될이름 = (이름) => 파일째공유되나(이름, 크롬계열);
const 파일째되나 = (file) => 파일째될이름(file.name) && !!navigator.canShare?.({ files: [file] });

/** 파일째 공유. 거절당하면 탭의 힘이 없어 뒤따르는 공유판도 안 뜹니다 — 다음 탭을 받습니다. */
async function 파일공유(doc, file, 이름) {
  try {
    await navigator.share({ files: [file], title: 이름 });
    return true;
  } catch (e) {
    if (e?.name === 'AbortError') return false;    // 사장님이 그만두신 것입니다
    파일막힘.add(doc.path);
    받아둔파일.delete(doc.path);
    단추글(doc.path, '링크만');
    toast('한 번 더');
    return false;
  }
}

/**
 * 파일을 뒤에서 조용히 받아 둡니다. 공유판은 이미 떠 있으니 여기서 무슨 일이 나도
 * 화면에 빨간 글을 띄우지 않습니다 — 놀라실 일이 아닙니다.
 * 받아 두면 단추가 「보내기 ✓」 로 바뀌고, 둘째 탭에 파일째 나갑니다.
 * 못 받으면 아무것도 안 담아 둡니다 — 다음 탭에 다시 해 봅니다.
 */
function 받아두기(doc) {
  if (!doc?.driveId || 받아둔파일.has(doc.path) || !navigator.canShare) return;
  // 받아 봐야 못 보내는 꼴입니다 — 받지 않고 딱지만 답니다.
  if (파일막힘.has(doc.path) || !파일째될이름(doc.name ?? doc.display)) return 단추글(doc.path, '링크만');
  웹앱에서받기(doc)
    .then((받은것) => {
      if (받은것 instanceof File) {
        // 파일째 못 보내는 기계에서는 ✓ 를 붙이지 않습니다 — 둘째 탭도 링크로 갑니다.
        // 붙여 두면 거짓말이 됩니다.
        if (!파일째되나(받은것)) return;
        받아둔파일.set(doc.path, 받은것);
        단추글(doc.path, '보내기 ✓');
        toast('받음');
      } else if (받은것 === 'big') {
        단추글(doc.path, '링크만');       // 파일로는 못 붙입니다. 링크는 이미 갔습니다.
      }
    })
    .catch(() => {});                      // 삼킵니다
}

/** 보내기 단추 글자. 서랍을 다시 그려도 PDF 진행이 안 사라지게 합니다. */
function 보내기글(doc) {
  if (!doc?.driveId || !PDF로바꿀꼴(doc.name ?? doc.display) || 파일째될이름(doc.name ?? doc.display)) return '보내기';
  if (PDF받는중.has(doc.path)) return '변환 중';
  if (받아둔파일.has(doc.path)) return 'PDF ✓';
  return 파일막힘.has(doc.path) || PDF길없음 ? '링크만' : '보내기';
}

/** 첫 탭 — PDF 로 받아 둡니다. 다 받으면 둘째 탭이 파일째 나갑니다. 못 받으면 둘째 탭이 링크로 갑니다. */
function PDF받아두기(doc) {
  if (PDF받는중.has(doc.path)) return toast('변환 중');
  PDF받는중.add(doc.path);
  단추글(doc.path, '변환 중');
  toast('변환 중');
  웹앱에서받기(doc, true)
    .then((받은것) => {
      PDF받는중.delete(doc.path);
      if (받은것 instanceof File && /\.pdf$/i.test(받은것.name) && 파일째되나(받은것)) {
        받아둔파일.set(doc.path, 받은것);
        단추글(doc.path, 'PDF ✓');
        toast('한 번 더');
        return;
      }
      파일막힘.add(doc.path);
      // 이 서류만의 일이면 다른 서류는 계속 PDF 로 해 봅니다.
      if (받은것 !== 'big' && 받은것 !== 'read') PDF길없음 = true;
      단추글(doc.path, '링크만');
      toast(`${PDF말[받은것] ?? 'PDF 연결 실패'} · 한 번 더`);
    })
    .finally(() => PDF받는중.delete(doc.path));
}

async function 서류보내기(doc) {
  const 이름 = doc?.display ?? doc?.name ?? '서류';
  const 링크 = doc?.driveId ? driveOpen(doc.driveId) : null;

  // ① 이미 받아 둔 파일이 있으면 기다림 없이 바로 보냅니다 (둘째 탭).
  const 든것 = 받아둔파일.get(doc?.path);
  if (든것 && !파일막힘.has(doc.path) && 파일째되나(든것)) {
    await 파일공유(doc, 든것, 이름);
    return;
  }

  // ② 이 기기 폴더가 붙어 있으면 파일째 보냅니다 (맥·PC 크롬. 아이폰에는 이 길이 없습니다).
  if (state.root && navigator.canShare && !파일막힘.has(doc?.path) && 파일째될이름(doc?.name ?? doc?.display)) {
    const file = await FS.getFileByPath(state.root, doc.path).catch(() => null);
    if (file && 파일째되나(file)) {
      if (await 파일공유(doc, file, 이름)) toast('보냄');
      return;
    }
  }

  // 크롬에서 엑셀·워드·피피티 — PDF 로 바꿔 받습니다. 링크는 안 띄웁니다.
  if (doc?.driveId && navigator.canShare && !PDF길없음 && !파일막힘.has(doc.path)
      && PDF로바꿀꼴(doc.name ?? doc.display) && !파일째될이름(doc.name ?? doc.display)) {
    PDF받아두기(doc);
    return;
  }

  // ③ 공유판을 먼저 띄웁니다 — 카톡·위챗·메일·문자가 한 판에 뜹니다.
  //    ⚠ 여기서 기다리면 안 됩니다. 사파리는 손가락을 뗀 뒤 한참 지나서 부르는 share 를
  //      막습니다. 전에는 파일을 받아 온 다음 불렀는데, 웹앱이 안 답하면 20초까지 기다리다
  //      그 사이 창이 닫혀 아무 일도 안 일어났습니다.
  //    파일 받아 두기는 그 뒤에서 조용히 돌립니다. 둘째 탭부터 파일째 나갑니다.
  if (링크 && navigator.share) {
    받아두기(doc);                         // 기다리지 않습니다
    try {
      await navigator.share({ title: 이름, text: 이름, url: 링크 });
      return;
    } catch (e) {
      if (e?.name === 'AbortError') return;
      // 공유판이 막히면 아래 메일로 물러납니다.
    }
  }

  // ④ 공유판이 없는 자리(맥·PC 브라우저 등) — 메일로 물러납니다.
  if (링크) {
    메일로(이름, 링크);
    return;
  }
  toast('주소 없음');
}

/* 웹앱에서 파일 알맹이를 받아 옵니다.
   ⚠ Content-Type 은 text/plain 이어야 합니다. application/json 이면 브라우저가 먼저
     OPTIONS 를 묻는데, Apps Script 는 그 물음에 답을 못 해 통째로 막힙니다.
   돌려주는 것 — File(성공) · 'big'(너무 큼) · null(그 밖에 전부. 조용히 옛 길로).
   pdf 면 못 받았을 때 서버의 까닭 글자(off·who·read…)까지 돌려줍니다. */
async function 웹앱에서받기(doc, pdf = false) {
  const 그만 = new AbortController();
  const 시계 = setTimeout(() => 그만.abort(), pdf ? 120_000 : 20_000);   // 변환은 사본·내보내기로 더 걸립니다
  try {
    const [url, idToken] = await Promise.all([DB.syncUrl(), DB.idToken()]);
    if (!url || !idToken) return null;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ idToken, driveId: doc.driveId, ...(pdf ? { pdf: true } : {}) }),
      signal: 그만.signal,
    });
    if (!res.ok) return null;
    const r = await res.json();            // 옛 배포는 글자만 돌려줘 여기서 걸립니다
    if (!r?.ok) return pdf ? r?.why ?? null : r?.why === 'big' ? 'big' : null;
    const 글 = atob(r.b64);
    const 바이트 = new Uint8Array(글.length);
    for (let i = 0; i < 글.length; i++) 바이트[i] = 글.charCodeAt(i);
    return new File([바이트], r.name || doc.display, { type: r.mime });
  } catch {
    return null;                           // 아직 배포 전이면 조용히 옛 길로
  } finally {
    clearTimeout(시계);
  }
}

/** 그 서류 줄의 보내기 단추 글자만 바꿉니다. */
function 단추글(path, 글) {
  const el = $('#drawerBody')?.querySelector(`[data-send="${CSS.escape(path)}"] span`);
  if (el) el.textContent = 글;
}

/** 메일 쓰기 창을 엽니다. 링크는 본문에 넣습니다. */
function 메일로(이름, 링크) {
  const a = document.createElement('a');
  a.href = `mailto:?subject=${encodeURIComponent(이름)}&body=${encodeURIComponent(`${이름}\n${링크}`)}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast('메일 쓰기');
}

/* 원본을 그대로 엽니다 — 판을 한 번 더 누르게 하지 않습니다.
   드라이브 파일은 새 창으로(틀에 넣으면 로그인이 막힙니다),
   이 기기에서 읽은 파일은 내려받아 기본 프로그램으로 넘깁니다.
   ⚠ 새 창은 손가락이 닿은 그 순간에 열어야 사파리가 막지 않습니다. */
function 원본열기(doc, url = null) {
  const 드라이브 = !url && doc?.driveId;
  if (!드라이브 && !url) return false;
  try {
    // 링크를 만들어 누릅니다. window.open 보다 사파리가 덜 막고,
    // noopener 를 붙인 window.open 은 규칙상 늘 null 을 돌려줘 성공 여부를 알 수 없습니다.
    const a = document.createElement('a');
    if (드라이브) {
      a.href = driveOpen(doc.driveId);
      a.target = '_blank';
      a.rel = 'noopener';
    } else {
      a.href = url;
      a.download = doc?.display ?? doc?.name ?? '파일';
    }
    document.body.appendChild(a);
    a.click();
    a.remove();
    // 막혀서 아무 일도 안 일어나도 사장님이 아시게 한 줄 띄웁니다.
    toast(드라이브 ? '새 창에서 엶' : '내려받음');
    return true;
  } catch {
    return false;
  }
}

/** 미리보기용 blob URL을 칸별로 하나씩만 들고 있다가 반납합니다. */
const blobUrls = new Map();
function keepBlob(ns, url) {
  const old = blobUrls.get(ns);
  if (old) URL.revokeObjectURL(old);
  if (url) blobUrls.set(ns, url);
  else blobUrls.delete(ns);
}

/**
 * 파일을 빠르게 몇 개씩 넘기면 이전 파일 읽기가 끝나기 전에 다음 파일 읽기가 시작됩니다.
 * 늦게 끝난 이전 요청이 지금 화면에 떠 있는 blob을 지워버리면 방금 전 파일이 갑자기
 * 안 보이게 됩니다 — 이 토큰으로 "지금 보여줘야 할 요청"이 맞는지 확인하고, 아니면 조용히 버립니다.
 */
const previewToken = new Map();

/** 파일 안을 직접 볼 수 있는 칸. 날짜·금액을 눈으로 확인하는 용도입니다. */
function previewPane(doc, ns = 'pv') {
  const link = doc.driveId ? driveOpen(doc.driveId) : driveSearch(doc.display);
  return `
    <div class="flex flex-col h-full">
      <div class="flex items-center gap-2 mb-2">
        <span class="text-[11px] font-bold text-faint tracking-wide">파일 내용</span>
        <a href="${link}" target="_blank" rel="noopener"
           class="ml-auto text-[11px] font-bold text-info hover:underline">
          ${doc.driveId ? '드라이브에서 열기 ↗' : '드라이브에서 찾기 ↗'}</a>
      </div>
      <div id="${ns}Box"
           class="flex-1 min-h-[420px] rounded-lg border border-line bg-hover overflow-hidden
                  flex items-center justify-center text-[12px] text-faint">불러오는 중…</div>
      <p id="${ns}Note" class="text-[11px] text-faint mt-2"></p>
    </div>`;
}

/**
 * 미리보기 칸을 채웁니다.
 * 1) 이 기기에 폴더가 연결돼 있으면 원본을 직접 읽어 그립니다 — 가장 확실합니다
 * 2) 아니면 드라이브 미리보기를 끼웁니다 (브라우저가 구글 쿠키를 막으면 빈 화면이 됩니다)
 * 3) 둘 다 없으면 폴더를 연결하도록 안내합니다
 */
const shownPath = new Map();

async function fillPreview(doc, ns = 'pv', { force = false } = {}) {
  const box = document.getElementById(`${ns}Box`);
  const note = document.getElementById(`${ns}Note`);
  if (!box) return;
  // 같은 파일을 다시 그리면 PDF가 처음으로 되감깁니다. 그대로 둡니다.
  if (!force && shownPath.get(ns) === doc.path && box.dataset.filled === '1') return;
  shownPath.set(ns, doc.path);
  box.dataset.filled = '1';

  // 여러 파일을 빠르게 넘기면 이 호출들이 겹칩니다. 내 차례가 아직 유효한지 표시해 둡니다.
  const myToken = (previewToken.get(ns) ?? 0) + 1;
  previewToken.set(ns, myToken);
  const stale = () => previewToken.get(ns) !== myToken;

  // 이 기기 폴더가 가장 확실합니다. 구글 로그인·쿠키 상태를 타지 않습니다.
  let file = null;
  let readError = null;
  if (state.root) {
    try {
      // 아이클라우드 미다운로드 파일 등으로 하염없이 걸리는 경우 10초면 포기합니다.
      file = await Promise.race([
        FS.getFileByPath(state.root, doc.path),
        new Promise((_, rej) => setTimeout(() => rej(new Error('10초 응답 없음')), 10_000)),
      ]);
    } catch (e) {
      readError = e;
    }
    // 기다리는 동안 다른 파일로 넘어갔으면, 지금 화면에 떠 있는 blob을 건드리지 않고 조용히 그만둡니다.
    if (stale()) return;
  }

  /* 폰에는 '이 기기 폴더' 가 없습니다. 그러면 아래 드라이브 미리보기로 가는데,
     엑셀은 거기서 자주 빈칸이 됩니다 — 구글 시트 뷰어가 쿠키·로그인을 타기 때문입니다.
     PDF 는 그대로 그려져서 되고, 엑셀만 안 되는 것이 이 까닭입니다.
     그래서 엑셀일 때만 바이트를 받아 와, 아래 'sheet' 자리에서 표로 그립니다.
     ⚠ 받는 길이 닫혀 있으면 아무 일도 안 하고 옛 길(드라이브 미리보기)로 갑니다. */
  let 받아온것 = false;
  if (!file && doc.driveId && typeof XLSX !== 'undefined' &&
      INLINE_KIND[(doc.name.split('.').pop() ?? '').toLowerCase()] === 'sheet') {
    if (note) note.textContent = '받는 중…';
    const 받은것 = await 웹앱에서받기(doc);
    if (stale()) return;
    if (받은것 instanceof File) { file = 받은것; 받아온것 = true; }
    else if (note) note.textContent = '';
  }

  if (file) {
    const kind = INLINE_KIND[(doc.name.split('.').pop() ?? '').toLowerCase()];
    const url = URL.createObjectURL(file);
    keepBlob(ns, url);
    box.className = 'flex-1 min-h-[420px] rounded-lg border border-line bg-hover overflow-auto';
    if (kind === 'pdf' || kind === 'txt') {
      box.innerHTML = `<iframe src="${url}" title="${esc(doc.display)}" class="w-full h-full min-h-[420px]"></iframe>`;
    } else if (kind === 'tool') {
      // html은 그 자체로 동작하는 도구인 경우가 많습니다.
      // 화면은 그대로 그리되 클릭은 막아서, 실수로 버튼(초기화 등)을 누르는 사고를 막습니다.
      box.innerHTML = `<iframe src="${url}" title="${esc(doc.display)}" sandbox="allow-scripts"
                               class="w-full h-full min-h-[420px] pointer-events-none"></iframe>`;
      const ifr = box.querySelector('iframe');
      box.onwheel = (e) => {
        // sandbox 때문에 안(cross-origin)으로 스크롤을 못 넘겨줄 때도 있습니다 —
        // 그럴 때는 막지 말고 그대로 흘려보내서 바깥(모달) 스크롤이 되게 둡니다.
        try {
          ifr.contentWindow.scrollBy(0, e.deltaY);
          e.preventDefault();
        } catch {}
      };
    } else if (kind === 'img') {
      box.innerHTML = `<img src="${url}" alt="${esc(doc.display)}" class="w-full h-auto" />`;
    } else if (kind === 'sheet') {
      let sheetError = null;
      try {
        const buf = await file.arrayBuffer();
        if (stale()) return; // 읽는 동안 다른 파일로 넘어갔으면 그만둡니다.
        const wb = XLSX.read(buf, { type: 'array', cellDates: true });
        const names = wb.SheetNames;
        const renderSheet = (name) => {
          // 칸 글자의 밑줄 꼴도 표준 _ 로 — 텍스트화 표와 같게(밑줄보기). 태그·속성에는 그 글자가 없습니다.
          const html = 밑줄보기(XLSX.utils.sheet_to_html(wb.Sheets[name], { editable: false }));
          const m = /<table[\s\S]*<\/table>/.exec(html);
          return `<div class="vv-x">${(m ? m[0] : html).replace('<table', '<table class="vv-sheet"')}</div>`;
        };
        const tabsHtml =
          names.length > 1
            ? `<div class="flex flex-wrap gap-1 p-2 border-b border-line bg-white sticky top-0">
                 ${names
                   .map(
                     (n, i) => `<button type="button" data-sheet="${esc(n)}"
                       class="text-[11px] font-bold px-2 py-1 rounded ${i === 0 ? 'bg-ink text-white' : 'bg-chip text-faint hover:bg-hover'}">${esc(n)}</button>`
                   )
                   .join('')}
               </div>`
            : '';
        box.className = 'flex-1 min-h-[420px] rounded-lg border border-line bg-white overflow-auto';
        box.innerHTML = `<div class="w-full h-full flex flex-col">${tabsHtml}<div id="${ns}Sheet" class="flex-1 overflow-y-auto overflow-x-hidden p-2">${renderSheet(names[0])}</div></div>`;
        for (const btn of box.querySelectorAll('[data-sheet]')) {
          btn.onclick = () => {
            for (const b of box.querySelectorAll('[data-sheet]'))
              b.className = b.className.replace('bg-ink text-white', 'bg-chip text-faint hover:bg-hover');
            btn.className = btn.className.replace('bg-chip text-faint hover:bg-hover', 'bg-ink text-white');
            box.querySelector(`#${ns}Sheet`).innerHTML = renderSheet(btn.dataset.sheet);
          };
        }
      } catch (e) {
        sheetError = e;
      }
      if (sheetError) {
        // 표를 못 읽으면 판을 내밀지 않고 원본을 그대로 엽니다.
        box.className += ' flex items-center justify-center p-6';
        const 열었나 = 원본열기(doc, url);
        box.innerHTML = `
          <div class="text-center">
            <p class="text-[13px] text-muted mb-3">${열었나
              ? `표 못 읽음 · 원본을 엶 (${esc(sheetError.message)})`
              : `표 못 읽음: ${esc(sheetError.message)}`}</p>
            <a href="${url}" download="${esc(doc.display)}" class="btn btn-ghost inline-block">원본 열기</a>
          </div>`;
      }
    } else {
      // 못 그리는 형식 — 판을 내밀지 않고 원본을 그대로 엽니다.
      box.className += ' flex items-center justify-center p-6';
      const 열었나 = 원본열기(doc, url);
      box.innerHTML = `
        <div class="text-center">
          <p class="text-[13px] text-muted mb-3">${열었나
            ? '원본을 엶'
            : '화면에 못 띄우는 형식'}</p>
          <a href="${url}" download="${esc(doc.display)}"
             class="btn btn-ghost inline-block">원본 열기</a>
        </div>`;
    }
    const 어디서 = 받아온것 ? '드라이브' : '이 기기 폴더';
    if (note)
      note.textContent =
        kind === 'tool'
          ? `${어디서} · ${fmtSize(file.size)} · 보기 전용`
          : kind === 'sheet'
            ? `${어디서} · ${fmtSize(file.size)} · 엑셀 표`
            : `${어디서} · ${fmtSize(file.size)}`;
    return;
  }
  if (readError && note) note.textContent = `폴더에 없음: ${readError.message}`;

  // 사진은 iframe 대신 그림으로 바로 그립니다. 훨씬 빠르고 확실합니다.
  if (doc.driveId && PHOTO_EXT.test(doc.name)) {
    box.className = 'flex-1 min-h-[420px] rounded-lg border border-line bg-hover overflow-auto flex items-center justify-center';
    box.innerHTML = thumbImg(doc.driveId, 1600, 'max-w-full h-auto', `alt="${esc(doc.display)}"`);
    if (note) note.textContent = '드라이브 그림';
    return;
  }

  if (doc.driveId) {
    box.className = 'flex-1 min-h-[420px] rounded-lg border border-line bg-hover overflow-hidden';
    box.innerHTML = `<iframe src="${driveEmbed(doc.driveId)}" title="${esc(doc.display)}"
                             class="w-full h-full min-h-[420px]"></iframe>`;
    if (note)
      note.innerHTML =
        '칸이 비면 구글 쿠키가 막힌 것 · ' +
        `위 <span class="font-bold">드라이브에서 열기 ↗</span> 또는 ` +
        `<button id="${ns}Connect" class="font-bold text-info hover:underline">이 기기 폴더 연결</button>`;
  } else {
    box.className =
      'flex-1 min-h-[420px] rounded-lg border border-line bg-hover overflow-hidden flex items-center justify-center p-6';
    box.innerHTML = `
      <div class="text-center">
        <p class="text-[13px] text-muted mb-3">미리보기 없음</p>
        <button id="${ns}Connect" class="btn btn-ghost">이 기기의 중국 폴더 연결</button>
      </div>`;
    if (note) note.textContent = '';
  }
  const btn = document.getElementById(`${ns}Connect`);
  if (btn)
    btn.onclick = () =>
      connectFolder().then((ok) => {
        if (!ok) return;
        renderConnectState();
        fillPreview(doc, ns, { force: true });
      });
}

/** 폴더 권한을 새로 받습니다. 사용자가 누른 순간에만 불러야 창이 뜹니다. */
async function connectFolder() {
  if (!FS.supported) {
    toast('폴더 연결 안 됨 · 크롬·엣지');
    return false;
  }
  try {
    const root = await FS.pickFolder();
    if (!(await FS.ensurePermission(root, { prompt: true }))) {
      toast('폴더 권한 필요');
      return false;
    }
    state.root = root;
    toast('폴더 연결됨');
    return true;
  } catch (e) {
    if (e?.name !== 'AbortError') toast(`연결 실패: ${e.message}`);
    return false;
  }
}

/* ── 잔액서류 요약 ────────────────────────────────────── */

const SHEET_EXT = /\.(xlsx?|xlsm)$/i;

/**
 * 잔액서류(CI&PL) 엑셀을 열어 총중량·박스수·CBM 을 읽어 둡니다.
 * 한 번 읽으면 클라우드에 남겨, 폴더가 없는 기기(폰)에서도 보입니다.
 */
async function loadCipl(b) {
  if (state.demo || !state.root || state.ciplBusy.has(b.id)) return;

  const docs = b.stages
    .find((s) => s.key === 'cipl')
    ?.docs.filter((d) => SHEET_EXT.test(d.name) && !d.cipl) ?? [];
  if (!docs.length) return; // 서버가 이미 읽어 뒀으면 할 일이 없습니다

  // 이미 같은 파일들을 읽어 뒀으면 다시 읽지 않습니다.
  const saved = state.overlay[b.id]?.ciplFiles ?? [];
  const same =
    saved.length === docs.length &&
    docs.every((d) => saved.some((x) => x.path === d.path && x.size === (d.size ?? null)));
  if (same) return;

  state.ciplBusy.add(b.id);
  try {
    const files = [];
    for (const doc of docs) {
      try {
        const file = await FS.getFileByPath(state.root, doc.path);
        const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
        let best = null;
        for (const name of wb.SheetNames) {
          const got = readCipl(XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false }));
          // 중량은 보통 PL 시트에만 있습니다 — 중량이 있는 쪽을 씁니다.
          if (got && (!best || (got.gross && !best.gross))) best = got;
        }
        if (best) files.push({ ...best, path: doc.path, size: doc.size ?? null, from: doc.display });
      } catch (e) {
        console.warn('잔액서류 못 읽음', doc.path, e);
      }
    }
    if (!files.length) return;

    const patch = { ciplFiles: files, cipl: files.find((f) => f.gross) ?? files[0] };
    state.overlay[b.id] = { ...(state.overlay[b.id] ?? {}), ...patch };
    await DB.saveCipl(b.id, patch);
    if (state.openId === b.id) renderDrawer(b.id);
  } finally {
    state.ciplBusy.delete(b.id);
  }
}

/* ── 사진 격자 ────────────────────────────────────────── */

const PHOTO_EXT = /\.(jpe?g|png|heic|webp|gif|bmp)$/i;

/**
 * 상차 이미지는 이름이 해시라 목록으로 보면 아무것도 안 보입니다.
 * 작은 그림으로 늘어놓고, 누르면 한 장씩 크게 넘겨 봅니다.
 */
function photoGrid(docs, key) {
  /* 주소가 없는 칸은 빈 자리로 두고 격자 위에 딱지 하나로만 적습니다.
     썸네일을 못 받은 칸은 thumbImg 가 「준비 중」 → 「그림 없음」 을 칸 안에 둡니다. */
  const 주소없음 = docs.filter((d) => !d.driveId).length;
  return `
    ${주소없음 ? `<div class="mb-1.5 text-[11px] text-faint">주소 없음 ${주소없음}</div>` : ''}
    <div class="grid grid-cols-4 gap-2">
      ${docs.map((d, i) => `
        <button data-photo="${esc(key)}" data-idx="${i}" title="${esc(fileTitle(d))}"
                class="relative aspect-square rounded-lg overflow-hidden bg-hover border border-line
                       hover:border-ink/30 transition-all">
          ${d.driveId
            ? thumbImg(d.driveId, 400, 'w-full h-full object-cover',
                `alt="" loading="lazy" data-path="${esc(d.path)}"`)
            : ''}
        </button>`).join('')}
    </div>`;
}

/**
 * 이 차수의 잔액서류에서 읽어낸 수치.
 * 드라이브 동기화가 서버에서 읽어 파일 정보에 붙여 주므로, 폴더 연결 없이도 있습니다.
 */
function ciplOfBatch(b) {
  const docs = b.stages.find((s) => s.key === 'cipl')?.docs ?? [];
  const got = docs.filter((d) => d.cipl).map((d) => ({ ...d.cipl, from: d.display, path: d.path }));
  // 중량은 보통 PL 시트에만 있습니다 — 중량이 있는 쪽을 대표로 씁니다.
  return got.find((x) => x.gross) ?? got[0] ?? null;
}

/**
 * 선적 요약 — 총중량·박스수·CBM.
 * 잔액서류에서 읽어낸 값을 쓰되, 사람이 넣은 값이 있으면 그게 이깁니다.
 * 스캔 PDF처럼 읽을 수 없는 서류도 있어서, 손으로 채울 자리를 늘 열어 둡니다.
 */
function shipSummary(b, ov) {
  const auto = ciplOfBatch(b) ?? ov.cipl ?? null;
  const pick = (manual, autoVal) => ({
    value: manual !== undefined && manual !== '' ? Number(manual) : autoVal,
    byHand: manual !== undefined && manual !== '',
  });
  const rows = [
    ['총중량', pick(ov.grossKg, auto?.gross), 'kg'],
    ['박스', pick(ov.cartons, auto?.cartons), '개'],
    ['부피', pick(ov.cbm, auto?.cbm), 'CBM'],
  ];
  if (!rows.some((r) => r[1].value)) {
    // 아직 아무것도 없습니다. 잔액서류가 왔는데 못 읽은 경우만 안내합니다.
    const has = b.stages.find((s) => s.key === 'cipl')?.docs.length;
    if (!has) return '';
    return `
      <section>
        <h3 class="text-[12px] font-bold text-faint tracking-wide mb-2">선적 요약</h3>
        <p class="text-[12px] text-muted leading-relaxed mb-2">
          잔액서류 수치 없음
          ${state.root
            ? '· 직접 입력'
            : '· 폴더 연결 안 됨'}
        </p>
        ${state.root ? '' : '<button id="ciplConnect" class="btn btn-ghost">폴더 연결하고 읽기</button>'}
        ${제품표(auto)}
      </section>`;
  }

  return `
    <section>
      <h3 class="text-[12px] font-bold text-faint tracking-wide mb-3">선적 요약</h3>
      <div class="grid grid-cols-3 gap-3">
        ${rows.map(([label, got, unit]) => `
          <div class="card px-4 py-3">
            <div class="text-[11px] font-bold text-faint tracking-wide mb-1">${label}</div>
            <div class="text-[17px] font-bold leading-none">${got.value ? `${esc(fmtNum(got.value))} <span class="text-[12px] text-faint">${unit}</span>` : '<span class="text-faint">—</span>'}</div>
            ${got.byHand ? '<div class="text-[10px] font-bold text-faint mt-1">직접 입력</div>' : ''}
          </div>`).join('')}
      </div>
      ${auto ? `<p class="text-[11px] text-faint mt-2 leading-relaxed">
        ${esc(auto.from)} · 패킹리스트 ${auto.lines}줄${auto.pcs ? ` · ${fmtNum(auto.pcs)} pcs` : ''}${auto.net ? ` · 순중량 ${fmtNum(auto.net)} kg` : ''}
        ${auto.swapped ? '<br /><span class="text-warn font-semibold">G.W./N.W. 뒤바뀜 — 큰 값을 총중량으로</span>' : ''}
      </p>` : ''}
      ${제품표(auto)}
    </section>`;
}

/**
 * 잔액서류(CI&PL)에서 읽어낸 제품별 수량과 가격.
 * 사장님 2026-10-11 말씀 — 「잔액서류에 실제 제품수량 및 가격 관련된 내용을 정리해서 보여줘」
 * ⚠ 못 읽은 칸은 빈칸(—)입니다. 0 으로 채우지 않습니다 — 공짜와 모름은 다릅니다.
 * ⚠ 어느 칸을 수량·가격으로 보았는지 한 줄 적습니다. 짐작으로 박은 이름이 아닙니다.
 */
function 제품표(auto) {
  const items = 제품줄만(auto?.items);
  if (!items.length) return '';
  const 숫 = (v) => (v === null || v === undefined || v === '' ? '<span class="text-faint">—</span>' : fmtNum(v));
  const 수량합 = items.reduce((n, x) => n + (Number(x.qty) || 0), 0);
  const 금액있는것 = items.filter((x) => x.amount !== null && x.amount !== undefined);
  const 금액합 = 금액있는것.reduce((n, x) => n + Number(x.amount), 0);
  const 못읽은칸 = items.filter((x) => x.price === null || x.price === undefined).length
                 + (items.length - 금액있는것.length);
  return `
    <div class="mt-4">
      <div class="flex items-baseline gap-2 mb-1">
        <h4 class="text-[12px] font-bold text-faint tracking-wide">제품</h4>
        <span class="text-[11px] text-faint tabular-nums">${items.length}가지 · ${fmtNum(수량합)}개${
          금액있는것.length ? ` · ${fmtNum(Math.round(금액합 * 100) / 100)}` : ''}</span>
        ${못읽은칸 ? `<span class="text-[11px] text-faint ml-auto">빈칸 ${못읽은칸}</span>` : ''}
      </div>
      <div class="vv-x">
        <table class="w-full text-[11px] border border-line rounded-lg overflow-hidden tabular-nums">
          <thead>
            <tr class="bg-hover text-faint text-left">
              <th class="font-bold px-2 py-1">제품</th>
              <th class="font-bold px-2 py-1 text-right whitespace-nowrap">수량</th>
              <th class="font-bold px-2 py-1 text-right whitespace-nowrap">단가</th>
              <th class="font-bold px-2 py-1 text-right whitespace-nowrap">금액</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            ${items.map((x) => `
              <tr>
                <td class="px-2 py-1">${보임(x.name || x.code)}${
                  x.name && x.code && x.name !== x.code ? `<span class="text-faint"> ${보임(x.code)}</span>` : ''}</td>
                <td class="px-2 py-1 text-right">${숫(x.qty)}</td>
                <td class="px-2 py-1 text-right">${숫(x.price)}</td>
                <td class="px-2 py-1 text-right font-bold">${숫(x.amount)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <p class="text-[11px] text-faint mt-1">수량 = Quantity·수량 칸 · 단가 = Unit Price·단가 칸 · 금액 = Amount·금액 칸</p>
    </div>`;
}

/* 상차일 — 달력에서 고르면 그것으로 정해집니다. 차수마다 하나입니다.
   있던 문서는 건드리지 않고 새 칸(docs_config/loading)에만 적습니다.
   ⚠ 이 날짜는 '하기로 한 날' 입니다 — 4단계 상차이미지(진짜로 실은 증거)와 상관없습니다. */
async function saveLoadDate(batchId, patch) {
  if (state.demo) {
    state.loading[batchId] = { ...(state.loading[batchId] ?? { b: batchId }), ...patch };
    renderDrawer(batchId);
    return toast('데모 · 저장 안 됨');
  }
  try {
    await DB.saveLoading(batchId, patch, state.user?.email);
    기록('상차일', batchId, patch);
    toast(patch.fixed ? `상차일 ${patch.fixed}` : '상차일 지움');
  } catch (e) {
    toast(`저장 실패: ${e.message}`);
  }
}

/* 확정 발주서를 고르거나 풉니다. 차수별 입력값(docs_overlay)에 경로만 적습니다 —
   드라이브 파일은 건드리지 않습니다. 다시 열어도 그대로이고, 언제든 바꾸실 수 있습니다. */
async function setConfirmedOrder(batchId, path) {
  if (state.demo) {
    state.overlay[batchId] = { ...(state.overlay[batchId] ?? {}), confirmedOrder: path };
    renderDrawer(batchId);
    return toast('데모 · 저장 안 됨');
  }
  try {
    await DB.saveOverlay(batchId, { confirmedOrder: path }, state.user?.email);
    기록(path ? '확정 발주서' : '확정 풂', batchId, path ? { path } : null);
    toast(path ? '확정함' : '확정 풂');
  } catch (e) {
    toast(`저장 실패: ${e.message}`);
  }
}

/* ── 상세 서랍 ────────────────────────────────────────── */

function openDrawer(id) {
  state.openId = id;
  renderDrawer(id);
  const b = state.batches.find((x) => x.id === id);   // 임시통합 차수는 읽을 파일이 없어 안 찾습니다
  if (b) loadCipl(b);
  $('#scrim').hidden = false;
  requestAnimationFrame(() => $('#drawer').classList.remove('translate-x-full'));
}

/* 서랍 머리 ← → — 목록(#grid)에 보이는 차례 그대로, 같은 거래처 안에서만 넘깁니다.
   visible() 을 그대로 쓰니 찾는 글자로 걸러 둔 목록이면 걸러진 차수끼리 넘어갑니다. 새로 읽는 것 없음. */
function 앞뒤차수(b) {
  const 줄 = visible().filter((x) => x.vendor === b.vendor);
  const i = 줄.findIndex((x) => x.id === b.id);
  return i < 0 ? {} : { 앞: 줄[i - 1], 뒤: 줄[i + 1] };
}

function 차수넘기기(id) {
  받아둔파일.clear();
  openDrawer(id);
  $('#drawer').scrollTop = 0;
}

function closeDrawer() {
  받아둔파일.clear();      // 들고 있던 파일은 메모리라 여기서 놓습니다
  state.openId = null;
  $('#drawer').classList.add('translate-x-full');
  $('#scrim').hidden = true;
}

/* 「수정전 발주서 보기」 를 편 차수 — 서랍을 다시 그려도(스냅샷·확정 바꿈) 펴 둔 채로 둡니다. 처음엔 접힘. */
const 수정전펴둔 = new Set();
/* 양식이 둘인 발주서에서 지금 보고 있는 양식 — 대표 path → 고른 path. 서랍을 다시 그려도 남습니다(새로고침하면 대표로). */
const 양식고른 = new Map();
const 보일양식 = (d) => d.양식들?.find((x) => x.path === 양식고른.get(d.path)) ?? d.양식들?.[0] ?? d;

function renderDrawer(id) {
  const b = id === 새차수ID ? 새차수틀() : 모든차수().find((x) => x.id === id);
  if (!b) return closeDrawer();
  const ov = b.새 ? {} : state.overlay[id] ?? {};
  const 잠금 = b.새 ? 'disabled' : '';   // 만들기 전 — 칸은 보이되 적지 않습니다(남는 overlay 가 안 생기게)
  const auto = ciplOfBatch(b) ?? ov.cipl ?? null;

  const field = (key, label, opts = {}) => `
    <label class="block">
      <span class="text-[11px] font-bold text-faint tracking-wide">${label}</span>
      <input data-ov="${key}" type="${opts.type ?? 'text'}" value="${esc(ov[key] ?? '')}" ${잠금}
             ${opts.placeholder ? `placeholder="${esc(opts.placeholder)}"` : ''} class="field mt-1" />
    </label>`;

  // 이 파일에서 읽어낸 수치 — 잔액서류 줄 아래에 붙습니다.
  // 서버가 읽어 붙여준 값이 먼저입니다. 없으면 이 기기에서 읽은 값을 씁니다.
  const ciplOf = (d) => d.cipl ?? (ov.ciplFiles ?? []).find((x) => x.path === d.path);

  /**
   * 같은 칸의 서류들을 시간순으로 세우고, 각 장이 **앞 판과 무엇이 다른지**만 적습니다.
   * 값을 통째로 늘어놓으면 눈이 아프고, 정작 무엇이 바뀌었는지는 안 보입니다.
   */
  const DIFF_FIELDS = [
    ['qty', '수량', true],
    ['amount', '금액', true],
    ['cbm', 'CBM', true],
    ['deliveryDate', '납기', false],
    ['orderDate', '발주일', false],
    ['container', '컨테이너', false],
  ];

  /**
   * 두 서류의 품목을 코드로 맞춰 보고, 무엇이 새로 들어오고 빠지고 수량이 바뀌었는지 적습니다.
   * "수량 +51" 만으로는 어느 제품이 늘었는지 알 수 없습니다.
   */

  const KIND_TONE = { 추가: 'text-warn', 빠짐: 'text-info', 수량: 'text-faint', 합계: 'text-faint', 잔액서류만: 'text-warn', 발주서만: 'text-info' };

  /** 바뀐 것들을 표 한 장으로 만듭니다. 줄글로 이어 붙이면 뭐가 뭔지 안 보입니다.
      key 를 주면 표 아래에 '상세보기' 를 답니다 — 접힌 것까지 다 보고, 두 판의 원본을 봅니다. */
  /** 「상세보기」 단추 하나. 표가 비어도 서류 숫자로 들어갈 길은 남겨 둡니다. */
  const 상세단추 = (key) => `
      <button type="button" data-diff="${esc(key)}"
              class="mt-2 w-full min-h-[44px] rounded-lg border border-line bg-white
                     text-[12px] font-bold text-ink flex items-center justify-center gap-1.5">
        상세보기
        <span class="font-semibold text-faint">${esc(diffPairs.get(key)?.label ?? '')}</span>
      </button>`;

  function diffTable(rows, key = null, MAX = 12, 머리 = ['이전', '이후', '증감']) {
    if (!rows.length) return '';
    const shown = rows.slice(0, MAX);
    const num = (v) => (v === null || v === undefined ? '<span class="text-faint">—</span>' : fmtNum(v));
    const gap = (r) => {
      if (r.from === null || r.to === null || typeof r.to !== 'number' || typeof r.from !== 'number') return '';
      const d = Math.round((r.to - r.from) * 100) / 100;
      if (!d) return '';
      return `<span class="${d > 0 ? 'text-warn' : 'text-info'} font-bold">${d > 0 ? '+' : ''}${fmtNum(d)}</span>`;
    };

    return `
      <div class="mt-1.5 vv-x">
        <table class="w-full text-[11px] border border-line rounded-lg overflow-hidden tabular-nums">
          <thead>
            <tr class="bg-hover text-faint text-left">
              <th class="font-bold px-2 py-1 w-[42px]">구분</th>
              <th class="font-bold px-2 py-1">항목</th>
              ${머리.map((글) => `<th class="font-bold px-2 py-1 text-right whitespace-nowrap">${esc(글)}</th>`).join('')}
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            ${shown.map((r, i) => `
              <tr>
                <td class="px-2 py-1 font-bold ${KIND_TONE[r.kind] ?? 'text-faint'} whitespace-nowrap">${
                  // 같은 구분이 이어지면 첫 줄에만 적습니다. 같은 말이 세로로 늘어서면 눈만 아픕니다.
                  i && shown[i - 1].kind === r.kind ? '' : esc(r.kind)}</td>
                <td class="px-2 py-1">${보임(r.name)}${r.code ? `<span class="text-faint"> ${보임(r.code)}</span>` : ''}</td>
                <td class="px-2 py-1 text-right whitespace-nowrap">${typeof r.from === 'number' ? num(r.from) : (r.from ? 보임(String(r.from)) : num(null))}</td>
                <td class="px-2 py-1 text-right whitespace-nowrap font-bold">${typeof r.to === 'number' ? num(r.to) : (r.to ? 보임(String(r.to)) : num(null))}</td>
                <td class="px-2 py-1 text-right whitespace-nowrap">${gap(r)}</td>
              </tr>`).join('')}
            ${rows.length > MAX ? `<tr><td colspan="5" class="px-2 py-1 text-faint">외 ${rows.length - MAX}건</td></tr>` : ''}
          </tbody>
        </table>
      </div>` +
      (key ? `
      <button type="button" data-diff="${esc(key)}"
              class="mt-2 w-full min-h-[44px] rounded-lg border border-line bg-white
                     text-[12px] font-bold text-ink flex items-center justify-center gap-1.5">
        상세보기
        <span class="font-semibold text-faint">${esc(diffPairs.get(key)?.label ?? '')}</span>
      </button>` : '');
  }

  /* 제품 단위로 맞댄 답 셋. 사장님이 보시려는 것은 이 셋입니다 —
     어떤 제품이 덜 실렸나 · 더 실렸나 · 발주에 없던 제품이 생겼나.
     코드로 맞대므로 서류마다 제품 이름이 다르게 적혀도 한 줄로 묶입니다(match.js). */
  function 제품답(rows) {
    const 제품줄 = (rows ?? []).filter((r) => r.kind !== '합계');
    const g = 제품차이(제품줄);
    if (!제품줄.length) return '<div class="text-[12px] text-faint">제품 줄 없음</div>';
    if (!g.있나) return '<div class="text-[12px] font-bold text-ok">✓ 제품 같음</div>';

    const 묶음 = (이름, 줄, 색, 수) => {
      if (!줄.length) return '';
      return `
        <section class="mt-3">
          <div class="text-[11px] font-bold ${색} tracking-wide mb-1">${이름} ${줄.length}건</div>
          <ul class="divide-y divide-line border border-line rounded-lg overflow-hidden">
            ${줄.map((r) => `
              <li class="px-3 py-2 flex items-baseline gap-2">
                <span class="text-[12px] font-semibold break-words min-w-0 flex-1">${보임(r.name)}${
                  r.code && r.code !== r.name ? `<span class="text-faint text-[11px]"> ${보임(r.code)}</span>` : ''}</span>
                <span class="text-[12px] font-bold tabular-nums whitespace-nowrap ${색}">${esc(수(r))}</span>
              </li>`).join('')}
          </ul>
        </section>`;
    };

    return 묶음('덜 실림', g.덜실림, 'text-warn',
             (r) => r.안실림 ? `안 실림 ${fmtNum(r.모자람)}` : `−${fmtNum(r.모자람)}`)
         + 묶음('더 실림', g.더실림, 'text-info', (r) => `+${fmtNum(r.더함)}`)
         + 묶음('발주에 없던 제품', g.없던것, 'text-warn', (r) => fmtNum(r.준것));
  }

  function diffNotes(docs) {
    const notes = new Map();
    const has = docs.filter((d) => d.cipl?.brief);
    if (has.length < 2) return notes;

    // 발주일이 같은 수정본이 흔합니다. 그때는 파일이 올라온 시각으로 순서를 잡습니다.
    const when = (d) =>
      `${d.cipl.brief.orderDate ?? d.date ?? ''}|${String(d.mtime ?? 0).padStart(16, '0')}`;
    const line = [...has].sort((a, b) => when(a).localeCompare(when(b)));

    notes.set(line[0].path, '<span class="text-faint">처음 서류</span>');
    const round = (n) => Math.round(Number(n) * 100) / 100;

    for (let i = 1; i < line.length; i++) {
      const before = line[i - 1].cipl.brief;
      const now = line[i].cipl.brief;
      // 무엇이 늘고 줄었는지가 먼저입니다. 합계는 그 아래에 붙입니다.
      /* ⚠ **날것으로 넘기지 마십시오.** 주소·은행 글귀가 품목 줄로 섭니다.
           사장님 10-15 — 「이런 제품정보 외 정보는 이곳에 나타날 필요가 없다」
           (「Beneficiary: QINGDAO ZEHE WOOD INDUSTRY」 가 이 표에 떴습니다)
           거르개는 이미 있습니다 — `제품줄만` 하나를 지나게만 하면 됩니다.
           **글귀_ 그물을 넓히지 마십시오** — 10-11 에 넓히다 진짜 제품 `newX` 가 사라졌습니다. */
      const rows = itemRows(제품줄만(line[i - 1].cipl.items), 제품줄만(line[i].cipl.items));

      for (const [key, label, isNum] of DIFF_FIELDS) {
        const x = before[key];
        const y = now[key];
        if (x === undefined || y === undefined || x === y) continue;
        rows.push(
          isNum
            ? { kind: '합계', name: label, code: '', from: round(x), to: round(y) }
            : { kind: '합계', name: label, code: '', from: String(x), to: String(y) }
        );
      }

      // 어느 두 판을 견준 것인지 함께 적어 둡니다 — 상세보기에서 그 둘을 나란히 봅니다.
      diffPairs.set(line[i].path, {
        before: line[i - 1], now: line[i], rows,
        label: `${짧은판이름(line[i - 1])} ↔ ${짧은판이름(line[i])}`,
      });

      /* 서류에 적힌 글귀(납기·발주일·컨테이너 같은 것)는 여기 안 적습니다.
         사장님이 2026-10-11 에 「이런 서류상 텍스트 문구를 비교해서 알려줄 필요가 없다」
         하셨습니다. 지우지 않고 「상세보기」 안 「서류 숫자」 에 그대로 둡니다. */
      const 제품줄 = rows.filter((r) => r.kind !== '합계');
      notes.set(
        line[i].path,
        제품줄.length
          ? diffTable(제품줄, line[i].path)
          : `<span class="text-faint">제품 같음</span>${rows.length ? 상세단추(line[i].path) : ''}`
      );
    }
    return notes;
  }

  /* 두 판을 가려 부를 짧은 이름. 파일명에서 '1차 수정' 같은 꼬리를 뽑고,
     없으면 날짜를, 그것도 없으면 '앞 판/이번 판' 으로 부릅니다. */
  function 짧은판이름(d) {
    const n = String(d.display ?? d.name ?? '');
    const m = /(\d+\s*차\s*수정|재수정|수정본|최종본?|원본)/.exec(n);
    if (m) return m[1].replace(/\s+/g, ' ').trim();
    return d.date ?? '판';
  }

  let diffs = new Map();
  let diffPairs = new Map();

  /* 상세보기 — 접힌 것 없이 전부 보여 주고, 견준 두 판의 원본을 위아래로 놓습니다.
     폰에서는 옆으로 못 놓으니 위가 앞 판, 아래가 이번 판입니다.
     드라이브 파일은 보기만 합니다 — 옮기거나 이름을 바꾸거나 지우지 않습니다. */
  function openDiffDetail(pair) {
    if (!pair) return;
    const 원본 = (d, 자리) => {
      const 이름 = esc(d.display ?? d.name ?? '');
      const 때 = 파일메타(d);
      return `
        <section class="mb-4">
          <div class="flex items-center gap-2 mb-1.5">
            <span class="text-[11px] font-bold px-2 py-1 rounded ${자리 === '앞 서류' ? 'bg-chip text-muted' : 'bg-ink text-white'}">${자리}</span>
            <span class="text-[12px] font-semibold break-words flex-1 min-w-0">${이름}</span>
          </div>
          <div class="text-[11px] text-faint mb-2">${esc(때)}</div>
          ${d.driveId
            ? `<a href="${driveOpen(d.driveId)}" target="_blank" rel="noopener"
                  class="mb-2 w-full min-h-[44px] rounded-lg bg-ink text-white text-[13px] font-bold
                         flex items-center justify-center gap-1.5">
                 드라이브에서 열기 ↗</a>
               <div class="relative rounded-lg border border-line bg-hover overflow-hidden">
                 <div class="absolute inset-0 flex items-center justify-center p-5 text-center
                             text-[12px] text-muted leading-relaxed">
                   폰에서는 안 보일 때가 있음 · 위 「드라이브에서 열기」
                 </div>
                 <iframe src="${driveEmbed(d.driveId)}" title="${이름}" data-preview
                         class="relative w-full h-[52vh] min-h-[280px] border-0"></iframe>
               </div>`
            : `<p class="text-[12px] text-faint">드라이브 주소 없음</p>`}
        </section>`;
    };

    $('#diffBody').innerHTML = `
      <div class="p-5">
        <div class="flex items-start justify-between gap-3 mb-4">
          <div class="min-w-0">
            <div class="text-[11px] font-bold text-faint tracking-wide">변동 상세</div>
            <div class="text-[16px] font-bold leading-tight break-words">${esc(pair.label)}</div>
          </div>
          <button id="diffClose" class="btn btn-ghost shrink-0 min-h-[44px]">닫기</button>
        </div>

        ${제품답(pair.rows)}

        ${(() => {
          /* 서류에 적힌 숫자·글자(수량·금액·CBM·납기·발주일·컨테이너)는 접어 둡니다.
             사장님이 2026-10-07 에 「이런 서류상 문구등은 나중에 따로 부탁할테니 이렇게
             하지마」 라고 하셨습니다. 지우지 않고 접은 까닭 — 「나중에 따로」 라고 하셨으니
             그때 다시 짜지 않으려고 길을 남겨 둡니다. 펴면 전과 똑같이 나옵니다. */
          const 합계줄 = pair.rows.filter((r) => r.kind === '합계');
          if (!합계줄.length) return '';
          return `
            <details class="mt-5">
              <summary class="min-h-[44px] flex items-center text-[12px] font-bold text-faint tracking-wide cursor-pointer">
                서류 숫자 ${합계줄.length}건
              </summary>
              ${diffTable(합계줄, null, Infinity)}
            </details>`;
        })()}

        <h3 class="text-[12px] font-bold text-faint tracking-wide mt-6 mb-2">비교한 두 서류의 원본</h3>
        ${원본(pair.before, '앞 서류')}
        ${원본(pair.now, '이번 서류')}
      </div>`;
    /* 폰(아이폰 사파리)은 남의 쿠키를 막아서 드라이브 미리보기가 빈칸이 되곤 합니다.
       일정 시간 안에 안 그려지면 틀을 걷고, 뒤에 적어둔 안내 글이 보이게 합니다.
       그려지더라도 안내 글은 틀 뒤에 있어 가려질 뿐입니다 — 지우지 않습니다. */
    for (const fr of $('#diffBody').querySelectorAll('[data-preview]')) {
      const 걷기 = setTimeout(() => { fr.style.display = 'none'; }, 6000);
      fr.addEventListener('load', () => clearTimeout(걷기), { once: true });
    }
    $('#diffView').hidden = false;
    $('#diffView').scrollTop = 0;
    // 떠 있는 '← 박스판' 과 ＋ 가 이 화면 위에 겹칩니다 — 보는 동안 가립니다.
    document.documentElement.setAttribute('data-docsdiff', '1');
    $('#diffClose').onclick = () => {
      $('#diffView').hidden = true;
      document.documentElement.removeAttribute('data-docsdiff');
    };
  }

  /* 잔액서류 내용보기 — 사장님 10-26 「잔액서류 내용보기 양식은 잔액서류의 양식을 따라야지」.
     칸·순서·머리줄·합계줄은 서버가 원본에서 그대로 떠 둔 d.cipl.sheets(시트마다 name·rows·h·f)를 씁니다. 새로 뽑지 않습니다.
     사장님 10-26 「잔액 서류에는 항상 ci pl 두가지 시트가 있으니 내용보기에서도 두가지 시트필터로 보여줘」 —
     위에 시트 칩(CI · PL)을 두고 고른 시트만 그립니다. 예전 판(READ_VERSION 11)이 떠 둔 d.cipl.sheet 는 시트 하나로 봅니다.
     모양만 제품관리 표(.dpr-t)와 같습니다. 같은 표를 담은 서류가 둘이면 하나만 보입니다.
     떠 둔 표가 없으면 「읽은 값 없음」 입니다. 틀은 상세보기(#diffView)와 같습니다.
     발주서 내용보기(사장님 10-27 「발주서 칸에 내용보기 버튼으로 잔액서류처럼 텍스트화된 내용 볼 수 있게」)도 이것 하나로 —
     단계만 'order' 로 넘깁니다. 서버(pdfTable_)가 발주서 PDF 의 품목 표를 같은 꼴 d.cipl.sheets 로 떠 둡니다. */
  const 시트들 = (d) => (d.cipl?.sheets ?? (d.cipl?.sheet ? [d.cipl.sheet] : [])).filter((t) => t?.rows?.length);
  function openCiplView(고른, 단계 = 'cipl') {
    const 칸 = b.stages.find((s) => s.key === 단계);
    // 발주서는 확정이 있으면 그 한 장만(사장님 11-02 「발주서가 확정되면 확정된 발주서만 내용보기에서」). 확정 없으면 모두.
    const 칸서류 = 단계 === 'order' && !b.임시 && 확정발주서 ? [확정발주서] : (칸?.docs ?? []);
    // 양식이 둘인 발주는 고른 양식의 표를 보입니다 — 위 칩으로 바꿉니다.
    const 서류들 = 칸서류.map((d) => 단계 === 'order' ? { ...보일양식(d), 대표: d } : d).filter((d) => 시트들(d).length);
    const 이름들 = [...new Set(서류들.flatMap((d) => 시트들(d).map((t) => t.name)))];
    if (!이름들.includes(고른)) 고른 = 이름들[0];
    const 본것 = new Set();
    const 표들 = 서류들
      .map((d) => ({ d, t: 시트들(d).find((t) => t.name === 고른) }))
      .filter(({ t }) => t)
      .filter(({ t }) => { const k = JSON.stringify(t.rows); return !본것.has(k) && 본것.add(k); });
    // 벤더피아 단품과 맞대기(v0.87.0) — 목록이 아직이면 그대로 그리고, 읽히면 이 팝업이 그대로 떠 있을 때 다시 그립니다.
    if (!단품표 && !state.demo) 단품표읽기().then(() => {
      if (!$('#diffView').hidden && $('#diffBody [data-ciplview]')) openCiplView(고른, 단계);
    });
    // 이어 둔 단품 연결(v0.104.0) — 창이 열린 동안 한 번. 읽히면 다시 그립니다.
    if (!단품연결 && !state.demo) 단품연결읽기().then(() => {
      if (!$('#diffView').hidden && $('#diffBody [data-ciplview]')) openCiplView(고른, 단계);
    });
    // 가격 가리기(v0.99.0) — 허락을 모르는 동안도 가립니다. 읽히면 이 팝업이 떠 있을 때 다시 그립니다.
    if (가격허락 === null) 가격허락읽기().then(() => {
      if (!$('#diffView').hidden && $('#diffBody [data-ciplview]')) openCiplView(고른, 단계);
    });
    const 표 = (t) => 원본표(t, 단품표?.ok ? 벤더피아맞대기(t, 단품표.사전, 단품연결?.링크) : null, 가격허락 === true ? null : 가격칸(t));
    $('#diffBody').innerHTML = `
      <div class="p-5">
        <div class="flex items-center justify-between gap-3 mb-4">
          <div class="min-w-0">
            <div class="text-[11px] font-bold text-faint tracking-wide">${esc(칸?.label ?? '')}</div>
            <div class="text-[16px] font-bold leading-tight break-words">${esc(b.vendor)} ${esc(차수이름(b))}</div>
          </div>
          <button id="diffClose" class="btn btn-ghost shrink-0 min-h-[44px] ml-auto">닫기</button>
        </div>
        <div class="dpr-pop" data-ciplview>
          ${단품표 && !단품표.ok && 표들.length ? `<div class="dpr-sn">벤더피아 ${esc(단품표.why)}</div>` : ''}
          ${단품표?.ok && 단품표.양품없음 && 표들.length ? '<div class="dpr-sn">벤더피아 양품 없음</div>' : ''}
          ${단품연결 && !단품연결.ok && 표들.length ? `<div class="dpr-sn">연결 ${esc(단품연결.why)}</div>` : ''}
          ${가격허락 === false && 표들.some(({ t }) => 가격칸(t).칸.size) ? '<div class="dpr-sn"><span class="dpr-lock">가격 정보 · 권한 있는 아이디만</span></div>' : ''}
          ${이름들.length > 1 ? `<div class="dpr-tabs">${이름들.map((n) =>
            `<button type="button" class="chip ${n === 고른 ? 'chip-on' : 'chip-off'}" data-ciplsheet="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
          ${표들.length ? 표들.map(({ d, t }) => `${표들.length > 1 ? `<div class="dpr-sn">${esc(d.display ?? d.name)}</div>` : ''}${d.대표?.양식들 ? `<div class="dpr-tabs">${d.대표.양식들.map((x) =>
            `<button type="button" class="chip ${x.path === d.path ? 'chip-on' : 'chip-off'}" data-ciplyang="${esc(d.대표.path)}" data-path="${esc(x.path)}">${esc(x.양식)}</button>`).join('')}</div>` : ''}${표(t)}`).join('')
            : '<div class="dpr-none">읽은 값 없음</div>'}
        </div>
      </div>`;
    $('#diffView').hidden = false;
    $('#diffView').scrollTop = 0;
    document.documentElement.setAttribute('data-docsdiff', '1');
    for (const btn of $('#diffBody').querySelectorAll('[data-ciplsheet]')) btn.onclick = () => openCiplView(btn.dataset.ciplsheet, 단계);
    for (const btn of $('#diffBody').querySelectorAll('[data-ciplyang]')) btn.onclick = () => {
      양식고른.set(btn.dataset.ciplyang, btn.dataset.path);
      openCiplView(고른, 단계);
      renderDrawer(id);
    };
    for (const btn of $('#diffBody').querySelectorAll('[data-vpk]')) btn.onclick = () => {
      $('#diffBody').querySelectorAll('.vpb.on').forEach((x) => x.classList.remove('on'));
      btn.classList.add('on');
      단품창(btn.dataset.vpk);
    };
    // 단품 연결 — 「추천 n ▾」 은 드롭다운(고르면 곧장 잇고, 맨 밑 「직접 입력」), 「직접」·「연결」 딱지는 고치는 창을 엽니다.
    const 다시 = () => { if (!$('#diffView').hidden && $('#diffBody [data-ciplview]')) openCiplView(고른, 단계); };
    for (const btn of $('#diffBody').querySelectorAll('[data-vplink]')) btn.onclick = () => {
      const 후보 = JSON.parse(btn.dataset.vpcand || '[]');
      const 창 = () => 연결창(btn.dataset.vplink, btn.dataset.vpraw, 후보, 다시, btn.dataset.vpname);
      if (btn.hasAttribute('data-vpdrop')) 추천목록(btn, 후보, (코드) => 단품잇기(btn.dataset.vplink, 코드).then(다시), 창);
      else 창();
    };
    $('#diffClose').onclick = () => {
      $('#diffView').hidden = true;
      document.documentElement.removeAttribute('data-docsdiff');
    };
  }

  /* 서류 한 장을 박스 하나로 — 박스 이름이 곧 그 서류의 이름입니다.
     모양은 작업대(viggle)의 박스 값을 그대로 씁니다(.dhh-dbox).
     이름은 자르지 않고 다 보여 줍니다. 누르는 자리는 전과 같습니다. */
  /* 상차일 칸 — 발주서 단계 아래에 답니다.
     달력 하나뿐입니다. 달력에서 날을 고르고 '확인' 을 누르면 그때 정해지고,
     아무 때나 다시 열어 다른 날로 바꾸거나 비울 수 있습니다.
     칸이 곧 고른 날을 보여 주므로 따로 풀어 쓰지 않습니다. */
  // 칸마다 「올리기」 — 그 차수 폴더를 못 찾으면 안 띄웁니다(11-01).
  const 폴더 = 차수폴더(b);
  const 알약 = (attr, key, 글, 뜻) => `
                <button type="button" ${attr}="${key}" title="${뜻}"
                        class="min-h-[44px] -my-3 px-0.5 shrink-0 flex items-center justify-center">
                  <span class="text-[11px] font-bold px-2 py-1 rounded-md border bg-white text-faint border-line">${글}</span>
                </button>`;
  const 서랍단추 = (key) => (폴더 ? 알약('data-up', key, '올리기', '이 칸에 올리기') : '');
  // 잔액서류·발주서 칸의 「내용보기」 — 둘 다 openCiplView 로 같은 팝업을 엽니다.
  const 만들기되나 = !b.임시 && 발주되나(b.vendor);
  const 내용보기단추 = (id, 글 = '내용보기') => `
              <div class="pl-[42px] pr-3 pb-2">
                <button type="button" id="${id}"
                        class="w-full min-h-[44px] rounded-lg border border-line bg-white
                               text-[12px] font-bold text-ink flex items-center justify-center">
                  ${글}
                </button>
              </div>`;

  function 상차일칸() {
    const 값 = state.loading?.[id] ?? {};
    // 예전에 고르기만 하고 확정은 안 한 차수도 그 날이 그대로 보여야 합니다.
    const 날 = 값.fixed ?? 값.pick ?? '';
    return `
      <div class="pl-[42px] pr-3 pb-2">
        <div class="rounded-xl border ${날 ? 'border-ink' : 'border-line'} bg-white px-2.5 py-1.5">
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-bold text-faint tracking-wide shrink-0">상차일</span>
            <input type="date" data-loadpick value="${esc(날)}" ${잠금}
                   class="field min-h-[44px] flex-1 min-w-0" />
          </div>
        </div>
      </div>`;
  }

  /* 확정 발주서 — 여러 장일 때 어느 것이 확정인지 고르십니다.
     한 장뿐이면 고를 것이 없으니 그것으로 봅니다(화면에 그렇게 적습니다). */
  const 발주서들 = b.stages.find((s) => s.key === 'order')?.docs ?? [];
  const 고른것 = ov.confirmedOrder ?? null;
  // 판이 양식 둘이면 어느 양식 경로로 확정했어도 그 판입니다.
  const 고른판 = 발주서들.find((d) => d.path === 고른것 || d.양식들?.some((x) => x.path === 고른것));
  const 확정발주서 = 고른판 ?? (발주서들.length === 1 ? 발주서들[0] : null);
  const 고르셔야하나 = 발주서들.length > 1 && !고른판;

  /* 여러 장 중 하나를 확정하면 칸에는 확정 발주서만 — 나머지는 「수정전 발주서 보기 (n)」 를 눌러야 펴집니다
     (사장님 11-02). 단품관리 .dit-code 와 같은 꼴: 손가락으로 눌러 펴고, :hover 안 씀. */
  /* 임시통합 — 서류 대신 PO 한 건이 한 줄. 드라이브 파일이 아니라 열기·보내기·확정이 없습니다. */
  const 임시PO칸 = (docs) => `<ul class="pl-[42px] pr-3 pb-2 space-y-1.5">${docs.map((d) => {
    const p = d.임시;
    return `
    <li class="dhh-dbox">
      <div class="flex items-start gap-2">
        <span class="dnm text-left break-words">${esc(d.display)}</span>
        ${p.구분 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-chip text-muted shrink-0 mt-px ml-auto">${esc(p.구분)}</span>` : ''}
      </div>
      <div class="flex items-center gap-2">
        <span class="dmt min-w-0 flex-1">${esc([p.발주일, `${p.줄수}줄`, p.금액 ? `${fmtNum(p.금액)}원` : ''].filter(Boolean).join(' · '))}</span>
        <span class="text-[11px] font-bold ${p.입고 ? 'text-ok' : 'text-faint'} shrink-0">${p.입고 ? '입고' : '미입고'}</span>
      </div>
    </li>`;
  }).join('')}</ul>`;

  const 발주서칸 = (docs) => {
    if (b.임시) return 임시PO칸(docs);
    const 줄 = (ds, 틀 = 'pl-[42px] pr-3 pb-2') => `<ul class="${틀} space-y-1.5">${ds.map((d) => docLink(d)).join('')}</ul>`;
    diffs = diffNotes(docs);
    if (docs.length < 2 || !확정발주서 || 고르셔야하나) return 줄(docs);
    const 나머지 = docs.filter((d) => d.path !== 확정발주서.path);
    const 폈나 = 수정전펴둔.has(id);
    return `${줄([확정발주서])}
              <div class="pl-[42px] pr-3 pb-2">
                <button type="button" class="dhh-old" data-oldorders aria-expanded="${폈나}">
                  <span class="dhh-old-t">수정전 발주서 보기 (${나머지.length})</span>
                  <span class="dhh-old-ar">${폈나 ? '▴' : '▾'}</span>
                </button>
                <div class="dhh-old-open">${줄(나머지, 'mt-1.5')}</div>
              </div>`;
  };

  /* 확정 표시 — 칸 아래쪽에 작게 답니다. 보이는 알약은 작아도
     누르는 자리는 44px 로 넓혀 둡니다(폰에서 눌려야 합니다). */
  const 확정줄 = (d) => {
    if (!발주서들.length || d.stageKey !== 'order') return '';
    const 이것이확정 = 확정발주서?.path === d.path;
    const 알약 = (글, 켜짐) =>
      `<span class="text-[11px] font-bold px-2.5 py-1 rounded-md border
                    ${켜짐 ? 'bg-ink text-white border-ink' : 'bg-white text-faint border-line'}">${글}</span>`;
    if (발주서들.length === 1)
      return `<div class="flex justify-end">${알약(d.양식들 ? '✓ 확정 · 한 발주' : '✓ 확정 · 한 장뿐', true)}</div>`;
    return `
      <div class="flex justify-end">
        <button type="button" data-confirm="${esc(d.path)}" data-on="${이것이확정 ? '1' : ''}"
                title="${이것이확정 ? '다시 누르면 확정 풂' : '이 발주서를 확정으로'}"
                class="min-h-[44px] min-w-[44px] px-1 flex items-center justify-center">
          ${알약(이것이확정 ? '✓ 확정' : '확정', 이것이확정)}
        </button>
      </div>`;
  };

  /* 영수증 맞춤 — 계약금영수증 + 잔액영수증 이 잔액서류 금액과 맞는지 봅니다.
     영수증은 스캔이라 금액을 읽을 수 없습니다(동기화가 일부러 건너뜁니다).
     그래서 금액은 '직접 입력' 에서 받고, 더하고 맞춰 보는 것은 여기서 합니다. */
  /* 돈은 어림잡지 않습니다. 소수 자리를 맞춰 정수로 바꿔 더하고 빼므로
     0.1 + 0.2 같은 소수 오차가 나지 않고, 반올림도 하지 않습니다.
     통화 표시가 서로 다르면 섞어서 더하지 않습니다. */
  const 통화표 = [[/USD|\$/i, 'USD'], [/CNY|RMB|[¥￥]|元/i, 'CNY'],
                  [/KRW|₩|원/, 'KRW'], [/EUR|€/i, 'EUR'], [/JPY/i, 'JPY']];
  const 돈 = (v) => {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    if (!s) return null;
    const m = /-?\d[\d,]*(\.\d+)?/.exec(s);
    if (!m) return null;
    return { 숫자: m[0].replace(/,/g, ''), 통화: (통화표.find(([re]) => re.test(s)) ?? [])[1] ?? null };
  };
  const 소수자리 = (n) => (n.split('.')[1] ?? '').length;
  const 정수로 = (n, 자리) => {
    const 음수 = n.startsWith('-');
    const [앞, 뒤 = ''] = n.replace('-', '').split('.');
    const v = BigInt((앞 || '0') + (뒤 + '0'.repeat(자리)).slice(0, 자리));
    return 음수 ? -v : v;
  };
  const 돈적기 = (v, 자리) => {
    const 음수 = v < 0n;
    const s = (음수 ? -v : v).toString().padStart(자리 + 1, '0');
    const 앞 = s.slice(0, s.length - 자리).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const 뒤 = 자리 ? s.slice(s.length - 자리).replace(/0+$/, '') : '';
    return (음수 ? '-' : '') + 앞 + (뒤 ? '.' + 뒤 : '');
  };

  function 영수증맞춤(d) {
    if (d.stageKey !== 'balReceipt') return '';
    const 계약금 = 돈(ov.piReceiptAmount);
    const 잔금 = 돈(ov.balReceiptAmount);
    const 잔액서류 = 돈(ov.ciAmount) ?? 돈(auto?.brief?.amount) ?? 돈(auto?.amount);

    const 머리 = '<div class="text-[11px] font-bold text-faint tracking-wide mb-1">영수증 합계 맞춤</div>';

    // 하나라도 숫자가 없으면 0 으로 치지 않고 아예 맞춰 보지 않습니다.
    if (!계약금 || !잔금 || !잔액서류) {
      const 빠진것 = [
        !계약금 ? '계약금영수증 금액' : '',
        !잔금 ? '잔액영수증 금액' : '',
        !잔액서류 ? '실출하 총액 (CI&PL)' : '',
      ].filter(Boolean).join(' · ');
      return `<div class="mt-2 border-t border-line pt-2">${머리}
                <div class="text-[11px] text-faint leading-relaxed">
                  아직 비교 못 함 · <b>직접 입력</b> 에 ${esc(빠진것)}
                </div></div>`;
    }

    // 통화가 섞이면 더하지 않습니다. 달러와 위안을 더한 숫자는 뜻이 없습니다.
    const 통화들 = [...new Set([계약금.통화, 잔금.통화, 잔액서류.통화].filter(Boolean))];
    const 줄 = (이름, m) => `<div>${이름} <b>${esc(m.숫자.replace(/\B(?=(\d{3})+(?!\d))/g, ','))}</b>${m.통화 ? ` <span class="text-faint">${m.통화}</span>` : ''}</div>`;
    if (통화들.length > 1)
      return `<div class="mt-2 border-t border-line pt-2">${머리}
                <div class="text-[11px] leading-relaxed tabular-nums">
                  ${줄('계약금영수증', 계약금)}${줄('잔액영수증', 잔금)}${줄('잔액서류(CI&PL)', 잔액서류)}
                </div>
                <div class="mt-1.5 text-[12px] font-bold px-3 py-2 rounded-lg bg-[#fdf3e3] text-[#8a5a00]">
                  통화 다름 (${esc(통화들.join(' · '))}) · 안 더함
                </div></div>`;

    const 자리 = Math.max(소수자리(계약금.숫자), 소수자리(잔금.숫자), 소수자리(잔액서류.숫자));
    const 합 = 정수로(계약금.숫자, 자리) + 정수로(잔금.숫자, 자리);
    const 차 = 합 - 정수로(잔액서류.숫자, 자리);
    const 맞음 = 차 === 0n;
    const 통화 = 통화들[0] ? ` <span class="text-faint">${통화들[0]}</span>` : '';
    return `
      <div class="mt-2 border-t border-line pt-2">
        ${머리}
        <div class="text-[11px] leading-relaxed tabular-nums">
          <div>계약금영수증 <b>${esc(돈적기(정수로(계약금.숫자, 자리), 자리))}</b>
               + 잔액영수증 <b>${esc(돈적기(정수로(잔금.숫자, 자리), 자리))}</b>
               = <b>${esc(돈적기(합, 자리))}</b>${통화}</div>
          <div>잔액서류(CI&PL) <b>${esc(돈적기(정수로(잔액서류.숫자, 자리), 자리))}</b>${통화}</div>
        </div>
        <div class="mt-1.5 text-[12px] font-bold px-3 py-2 rounded-lg
                    ${맞음 ? 'bg-chip text-ok' : 'bg-[#fdf3e3] text-[#8a5a00]'}">
          ${맞음 ? '✓ 금액 맞음'
                 : `✗ 차이 ${esc(돈적기(차 < 0n ? -차 : 차, 자리))} · 영수증이 ${차 > 0n ? '더 많음' : '모자람'}`}
        </div>
      </div>`;
  }

  const 맞춤줄 = (m) => {
    if (m.못댐)
      return '<span class="text-[11px] text-faint">비교할 숫자 없음</span>';
    const 표 = { 같음: '✓', 가까움: '≈', 다름: '✗' };
    return `<span class="text-[11px] tabular-nums flex flex-wrap gap-x-2 gap-y-0.5">` +
      m.항.map((x) => `<span class="${x.결 === '다름' ? 'text-warn font-semibold' : 'text-faint'}"
              title="발주서 ${esc(fmtNum(x.발주))} · 잔액서류 ${esc(fmtNum(x.잔액))}">${표[x.결]} ${esc(x.이름)} ${
        x.결 === '다름' ? `${esc(fmtNum(x.발주))}≠${esc(fmtNum(x.잔액))}` : esc(fmtNum(x.잔액))}${
        x.단위 ? ' ' + esc(x.단위) : ''}</span>`).join('') +
      (m.품목다른줄 === null ? '<span class="text-faint">품목 비교 못 함</span>'
       : m.품목다른줄 === 0 ? '<span class="text-faint">✓ 품목 같음</span>'
       : `<span class="text-warn font-semibold">✗ 품목 ${m.품목다른줄}줄 다름</span>`) +
      `</span>`;
  };

  /* 발주서가 여러 장일 때 — 어느 것이 이 잔액서류와 맞는지 대 보고 그 자리에서 확정합니다.
     사람이 눈으로 세 장을 대조하지 않아도 되게 합니다. 고르는 것은 여전히 사람입니다. */
  function 발주서고르기(d) {
    const 잰것 = 발주서들.map((o) => ({ o, m: 맞춰보기(o, d) }));
    const 판정 = 맞춤판정(잰것.map((x) => x.m));
    const 다맞는것 = 잰것.filter((x) => x.m.다맞음);
    // 모르는 것과 틀린 것은 다릅니다. '못댐' 일 때는 노란 경고를 쓰지 않습니다.
    const 경고 = 판정 === '하나도안맞음';
    const 머리 = {
      하나가다맞음: () => `<b>"${esc(다맞는것[0].o.display)}"</b> 다 맞음`,
      여럿이다맞음: () => `다 맞는 발주서 ${다맞는것.length}장`,
      하나도안맞음: () => `<b>맞는 발주서 없음</b> · 아래 <b>메모</b> 에 남기기`,
      못댐: () => `<b>비교할 숫자 없음</b> · 안 맞는다는 뜻 아님`,
      골라야함: () => `발주서 ${발주서들.length}장 비교함`,
    }[판정]();
    /* 잔액서류에는 있는데 발주서에 없어 못 댄 것 — 줄마다 붙이지 않고 여기 한 번만 적습니다.
       한 장이라도 댄 것은 빼야 합니다. 안 그러면 방금 '✓ 부피 58 CBM' 이라 적어 놓고
       바로 아래에서 '부피는 댈 수 없습니다' 라고 어긋나게 말합니다. */
    const 못댄것 = (잰것[0]?.m.못댄것 ?? []).filter((이름) => 잰것.every((x) => x.m.못댄것.includes(이름)));
    return `
      <div class="mt-1 text-[11px] rounded-lg px-3 py-2 leading-relaxed
                  ${경고 ? 'text-[#8a5a00] bg-[#fdf3e3]' : 'text-muted bg-chip'}">
        <div class="mb-1.5">${머리}</div>
        ${못댄것.length ? `<div class="mb-1.5 text-faint">발주서에 없어 비교할 수 없는 것: ${esc(못댄것.join(' · '))}</div>` : ''}
        <div class="space-y-1.5">
          ${잰것.map(({ o, m }) => `
            <div class="bg-white rounded-lg px-2.5 py-1.5">
              <div class="flex items-center gap-2">
                <span class="font-bold break-words min-w-0 flex-1">${esc(o.display)}</span>
                <button type="button" data-confirm="${esc(o.path)}" data-on=""
                        title="이 발주서를 확정으로"
                        class="min-h-[44px] min-w-[44px] px-1 flex items-center justify-center shrink-0">
                  <span class="text-[11px] font-bold px-2.5 py-1 rounded-md border
                               ${m.다맞음 ? 'bg-ink text-white border-ink' : 'bg-white text-faint border-line'}">확정</span>
                </button>
              </div>
              ${맞춤줄(m)}
            </div>`).join('')}
        </div>
      </div>`;
  }

  /* 잔액서류(CI&PL)를 확정 발주서와 견줍니다 — 같은 셈, 같은 표, 같은 상세보기 화면입니다.
     확정 발주서를 아직 안 고르셨으면, 어느 것이 맞는지 대 보고 그 자리에서 고르게 합니다. */
  function 잔액대발주(d) {
    if (!발주서들.length) return '';
    if (고르셔야하나) return d.cipl ? 발주서고르기(d) : `
      <div class="mt-1 text-[11px] text-[#8a5a00] bg-[#fdf3e3] rounded-lg px-3 py-2 leading-relaxed">
        발주서 ${발주서들.length}장 · 이 잔액서류에서 숫자 못 읽음</div>`;
    const 발주 = 확정발주서;
    if (!발주?.cipl || !d.cipl) return '';

    // 제품에 관한 것만 적습니다 — 품목이 더해졌는지·빠졌는지·수량이 달라졌는지.
    // 합계(수량·금액·CBM·납기·발주일·컨테이너)는 여기에 넣지 않습니다.
    // ⚠ 여기도 같은 자를 지납니다 — 글귀가 「없던 것」·「빠짐」 으로 서면 안 됩니다.
    const rows = itemRows(제품줄만(발주.cipl.items), 제품줄만(d.cipl.items));

    const key = `확정↔${d.path}`;
    diffPairs.set(key, { before: 발주, now: d, rows, label: `확정 발주서 ↔ 잔액서류` });
    const m = 맞춰보기(발주, d);
    return `
      <div class="mt-2 border-t border-line pt-2">
        <div class="text-[11px] font-bold text-faint tracking-wide mb-1">확정 발주서와 비교한 것</div>
        <div class="mb-1.5">${맞춤줄(m)}</div>
        ${rows.length
          ? diffTable(rows, key)
          : ''}
      </div>`;
  }

  /* 발주서 ↔ 잔액서류 대조 — 사장님 10-29 「발주서 텍스트화 한 자료와 잔액서류 텍스트화한 자료를
     서로 비교하여 차이점을 분석한 내용을 차수별 상세 잔액서류 아래 적어지게 해줘」.
     재료는 내용보기와 같은 d.cipl.sheets 입니다 — 새로 읽지 않습니다. 셈은 js/match.js 발주대조.
     발주서는 확정한 것, 없으면 떠 둔 표가 하나뿐일 때만. 둘 이상인데 확정이 없으면 고르실 때까지 안 댑니다.
     잔액서류는 CI 시트(없으면 첫 시트). 같은 표를 담은 서류가 둘이면 하나만. */
  function 발주대조칸() {
    const 잔액들 = b.stages.find((s) => s.key === 'cipl')?.docs ?? [];
    const 딱지 = (글, 경고) => `<span class="text-[11px] font-bold px-1.5 py-0.5 rounded ${
      경고 ? 'bg-[#fdf3e3] text-[#8a5a00]' : 'bg-chip text-muted'}">${esc(글)}</span>`;
    const 감싸 = (속) => `
              <div class="pl-[42px] pr-3 pb-2">
                <div class="text-[11px] font-bold text-faint tracking-wide mb-1">발주서 대조</div>
                ${속}
              </div>`;
    const 하나씩 = (줄) => { const 본것 = new Set(); return 줄.filter(([, t]) => { const k = JSON.stringify(t.rows); return !본것.has(k) && 본것.add(k); }); };

    if (!발주서들.length) return 감싸(딱지('발주서 없음'));
    let 발주표;
    if (확정발주서) 발주표 = 시트들(확정발주서)[0];
    else {
      const 읽은 = 하나씩(발주서들.filter((d) => 시트들(d).length).map((d) => [d, 시트들(d)[0]]));
      if (읽은.length > 1) return 감싸(딱지(`발주서 ${읽은.length}장 · 확정 없음`));
      발주표 = 읽은[0]?.[1];
    }
    if (!발주표) return 감싸(딱지('발주서 읽은 값 없음'));
    const 잔액표들 = 하나씩(잔액들.filter((d) => 시트들(d).length)
      .map((d) => [d, 시트들(d).find((t) => /^ci$/i.test(t.name)) ?? 시트들(d)[0]]));
    if (!잔액표들.length) return 감싸(딱지('잔액서류 읽은 값 없음'));

    return 감싸(잔액표들.map(([d, t]) => {
      const r = 발주대조(발주표, t);
      const 딱지들 = r.못댐 ? [딱지(r.못댐)] : [
        r.합계줄없음 ? 딱지('발주서 합계줄 없음', true) : '',
        r.단가없음 ? 딱지('발주서에 단가 없음') : '',
        r.코드없는줄.발주 ? 딱지(`발주서 코드 없는 줄 ${r.코드없는줄.발주}`) : '',
        r.코드없는줄.잔액 ? 딱지(`잔액서류 코드 없는 줄 ${r.코드없는줄.잔액}`) : '',
      ].filter(Boolean);
      return `
                ${잔액표들.length > 1 ? `<div class="text-[11px] font-semibold text-muted mt-1.5 break-words">${esc(d.display ?? d.name)}</div>` : ''}
                ${딱지들.length ? `<div class="flex flex-wrap gap-1 mb-1">${딱지들.join('')}</div>` : ''}
                ${r.못댐 ? '' : r.줄.length ? diffTable(r.줄, null, Infinity, ['발주서', '잔액서류', '차이'])
                  : '<div class="text-[12px] font-bold text-ok">차이 없음</div>'}`;
    }).join(''));
  }

  /* 양식이 둘인 발주서 — 박스 하나에 양식 칩, 고른 양식의 이름·열기·보내기가 보입니다. 확정·변동은 대표(판) 기준. */
  const 양식칩 = (대표, 지금) => !대표.양식들 ? '' : `
      <div class="dhh-yang" role="group" aria-label="양식">${대표.양식들.map((x) => `
        <button type="button" data-yang="${esc(대표.path)}" data-path="${esc(x.path)}" title="${esc(x.display ?? x.name)}"
                aria-pressed="${x.path === 지금.path}"><span class="chip ${x.path === 지금.path ? 'chip-on' : 'chip-off'}">${esc(x.양식)}</span></button>`).join('')}
      </div>`;
  const docLink = (대표) => { const d = 보일양식(대표); return `
    <li class="dhh-dbox${확정발주서?.path === 대표.path && 발주서들.length > 1 ? ' ring-1 ring-ink' : ''}">
      <div class="flex items-start gap-2">
        ${/^(inspect|sample)$/.test(d.stageKey)
          ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-chip text-muted uppercase shrink-0 mt-px">${esc(extOf(d.name ?? '') || '파일')}</span>` : ''}
        <button data-doc="${esc(d.path)}" class="dnm text-left text-info hover:underline break-words" title="${esc(fileTitle(d))}">
          ${esc(d.display)}
        </button>
        ${d.감지 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-chip text-muted shrink-0 mt-px" title="${esc(d.why)}">내용</span>` : ''}
        ${linkBadge(d)}${copyBadge(d)}
        ${d.driveId ? `<a href="${driveOpen(d.driveId)}" target="_blank" rel="noopener"
             class="text-[11px] text-faint hover:text-ink shrink-0 ml-auto">↗</a>` : ''}
      </div>
      <!-- 보내기는 날짜 줄 오른쪽에 둡니다. 이름 줄에 두면 가로를 먹어 이름이 더 접히고
           줄이 38px 씩 길어집니다(재 봤습니다). 날짜 줄은 짧아 자리가 남습니다.
           알약은 작아도 -my 로 당겨 손가락 닿는 자리는 44px 로 둡니다. -->
      <div class="flex items-center gap-2">
        <span class="dmt min-w-0 flex-1">${esc(파일메타(d))}</span>
        <button type="button" data-send="${esc(d.path)}" title="카톡·위챗으로 보내기"
                class="min-h-[44px] min-w-[44px] -my-3 px-1 shrink-0 flex items-center justify-center">
          <span class="text-[11px] font-bold px-2 py-1 rounded-md border bg-white text-faint border-line">${보내기글(d)}</span>
        </button>
      </div>
      ${양식칩(대표, d)}
      ${diffs.has(대표.path) ? `<div class="mt-1 text-[11px] text-muted">${diffs.get(대표.path)}</div>` : ''}
      ${d.stageKey === 'cipl' ? 잔액대발주(d) : ''}
      ${영수증맞춤(d)}
      ${(() => {
        /* 총중량·박스·부피는 아래 '선적 요약' 에 이미 있습니다 — 같으면 되읊지 않습니다.
           다르면 새 소식입니다. 잔액서류 두 장의 숫자가 어긋난다는 것은 한 장이 틀렸다는
           뜻이라, 못 보시면 틀린 숫자로 일이 굴러갑니다. 어긋난 숫자만 보입니다. */
        const c = ciplOf(d);
        if (!c) return '';
        const 대표 = (손, 자동) => (손 !== undefined && 손 !== '' ? Number(손) : 자동);
        const 어긋난것 = [
          [c.gross, 대표(ov.grossKg, auto?.gross), 'kg'],
          [c.cartons, 대표(ov.cartons, auto?.cartons), '개'],
          [c.cbm, 대표(ov.cbm, auto?.cbm), 'CBM'],
        ].filter(([이것, 대표값]) => Number(이것) && Number(이것) !== Number(대표값))
         .map(([이것, , 단위]) => `${fmtNum(이것)} ${단위}`);
        if (!어긋난것.length && !c.swapped) return '';
        return `
          <div class="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-warn font-semibold">
            ${어긋난것.map((t) => `<span>${esc(t)}</span>`).join('')}
            ${c.swapped ? '<span title="큰 값을 총중량으로 봄">G.W./N.W. 뒤바뀜</span>' : ''}
          </div>`;
      })()}
      ${확정줄(대표)}
    </li>`; };

  const 이웃 = b.새 ? null : 앞뒤차수(b);
  const 넘김단추 = (이곳, 말, 글) => `<button type="button" class="btn btn-ghost dstep" aria-label="${말}"
    ${이곳 ? `data-step="${esc(이곳.id)}" title="${esc(차수이름(이곳))}"` : 'disabled'}>${글}</button>`;
  $('#drawerBody').innerHTML = `
    <div class="sticky top-0 bg-white border-b border-line px-6 h-[65px] flex items-center gap-3 z-10">
      ${이웃 ? `<div class="flex items-center gap-1 shrink-0">${넘김단추(이웃.앞, '앞 차수', '←')}${넘김단추(이웃.뒤, '뒤 차수', '→')}</div>` : ''}
      <div class="min-w-0">
        <div class="text-[11px] font-bold text-faint tracking-wide truncate">${esc(b.vendor)}${b.임시 ? ` · PO ${esc(b.batch)}` : ''}</div>
        <div class="text-[17px] font-bold leading-tight truncate" data-btitle${b.임시 ? ` title="${esc(차수이름(b))}"` : ''}>${esc(차수이름(b))}</div>
        <div class="flex items-center gap-[3px] mt-1">${stageDots(b)}</div>
      </div>
      <div class="ml-auto flex items-center gap-2 shrink-0">
        ${b.임시 ? `<span class="dhead-imsi">${진행알약(b)}</span>` : 진행알약(b)}
        <span class="text-[13px] font-bold whitespace-nowrap">${b.done}<span class="text-faint">/7</span></span>
        <button id="drawerClose" class="btn btn-ghost">닫기</button>
      </div>
    </div>

    <div class="p-6 space-y-7">
      ${b.issues.length ? `<div class="space-y-2">
        ${b.issues.map((i) => `
          <div class="flex gap-2 text-[12px] leading-relaxed px-3 py-2.5 rounded-lg
                      ${i.level === 'warn' ? 'bg-[#fdf3e3] text-[#8a5a00]' : 'bg-chip text-muted'}">
            <span class="font-bold shrink-0">${i.level === 'warn' ? '주의' : '참고'}</span>
            <span>${esc(i.text)}</span>
          </div>`).join('')}
      </div>` : ''}

      ${b.새 ? `<section>
        <h3 class="text-[12px] font-bold text-faint tracking-wide mb-3">발주하기</h3>
        <input id="nbName" type="text" class="field w-full mb-3" value="${esc(새차수.name)}" autocomplete="off" spellcheck="false" />
        <div id="nbWhy" class="dpr-none mb-3" ${새차수.why ? '' : 'hidden'}>${esc(새차수.why)}</div>
        <button type="button" id="nbGo" class="btn btn-primary w-full min-h-[44px]">만들기</button>
      </section>` : ''}

      <section>
        <h3 class="text-[12px] font-bold text-faint tracking-wide mb-3">7단계 진행</h3>
        <ol class="space-y-1">
          ${b.stages.flatMap((s) => (s.key === 'loading' ? [s, ...(b.sub ?? [])] : [s])).map((s, 순번) => {
            const on = s.docs.length > 0;
            /* 검수·샘플 — 상차이미지 바로 밑. 7단계에는 안 들고, 번호는 놓인 차례대로 붙입니다.
               사진은 작은 그림으로, 나머지(ppt·pdf·엑셀…)는 종류 딱지 + 이름으로. */
            if (s.dir) {
              const 사진 = s.docs.filter((d) => PHOTO_EXT.test(d.name));
              const 문서 = s.docs.filter((d) => !PHOTO_EXT.test(d.name));
              return `
            <li class="rounded-lg ${on ? '' : 'opacity-60'}">
              <div class="flex items-center gap-2.5 px-3 py-2">
                <span class="w-5 h-5 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0
                      ${on ? 'bg-ink text-white' : 'bg-chip text-faint'}">${순번 + 1}</span>
                <span class="text-[13px] font-semibold">${esc(s.label)}</span>
                <span class="ml-auto text-[11px] text-faint font-semibold whitespace-nowrap">${on ? `${s.docs.length}건` : '없음'}</span>
                ${서랍단추(s.key)}
              </div>
              ${사진.length ? `<div class="pl-[42px] pr-3 pb-2">${photoGrid(사진, s.key)}</div>` : ''}
              ${문서.length ? `<ul class="pl-[42px] pr-3 pb-2 space-y-1.5">${((diffs = new Map()), 문서.map((d) => docLink(d)).join(''))}</ul>` : ''}
            </li>`;
            }
            return `
            <li class="rounded-lg ${on || (s.key === 'order' && 만들기되나) ? '' : 'opacity-60'}">
              <div class="flex items-center gap-2.5 px-3 py-2">
                <span class="w-5 h-5 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0
                      ${on ? 'bg-ink text-white' : 'bg-chip text-faint'}">${순번 + 1}</span>
                <span class="text-[13px] font-semibold">${esc(s.label)}</span>
                <span class="ml-auto text-[11px] text-faint font-semibold whitespace-nowrap">${on ? `${s.docs.length}건` : '없음'}</span>
                ${서랍단추(s.key)}
              </div>
              ${!on ? '' : s.docs.length > 1 && s.docs.every((d) => PHOTO_EXT.test(d.name))
                ? `<div class="pl-[42px] pr-3 pb-2">${photoGrid(s.docs, s.key)}</div>`
                : s.key === 'order' ? 발주서칸(s.docs)
                : `<ul class="pl-[42px] pr-3 pb-2 space-y-1.5">${((diffs = diffNotes(s.docs)), s.docs.map((d) => docLink(d)).join(''))}</ul>`}
              ${s.key === 'order' && (b.임시 ? on : s.docs.some((d) => /\.pdf$/i.test(d.name) || 시트들(d).length)) ? 내용보기단추('orderView') : ''}
              ${s.key === 'order' && 만들기되나 ? 내용보기단추('orderMake', '발주서 만들기') : ''}
              ${s.key === 'order' && !b.임시 ? 상차일칸() : ''}
              ${s.key === 'cipl' && on ? 내용보기단추('ciplView') : ''}
              ${s.key === 'cipl' && on ? 발주대조칸() : ''}
            </li>`;
          }).join('')}
        </ol>
      </section>

      ${b.임시 || !b.drawing ? '' : `<section data-drawing>
        <h3 class="text-[12px] font-bold text-faint tracking-wide mb-3">${esc(b.drawing.label)}</h3>
        <div class="rounded-lg ${b.drawing.docs.length ? '' : 'opacity-60'}">
          <div class="flex items-center gap-2.5 px-3 py-2">
            <span class="text-[13px] font-semibold">도면</span>
            <span class="ml-auto text-[11px] text-faint font-semibold whitespace-nowrap">${b.drawing.docs.length ? `${b.drawing.docs.length}건` : '없음'}</span>
          </div>
          ${b.drawing.docs.length ? `<ul class="px-3 pb-2 space-y-1.5">${((diffs = new Map()), b.drawing.docs.map((d) => docLink(d)).join(''))}</ul>` : ''}
        </div>
      </section>`}

      ${b.aside.some((a) => a.docs.length) ? `
        <section>
          <h3 class="text-[12px] font-bold text-faint tracking-wide mb-3">그 밖의 자료</h3>
          ${b.aside.filter((a) => a.docs.length).map((a) => `
            <div class="mb-3">
              <div class="text-[12px] font-semibold mb-1">${esc(a.label)}</div>
              <ul class="space-y-1.5">${((diffs = diffNotes(a.docs)), a.docs.map((d) => docLink(d)).join(''))}</ul>
            </div>`).join('')}
        </section>` : ''}

      ${b.임시 ? '' : shipSummary(b, ov)}

      ${b.임시 ? '' : `<section>
        <h3 class="text-[12px] font-bold text-faint tracking-wide mb-3">직접 입력</h3>
        <div class="grid grid-cols-2 gap-3">
          ${field('piAmount', '계약 총액 (PI)', { placeholder: 'USD' })}
          ${field('ciAmount', '실출하 총액 (CI&PL)', { placeholder: 'USD' })}
          ${field('piReceiptAmount', '계약금영수증 금액', { placeholder: 'USD' })}
          ${field('balReceiptAmount', '잔액영수증 금액', { placeholder: 'USD' })}
          ${field('container', '컨테이너 번호')}
          ${field('grossKg', '총중량 (kg)', { placeholder: auto?.gross ? String(auto.gross) : '' })}
          ${field('cartons', '박스 수', { placeholder: auto?.cartons ? String(auto.cartons) : '' })}
          ${field('cbm', 'CBM', { placeholder: auto?.cbm ? String(auto.cbm) : '' })}
          ${field('due', '마감 예정일', { type: 'date' })}
          ${field('etd', '출항일', { type: 'date' })}
          ${field('eta', '도착 예정일', { type: 'date' })}
        </div>
        <label class="block mt-3">
          <span class="text-[11px] font-bold text-faint tracking-wide">메모</span>
          <textarea data-ov="memo" rows="4" class="field mt-1 resize-y" ${잠금}>${esc(ov.memo ?? '')}</textarea>
        </label>
        <div class="flex items-center gap-2 mt-3" ${b.새 ? 'hidden' : ''}>
          <button id="ovSave" class="btn btn-primary">저장</button>
          <span class="text-[11px] text-faint">
            ${state.demo ? '데모 · 저장 안 됨'
              : ov.updatedBy ? `마지막 수정 ${esc(ov.updatedBy)} · ${esc((ov.updatedAt ?? '').slice(0, 10))}`
              : ''}
          </span>
        </div>
      </section>`}
    </div>`;

  $('#drawerClose').onclick = closeDrawer;
  for (const el of $('#drawerBody').querySelectorAll('[data-step]')) el.onclick = () => 차수넘기기(el.dataset.step);
  if (b.새) 새차수잇기();
  const ovSave = $('#ovSave');
  if (ovSave) ovSave.onclick = () => saveOverlay(id);
  const connect = $('#ciplConnect');
  if (connect)
    connect.onclick = () =>
      connectFolder().then((ok) => {
        if (!ok) return;
        renderConnectState();
        loadCipl(b);
      });
  for (const el of $('#drawerBody').querySelectorAll('[data-doc]')) {
    el.onclick = () => openDoc(b.docs.find((d) => d.path === el.dataset.doc));
  }
  const 칸이름 = (key) => [...b.stages, ...(b.sub ?? [])].find((x) => x.key === key)?.label ?? key;
  for (const el of $('#drawerBody').querySelectorAll('[data-up]')) el.onclick = () => 서랍올리기(b, 폴더, el.dataset.up, 칸이름(el.dataset.up));
  const ciplView = $('#ciplView');
  if (ciplView) ciplView.onclick = () => openCiplView();
  const orderMake = $('#orderMake');
  if (orderMake) orderMake.onclick = () => 발주서열기(b);
  const orderView = $('#orderView');
  if (orderView) orderView.onclick = () => openCiplView(undefined, 'order');
  for (const el of $('#drawerBody').querySelectorAll('[data-diff]')) {
    el.onclick = () => openDiffDetail(diffPairs.get(el.dataset.diff));
  }
  /* 상차일 — 달력에서 고르면 그것으로 끝입니다.
     ⚠ change 로만 받습니다. 폰에서 굴림판을 돌리는 동안에는 input 이 계속 튀고,
       change 는 '확인' 을 눌러야 옵니다 — 돌리다 그만두면 담기지 않습니다.
     걸음이 하나이므로 고른 날을 fixed 와 pick 에 같이 적습니다. 비우면 둘 다 비웁니다. */
  const 날짜칸 = $('#drawerBody').querySelector('[data-loadpick]');
  if (날짜칸)
    날짜칸.onchange = () => {
      const 날 = 날짜칸.value || null;
      saveLoadDate(id, { pick: 날, fixed: 날 });
    };

  for (const el of $('#drawerBody').querySelectorAll('[data-send]')) {
    // 공유판은 손가락이 닿은 그 순간에 떠야 합니다 — 여기서 바로 부릅니다.
    el.onclick = () => 서류보내기(b.docs.find((d) => d.path === el.dataset.send));
  }

  const 수정전 = $('#drawerBody').querySelector('[data-oldorders]');
  if (수정전)
    수정전.onclick = () => {
      const 폈나 = 수정전.getAttribute('aria-expanded') === 'true';
      수정전.setAttribute('aria-expanded', String(!폈나));
      수정전.querySelector('.dhh-old-ar').textContent = 폈나 ? '▾' : '▴';
      if (폈나) 수정전펴둔.delete(id); else 수정전펴둔.add(id);
    };
  for (const el of $('#drawerBody').querySelectorAll('[data-yang]')) el.onclick = () => {
    양식고른.set(el.dataset.yang, el.dataset.path);
    renderDrawer(id);
  };
  for (const el of $('#drawerBody').querySelectorAll('[data-confirm]')) {
    // 이미 확정인 것을 다시 누르면 풀립니다 — 잘못 고르셨을 때 되돌리는 길입니다.
    el.onclick = () => setConfirmedOrder(id, el.dataset.on ? '' : el.dataset.confirm);
  }
  for (const el of $('#drawerBody').querySelectorAll('[data-photo]')) {
    el.onclick = () => {
      // 검수·샘플 칸은 사진만 격자에 섭니다 — 넘겨 보기도 사진끼리만.
      const list = [...b.stages, ...(b.sub ?? [])].find((s) => s.key === el.dataset.photo).docs
        .filter((d) => PHOTO_EXT.test(d.name));
      openDoc(list[Number(el.dataset.idx)], list);
    };
  }
}

/* ── 새 버전 확인 ─────────────────────────────────────── */

/**
 * 브라우저가 옛 화면을 캐시에 붙들고 있으면 고쳐도 안 바뀐 것처럼 보입니다.
 * 서버 쪽 판번호를 직접 읽어 다르면 새로고침 버튼을 띄웁니다.
 */
async function checkForUpdate() {
  if (typeof SINGLE_FILE !== 'undefined' && SINGLE_FILE) return;
  const here = $('#app .tracking-wider')?.textContent?.trim();
  if (!here) return;
  try {
    const html = await fetch(location.pathname, { cache: 'no-store' }).then((r) => r.text());
    const m = /tracking-wider">\s*(v[\d.]+)\s*</.exec(html);
    if (!m || m[1] === here) return;
    const btn = $('#btnUpdate');
    btn.textContent = `새 버전 ${m[1]} · 새로고침`;
    btn.hidden = false;
    btn.onclick = () => location.replace(`${location.pathname}?r=${m[1]}`);
    toast(`새 버전 ${m[1]} · 새로고침`);
  } catch {
    /* 오프라인이면 그냥 넘어갑니다 */
  }
}

/* ── 파일 보기 ────────────────────────────────────────── */

/** 헤더의 폴더 연결 버튼 상태를 맞춥니다. */
function renderConnectState() {
  const btn = $('#btnConnect');
  if (!btn) return;
  btn.hidden = !FS.supported || state.demo;
  btn.textContent = state.root ? '폴더 연결됨' : '폴더 연결';
  btn.title = state.root
    ? '이 기기 중국 폴더 연결됨'
    : '중국 폴더 연결';
}

/**
 * 파일 하나를 크게 봅니다.
 * list 를 같이 주면 그 안에서 ← → 로 넘겨 볼 수 있습니다 (상차 사진 묶음).
 */
function openDoc(doc, list = null) {
  if (!doc) return;
  // 못 그리는 형식은 보기판을 띄우지 않고 이 자리에서 원본을 엽니다.
  // 새 창이 막히면(사파리) 그냥 지나가서 아래 보기판을 띄웁니다 — 조용히 끝나지 않게.
  if (못그리는형식(doc) && doc.driveId && 원본열기(doc)) return;
  state.viewer = list ? { list, idx: Math.max(0, list.indexOf(doc)) } : { list: [], idx: 0 };
  $('#viewerScrim').hidden = false;
  showViewer(doc);
}

function showViewer(doc) {
  const { list, idx } = state.viewer;
  $('#viewerTitle').textContent = doc.display;
  $('#viewerMeta').textContent = [doc.path, 파일메타(doc), glossCJK(doc.name ?? doc.display)]
    .filter(Boolean)
    .join(' · ');
  $('#viewerCount').textContent = list.length > 1 ? `${idx + 1} / ${list.length}` : '';
  $('#viewerPrev').hidden = list.length < 2;
  $('#viewerNext').hidden = list.length < 2;
  $('#viewerBody').innerHTML = previewPane(doc, 'vw');
  fillPreview(doc, 'vw', { force: true });
}

/** 묶음 안에서 앞뒤로 넘깁니다. 끝에서는 반대편으로 돌아갑니다. */
function stepViewer(by) {
  const { list, idx } = state.viewer;
  if (list.length < 2) return;
  const next = (idx + by + list.length) % list.length;
  state.viewer.idx = next;
  showViewer(list[next]);
}

function closeViewer() {
  state.viewer = { list: [], idx: 0 };
  $('#viewerScrim').hidden = true;
  $('#viewerBody').innerHTML = '';
  keepBlob('vw', null);
}

async function saveOverlay(id) {
  // 자동으로 읽어둔 요약은 그대로 들고 갑니다 — 안 그러면 저장할 때 지워집니다.
  const prev = state.overlay[id] ?? {};
  const data = {};
  if (prev.cipl) data.cipl = prev.cipl;
  if (prev.ciplFiles) data.ciplFiles = prev.ciplFiles;
  // 고르신 확정 발주서도 들고 갑니다 — 안 그러면 저장할 때 같이 지워집니다.
  if (prev.confirmedOrder) data.confirmedOrder = prev.confirmedOrder;
  for (const el of $('#drawerBody').querySelectorAll('[data-ov]')) {
    const v = el.value.trim();
    if (v) data[el.dataset.ov] = v;
  }
  if (state.demo) {
    state.overlay[id] = data;
    return toast('데모 · 저장 안 됨');
  }
  try {
    await DB.saveOverlay(id, data, state.user?.email);
    const { cipl, ciplFiles, confirmedOrder, ...적은것 } = data;
    기록('직접 입력', id, 적은것);
    toast('저장함');
  } catch (e) {
    toast(`저장 실패: ${e.message}`);
  }
}

/* ── 박스판에 건넬 셈 ─────────────────────────────────────
   첫 화면(박스판)은 index.html 에 있습니다. 여기서는 숫자만 내어 줍니다.
   화면 안쪽은 아무것도 건드리지 않습니다. */
/* 첫 판에 서는 거래처 박스 — 사장님 11-02 「해피코 제헤우드 베이지아 견적관리 제품관리를 제외한
   나머지 박스들 모두 삭제」. 늘리려면 사장님께 먼저. 데모는 거래처가 가명이라 거르지 않습니다. */
const 첫판거래처 = ['해피코', '제헤우드', '베이지아', '디엠디자인'];

/** 박스 하나 = { name, note, warn } */
// 차수가 있는 거래처 + 차수는 없고 파일만 있는 곳까지 모두 박스를 줍니다.
// 그래야 어느 박스에도 안 드는 파일이 생기지 않습니다.
const 거래처박스 = () =>
  [...new Set([
    ...state.batches.map((b) => b.vendor),
    ...state.unassigned.map((d) => d.vendor).filter((v) => v && v !== '(루트)'),
  ])]
    .map((name) => {
      const mine = state.batches.filter((b) => b.vendor === name);
      const loose = state.unassigned.filter((d) => d.vendor === name).length;
      const active = mine.filter((b) => b.status === 'active').length;
      return {
        name,
        note: mine.length ? `${mine.length}차 · 진행 중 ${active}` : `차수 없음 · 파일 ${loose}건`,
        warn: mine.filter((b) => b.issues.some((i) => i.level === 'warn')).length,
        active,
        count: mine.length,
        loose,
      };
    })
    // 차수가 있는 곳이 먼저, 그중에도 진행 중이 많은 곳이 앞입니다
    .sort((a, b) =>
      (b.count > 0) - (a.count > 0) || b.active - a.active || b.count - a.count ||
      b.loose - a.loose || a.name.localeCompare(b.name, 'ko'));

/* 거래처 하나에 딸린, 차수가 안 붙은 파일을 두 갈래로 가릅니다.
   개발·샘플 : 파서가 '제품개발'로 본 것(견적·도면·지시서·사양) + 이름에 샘플이 든 것.
               파서에는 아직 '샘플' 갈래가 없어 여기서만 같이 봅니다 — 판정 규칙은
               건드리지 않았습니다.
   미확인    : 그 거래처 것으로는 보이는데 위에 안 드는 나머지 전부. 흘리지 않습니다. */
const isDevDoc = (d) => d.stageKey === 'dev' || d.stageKey === 'drawing' || /샘플|sample/i.test(`${d.display ?? ''} ${d.name ?? ''}`);
const slimDoc = (d) => ({ path: d.path, name: d.display, date: d.date ?? '', why: d.reason ?? '' });

/* 파일을 다섯 갈래로 나눕니다 — cad · spread · ppt · pdf · 기타.
   저장해 둔 갈래가 있으면 그것을 먼저 씁니다(구분저장). 없으면 확장자로 가릅니다.
   어느 갈래에도 안 드는 파일은 없습니다 — 나머지는 전부 기타입니다. */
const kindNow = (d) => state.kinds?.[d.path] ?? kindOf(d.name ?? d.display ?? '');

window.docsKindBoxes = (docs) =>
  KINDS.map((k) => ({
    key: k.key,
    label: k.label,
    docs: docs.filter((d) => kindNow(d) === k.key),
  }));

/* 손으로 만든 박스에 드는 파일인지 — 파일명이나 자리에 그 말이 들어 있으면. */
const inBox = (box, d) =>
  `${d.name ?? ''} ${d.path ?? ''}`.toLowerCase().includes(String(box.word ?? '').toLowerCase());

window.docsVendorBoxes = (vendor) => {
  const mine = state.unassigned.filter((d) => d.vendor === vendor);
  // 손으로 만든 박스가 먼저 가져갑니다. 가져간 것은 개발/샘플·미확인에서 빠집니다 —
  // 그래야 한 파일이 두 박스에 겹쳐 보이지 않습니다.
  const 손박스 = (state.boxes ?? []).filter((b) => b.vendor === vendor && b.word);
  const 담김 = new Set();
  const mine2 = 손박스.map((box) => {
    const docs = mine.filter((d) => !담김.has(d.path) && inBox(box, d));
    for (const d of docs) 담김.add(d.path);
    return { name: box.name, word: box.word, docs: docs.map(slimDoc) };
  });
  const 남은것 = mine.filter((d) => !담김.has(d.path));
  return {
    vendor,
    batches: 모든차수().filter((b) => b.vendor === vendor).length,
    active: 모든차수().filter((b) => b.vendor === vendor && b.status === 'active').length,
    dev: 남은것.filter(isDevDoc).map(slimDoc),
    unsure: 남은것.filter((d) => !isDevDoc(d)).map(slimDoc),
    mine: mine2,
  };
};

/* 발주 박스 — 그 거래처 것만 걸러 둡니다.
   칩을 눌러 거르면 차수가 없는 거래처(삐에노·리나 같은 곳)는 칩이 없어
   아무것도 안 걸리고 남의 차수까지 그대로 나옵니다. 그래서 여기서 곧장 겁니다. */
window.docsFilterVendor = (vendor) => {
  state.filter.vendor = vendor ?? null;
  state.filter.status = null;   // 그 거래처 차수를 다 보여 줍니다
  render();
};

/** 박스 판에서 파일 한 장을 그대로 열어 봅니다 — 원래 쓰던 그 보기 창입니다. */
window.docsOpenFile = (path) => {
  const d = state.unassigned.find((x) => x.path === path)
    ?? state.batches.flatMap((b) => b.docs).find((x) => x.path === path);   // 차수에 붙은 것도 엽니다
  if (d) openDoc(d);
};

/* 내용보기 표 한 장 — 서버가 떠 둔 { name, rows: [{c:[…]}], h, f } 를 원본 칸 차례 그대로.
   잔액서류·발주서 내용보기(openCiplView)와 견적서 관리가 함께 씁니다. 모양은 .dpr-t, 감싸개는 .dpr-pop. */
function 원본표(t, 맞댐, 가림) {
  const 숫자 = /^[-\d,.$¥%]+$/;
  const rows = t.rows.map((r) => r.c ?? []);
  const h = t.h ?? 1, f = t.f ?? rows.length;
  const 칸 = (v, tag) => `<${tag}${숫자.test(v) ? ' class="num"' : ''}>${보임(v)}</${tag}>`;
  /* 벤더피아 단품과 맞댄 줄(v0.87.0, js/match.js 벤더피아맞대기) — 맞으면 상품명 칸이 단품 단추, 아니면 줄을 붉게 + 코드 칸에 딱지.
     맞댐이 없으면(견적서·못 읽음) 예전 그대로입니다. */
  const 딱 = { 코드없음: '코드 없음', 없음: '벤더피아 없음' };
  /* 단품 연결(v0.104.0) — 「벤더피아 없음」 줄에 이름이 같은 단품코드(후보)와 「직접」, 이어 둔 줄은 코드 옆 「연결」.
     후보는 「추천 n ▾」 드롭다운(v0.105.0, 추천목록) — 한 줄 = 단품코드 + 벤더피아 단품명(+ 양품), 맨 밑 「직접 입력」.
     서류 코드는 그대로 보입니다(날것). 데모·읽기 전에도 그립니다 — 쓰기는 단품잇기 가 막습니다. */
  const 잇는칸 = (v, m, r) => {
    const 열 = ` data-vplink="${esc(m.열쇠)}" data-vpraw="${esc(v)}"`;
    if (m.kind === '맞음') {
      // 이어 둔 줄도 고칠 때 같은 추천이 뜨게 — 이름 칸으로 다시 찾습니다(맞댐은 이은 줄엔 후보를 안 냄).
      const 이름글 = 맞댐.칸.names.map((c) => String(r[c] ?? '').trim()).filter(Boolean);
      const 후 = 이름후보(이름글, 단품표?.사전).map((x) => x.코드);
      return `<td>${보임(v)}<button type="button" class="vpl"${열} data-vpname="${esc(찾을이름들(이름글)[0] ?? '')}" data-vpcand="${esc(JSON.stringify(후))}" title="이어 둔 단품 · ${esc(m.vp.코드)}">연결</button></td>`;
    }
    const raw = `${열} data-vpname="${esc(m.이름 ?? '')}"`;
    const 후 = (m.후보 ?? []).map((x) => x.코드);
    const 후보글 = ` data-vpcand="${esc(JSON.stringify(후))}"`;
    return `<td>${보임(v)}<span class="vpx-t">${딱.없음}</span>${후.length
      ? `<button type="button" class="vpc vpc-d"${raw}${후보글} data-vpdrop aria-expanded="false">추천 ${후.length} ▾</button>`
      : `<button type="button" class="vpc vpc-e"${raw}${후보글}>직접</button>`}</td>`;
  };
  const 몸칸 = (v, c, m, i, r) => {
    if (m?.kind === '맞음' && c === m.칸) return `<td>${단품단추(m.vp)}</td>`;
    if (m && (m.kind === '없음' || m.이음) && c === 맞댐.칸.code) return 잇는칸(v, m, r);
    // 가격 칸(v0.99.0, js/match.js 가격칸) — 값은 아예 안 그리고 흐린 자리만. 복사해도 안 나옵니다.
    if (가림?.가릴(v, c, i)) return '<td class="num vv-blur" title="권한 있는 아이디만">000,000</td>';
    if (m && m.kind !== '맞음' && c === 맞댐.칸.code)
      return `<td>${보임(v)}<span class="vpx-t">${딱[m.kind]}</span></td>`;
    return 칸(v, 'td');
  };
  const 몸줄 = (r, i) => {
    const m = 맞댐?.줄?.get(i);
    const cls = i >= f ? 'dpr-f' : m && m.kind !== '맞음' ? 'vpx' : '';
    return `<tr${cls ? ` class="${cls}"` : ''}>${r.map((v, c) => 몸칸(v, c, m, i, r)).join('')}</tr>`;
  };
  return `
        <div class="dpr-scroll vv-x"><table class="dpr-t">
          <thead>${rows.slice(0, h).map((r) => `<tr>${r.map((v) => 칸(v, 'th')).join('')}</tr>`).join('')}</thead>
          <tbody>${rows.slice(h).map((r, i) => 몸줄(r, h + i)).join('')}</tbody>
        </table></div>`;
}

/* ── 벤더피아 단품 단추 (v0.87.0) ─────────────────────────
   사장님 11-02 「…벤더피아연동에 코드와 상품명이 일치한다면 내용보기의 상품명을 벤더피아연동의 동일한 단품버튼으로 만들어 주세요.
   일치하지 않는 내용은 붉은색으로 표기하여 벤더피아와 일치하지 않는 제품임을 알려줘」
   단품 목록은 창고 `납품내역_단품목록`(벤더피아연동이 단품관리를 열 때 올림) — **창이 열린 동안 한 번** 읽습니다.
   단추 꼴 = 벤더피아연동 goods.js `labelButton`(단품명 + 연동 점 넷, goods.css `.vp-goods-list button`).
   점은 서류(파랑)만 켭니다 — 재고·조혼가구·카탈로그는 벤더피아 화면에서만 압니다.
   누르면 goods.js 단품 상세처럼 단품코드·단품명·판매상태 + 「관련 상품」(`productChips`, `납품내역_상품목록` — 처음 누를 때 한 번).
   100개 아래면 아직 안 올라온 목록으로 보고 칠하지 않습니다(goods.js 도 100개 아래는 안 올림). */
let 단품표 = null;          // { ok, 사전, why }
let 단품표읽는중 = null;
function 단품표읽기() {
  if (단품표) return Promise.resolve(단품표);
  단품표읽는중 ??= DB.벤더피아단품목록().then((r) => {
    const 사전 = r.ok ? 벤더피아단품사전(r.문서들) : null;
    단품표 = !r.ok ? { ok: false, why: `못 읽음 · ${r.why}` }
      : 사전.size < 100 ? { ok: false, why: `목록 ${사전.size}개` }
      : { ok: true, 사전, 양품없음: ![...사전.values()].some((v) => v.양품 !== undefined) };   // 넷째 칸이 하나도 없으면 딱지(v0.96.0)
    단품표읽는중 = null;
    return 단품표;
  });
  return 단품표읽는중;
}
let 상품표 = null;          // Promise<Map | null>

/* ── 단품 연결 (v0.104.0) ─────────────────────────────
   사장님 11-02 「내용보기에서 벤더피아와 코드일치가 되지 않아 벤더피아 없음으로 표기될경우 해당 상품명을 벤더피아연동 단품관리에서 검색하여
   상품명이 일치하는경우 해당 단품코드를 보여주고 클릭/ 수정하여 연동이 가능하게 해줘」
   저장 = `docs_config/단품연결` 한 건(firebase.js) — 서류 코드열쇠 → 벤더피아 단품코드. 모든 서류·차수·임시통합·단품관리가 같이 씁니다.
   읽기 = 창이 열린 동안 한 번(못 읽어도 한 번). 쓰기 = 잇기·풀기 한 번씩 + 작업 기록. 데모는 메모리에만. */
let 단품연결 = null;        // { ok, 링크: Map, why }
let 연결읽는중 = null;
function 단품연결읽기() {
  if (단품연결) return Promise.resolve(단품연결);
  if (state.demo) return Promise.resolve((단품연결 = { ok: true, 링크: new Map() }));
  연결읽는중 ??= DB.단품연결읽기().then((r) => {
    단품연결 = r.ok ? { ok: true, 링크: r.링크 } : { ok: false, why: `못 읽음 · ${r.why}`, 링크: new Map() };
    연결읽는중 = null;
    return 단품연결;
  });
  return 연결읽는중;
}
/** 잇기(vp 코드) · 풀기(빈칸). 목록에 없는 코드는 안 잇습니다. 되면 true. */
async function 단품잇기(열쇠, vp) {
  vp = String(vp ?? '').trim();
  if (vp && !단품표?.사전?.has(코드열쇠(vp))) { 알림('목록에 없음'); return false; }
  if (vp) vp = 단품표.사전.get(코드열쇠(vp)).코드;      // 목록 표기 그대로 저장
  await 단품연결읽기();
  if (!state.demo) {
    try { await DB.단품연결쓰기(열쇠, vp, state.user?.email); }
    catch (e) { 알림(`연결 저장 못 함 · ${e?.code || e?.message || ''}`); return false; }
    기록(vp ? '단품 연결' : '단품 연결 풂', 열쇠, vp ? { vp } : null);
  }
  if (vp) 단품연결.링크.set(열쇠, vp); else 단품연결.링크.delete(열쇠);
  return true;
}
function 알림(글) {
  const 판 = vp창('연결', `<p class="vpl-msg">${esc(글)}</p>`, '', '');
  판.querySelector('.vpm-foot').remove();
}
/** 고치는 창 — 상품명(정식 명칭, 후보를 찾은 이름) · 단품코드 칸(후보·이은 것이 미리), 칠 때마다 목록에서 이름을 찾아 보이고, 잇기·풀기. */
function 연결창(열쇠, 원래, 후보, 다시, 정식) {
  const 이은 = 단품연결?.링크?.get(열쇠) ?? '';
  const 판 = vp창(원래 || 열쇠, `
      <dl><dt>서류 코드</dt><dd>${보임(원래 || 열쇠)}</dd>${정식 ? `<dt>상품명</dt><dd>${보임(정식)}</dd>` : ''}</dl>
      <label class="vpl-row"><span>단품코드</span><input class="vpl-in" autocomplete="off" spellcheck="false" value="${esc(이은 || 후보[0] || '')}"></label>
      ${후보.length ? `<div class="vpl-cands"><button type="button" class="vpc vpc-d" aria-expanded="false">추천 ${후보.length} ▾</button></div>` : ''}
      <p class="vpl-msg"></p>`, '', '');
  const 발 = 판.querySelector('.vpm-foot');
  발.innerHTML = `<div class="vpl-btns">${이은 ? '<button type="button" class="vpl-off">풀기</button>' : ''}<button type="button" class="vpl-ok">잇기</button></div>`;
  const 칸 = 판.querySelector('.vpl-in'), 글 = 판.querySelector('.vpl-msg'), 잇 = 판.querySelector('.vpl-ok');
  const 보기 = () => {
    const v = 칸.value.trim();
    const vp = v ? 단품표?.사전?.get(코드열쇠(v)) : null;
    글.innerHTML = !v ? '' : vp ? `${보임(vp.이름 || vp.코드)}${양품딱지(vp.양품)}` : '<span class="vpx-t">목록에 없음</span>';
    잇.disabled = !vp;
  };
  칸.oninput = 보기;
  const 추천 = 판.querySelector('.vpc-d');
  if (추천) 추천.onclick = () => 추천목록(추천, 후보, (c) => { 칸.value = c; 보기(); }, null, 칸.value.trim());
  잇.onclick = async () => { 잇.disabled = true; if (await 단품잇기(열쇠, 칸.value)) { 판.remove(); 다시?.(); } else 보기(); };
  칸.onkeydown = (e) => { if (e.key === 'Enter' && !잇.disabled) 잇.onclick(); };
  const 풀 = 판.querySelector('.vpl-off');
  if (풀) 풀.onclick = async () => { 풀.disabled = true; if (await 단품잇기(열쇠, '')) { 판.remove(); 다시?.(); } else 풀.disabled = false; };
  if (!단품표?.ok) { 글.textContent = '벤더피아 목록 없음'; 잇.disabled = true; } else 보기();
  칸.focus();
}

/* 추천 드롭다운(v0.105.0) — 사장님 11-02 「추천코드가 드롭다운 목록으로 나타나게 해주고 해당 코드의 벤더단품명도 보여주세요」
   「추천 n ▾」 를 누르면 바로 밑에 목록(한 줄 = 단품코드 + 벤더피아 단품명 + 양품). 표가 가로로 흘러 잘리지 않게 body 에 붙여 화면 좌표로 띄웁니다.
   닫힘 = 다시 누름 · 바깥 누름 · Esc · 밖 흘림(스크롤) · 창 크기 바뀜. :hover 없음. 직접 이 있으면 맨 밑 「직접 입력」. 지금 값(이은 것)은 ✓. */
let 추천닫기 = null;
function 추천목록(단추, 코드들, 고르기, 직접, 지금 = '') {
  const 같은단추 = 추천닫기?.단추 === 단추;
  추천닫기?.();
  if (같은단추) return;
  const 사전 = 단품표?.사전;
  const 지금열쇠 = 지금 ? 코드열쇠(지금) : '';
  const 판 = document.createElement('div');
  판.className = 'vpd dpr-pop';
  판.setAttribute('role', 'listbox');
  판.innerHTML = 코드들.map((c) => {
    const vp = 사전?.get(코드열쇠(c));
    const 이은 = 지금열쇠 && 코드열쇠(c) === 지금열쇠;
    return `<button type="button" role="option" class="vpd-i" data-pick="${esc(vp?.코드 ?? c)}"${이은 ? ' aria-selected="true"' : ''}>
        <span class="vpd-c">${이은 ? '✓ ' : ''}${보임(vp?.코드 ?? c)}</span>
        <span class="vpd-n">${vp?.이름 ? 보임(vp.이름) : '<span class="vpx-t">목록에 없음</span>'}${양품딱지(vp?.양품)}</span>
      </button>`;
  }).join('') + (직접 ? '<button type="button" class="vpd-i vpd-e" data-direct>직접 입력</button>' : '');
  document.body.appendChild(판);
  // 자리 — 단추 밑(모자라면 위), 화면 양옆 16px 안.
  const r = 단추.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const w = Math.min(340, vw - 32);
  판.style.width = `${w}px`;
  판.style.left = `${Math.max(16, Math.min(r.left, vw - 16 - w))}px`;
  const 밑 = vh - r.bottom - 16, 위 = r.top - 16;
  if (밑 >= Math.min(판.scrollHeight, 240) || 밑 >= 위) { 판.style.top = `${r.bottom + 4}px`; 판.style.maxHeight = `${Math.max(120, 밑)}px`; }
  else { 판.style.bottom = `${vh - r.top + 4}px`; 판.style.maxHeight = `${위}px`; }
  단추.setAttribute('aria-expanded', 'true');
  const 바깥 = (e) => { if (!판.contains(e.target) && e.target !== 단추 && !단추.contains(e.target)) 닫기(); };
  const 키 = (e) => { if (e.key === 'Escape') { e.stopPropagation(); 닫기(); 단추.focus(); } };
  const 흘림 = (e) => { if (!판.contains(e.target)) 닫기(); };
  function 닫기() {
    판.remove();
    단추.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', 바깥, true);
    document.removeEventListener('keydown', 키, true);
    document.removeEventListener('scroll', 흘림, true);
    window.removeEventListener('resize', 닫기);
    추천닫기 = null;
  }
  닫기.단추 = 단추;
  추천닫기 = 닫기;
  document.addEventListener('pointerdown', 바깥, true);
  document.addEventListener('keydown', 키, true);
  document.addEventListener('scroll', 흘림, true);
  window.addEventListener('resize', 닫기);
  for (const b of 판.querySelectorAll('[data-pick]')) b.onclick = () => { 닫기(); 고르기(b.dataset.pick); };
  const 직 = 판.querySelector('[data-direct]');
  if (직) 직.onclick = () => { 닫기(); 직접(); };
}

/* 가격 보기 허락(v0.99.0) — 사장님 11-02 「…가격정보를 블러처리하여 나타나게 해주고 해당정보를 볼 수 있는 권한의 아이디만 볼 수 있다고 안내 해주세요.」
   허락(v0.126.0, 12-23) = 벤더피아 로그인 + 입력폼 승인. 사장님 「벤더피아 로그인되고 입력폼에 승인된사람ㅁ만」. 값은 담당자 전용 자리에서만 옵니다(firebase.js 담당자듣기).
   데모는 늘 가리고, `?demo=1&price=1` 이면 맑게(로컬 확인용 — 데모 값은 가짜). */
let 가격허락 = null;        // null 모름 · true 맑게 · false 가림
function 가격허락읽기() {     // 허락 = 담당자 전용 자료가 실제로 읽혔는가(v0.126.0) — 못 읽으면 값 자체가 없습니다
  가격허락 = state.demo ? new URLSearchParams(location.search).has('price') : !!state.담당;
  return Promise.resolve(가격허락);
}
/* 담당자 자료가 오면 열린 자리의 가린 cipl 을 온전한 것으로 바꿔 놓습니다. md5 가 다르면(파일이 바뀜) 안 씁니다. */
function 파일합치기() {
  state.files = state.담당
    ? state.열린파일.map((f) => { const x = f.cipl && state.담당.get(DB.fileKey(f.path)); return x && x.md5 === (f.md5 ?? '') ? { ...f, cipl: x.cipl } : f; })
    : state.열린파일;
}
function 담당자받기(자료) {
  const 바뀜 = !!자료 !== !!state.담당;
  if (!자료 && !바뀜) return;
  state.담당 = 자료;
  if (바뀜) { 가격허락 = !!자료; 임시문서.clear(); 양식들.clear(); if (발주열림() && !발주.바뀜) 발주서열기(발주.원); }   // 발주서도 단가까지 다시 읽음
  파일합치기();
  applyParse();
}
const 상품표읽기 = () => (상품표 ??= DB.벤더피아상품목록().then((r) => (r.ok ? 벤더피아상품연결(r.문서들) : null)));

/* 양품수(v0.93.0) — goods.js labelButton 그대로: 재고조회에 있는 단품만 「양품 N」(.vp-qty). 없으면 안 붙임.
   연결 점(네 점)은 안 그립니다 — 사장님 11-02 「이곳에 나타나는 단품버튼에는 연결상황을 보여주는 점표시는 필요 없습니다」(v0.94.0). */
const 양품딱지 = (n) => (n === undefined ? '' : `<small class="vp-qty">양품 ${n.toLocaleString()}</small>`);
window.양품딱지 = 양품딱지;
const 단품단추 = (vp) => `<button type="button" class="vpb" data-vpk="${esc(코드열쇠(vp.코드))}">${보임(vp.이름 || vp.코드)}${양품딱지(vp.양품)}</button>`;

const VP = 'https://vendorpia.com';
function vp창(제목, 몸, 가기글, 가기주소) {
  const 판 = document.createElement('div');
  판.className = 'vpm dpr-pop';
  판.innerHTML = `<div class="vpm-card" role="dialog" aria-modal="true">
      <div class="vpm-head"><strong>${보임(제목)}</strong><button type="button" class="vpm-x" aria-label="닫기">×</button></div>
      <div class="vpm-body">${몸}</div>
      <div class="vpm-foot"><a class="vpm-goto" target="_blank" rel="noopener" href="${esc(가기주소)}">${가기글}</a></div>
    </div>`;
  const 닫기 = () => 판.remove();
  판.querySelector('.vpm-x').onclick = 닫기;
  판.addEventListener('click', (e) => { if (e.target === 판) 닫기(); });
  document.body.appendChild(판);
  return 판;
}
const 칸들 = (짝) => `<dl>${짝.filter(([, v]) => String(v ?? '').trim()).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;

function 단품창(열쇠) {
  const vp = 단품표?.사전?.get(열쇠);
  if (!vp) return;
  const 판 = vp창(vp.이름 || vp.코드,
    칸들([['단품코드', 보임(vp.코드)], ['단품명', 보임(vp.이름)], ['판매상태', 보임(vp.상태)], ['관련 상품', '<div class="vp-chips">…</div>']]),
    '단품관리로 가기', `${VP}/System/Master/goods.aspx#vp-q=${encodeURIComponent(vp.이름 || vp.코드)}`);
  상품표읽기().then((m) => {
    const 칩칸 = 판.querySelector('.vp-chips');
    if (!칩칸) return;
    if (!m) { 칩칸.textContent = '못 읽음'; 상품표 = null; return; }
    // goods.js productChips — 판매중 상품만, 받은 차례, 같은 상품명은 단추 하나(코드는 「, 」)
    const 묶음 = new Map();
    for (const x of m.get(열쇠) ?? []) {
      if (x.상태 && x.상태 !== '판매중') continue;
      const n = x.이름 || x.코드;
      if (!묶음.has(n)) 묶음.set(n, []);
      묶음.get(n).push(x);
    }
    if (!묶음.size) { 칩칸.textContent = '없음'; return; }
    칩칸.innerHTML = [...묶음].map(([n, 것], i) => `<button type="button" data-vpp="${i}">${보임(n)}<small class="vp-code">${보임([...new Set(것.map((x) => x.코드))].join(', '))}</small></button>`).join('');
    const 이름 = (c) => 단품표?.사전?.get(코드열쇠(c))?.이름;
    [...묶음].forEach(([n, 것], i) => {
      칩칸.querySelector(`[data-vpp="${i}"]`).onclick = () => vp창(n,
        것.map((x) => 칸들([['상품코드', 보임(x.코드)], ['상품명', 보임(x.이름)], ['판매상태', 보임(x.상태)],
          ['단품코드', 보임(x.단품들.join('+'))],
          ['단품명', x.단품들.every(이름) ? 보임(x.단품들.map(이름).join('+')) : '']])).join(''),
        '상품관리로 가기', `${VP}/System/Master/salesGoods.aspx#vp-q=${encodeURIComponent(n)}`);
    });
  });
}

/* ── 견적서 관리 ──────────────────────────────────────────
   사장님 10-28 「제품관리 페이지에 견적서를 관리 하는 페이지를 새로 만들어줘 … 일단 견적관련 파일을
   구글드라이브에서 불러올 수 있는 버튼 만들어주고 파일을 불러오면 어떤 방식으로든 텍스트화 하여 보여 줄 수 있도록」.
   드라이브 파일 고르기도, 글자로 바꾸기도 웹앱(sync.gs 견적_)이 합니다 — 사장님 드라이브를 그 계정으로 봅니다.
   바꾼 것은 서버가 docs_quotes 에 적고, 여기서는 그걸 읽어 보여 줍니다. 원본 파일은 안 옮깁니다.
   ⚠ 가격 관리(제품별 가격 칸·비교)는 아직 없습니다. 「일단」 — 불러오기와 글자 보기까지. */
window.docs견적서들 = () => [...state.quotes].sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')));

const 견적종류 = (mime = '') =>
  /sheet|excel|csv/.test(mime) ? '엑셀' : /pdf/.test(mime) ? 'PDF' : /^image\//.test(mime) ? '이미지' : '문서';
const 견적탈 = { off: '꺼짐', who: '권한 없음', list: '목록 실패', bad: '못 찾음', kind: '안 되는 종류', big: '너무 큼', read: '못 읽음', save: '저장 실패', net: '연결 실패' };

/* 웹앱에 묻습니다 — 파일내주기와 같은 길(text/plain, 로그인 표). 글자로 바꾸기는 몇십 초 걸립니다. */
async function 견적묻기(body, ms = 180_000) {
  const 그만 = new AbortController();
  const 시계 = setTimeout(() => 그만.abort(), ms);
  try {
    const [url, idToken] = await Promise.all([DB.syncUrl(), DB.idToken()]);
    if (!url || !idToken) return { ok: false, why: 'who' };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ idToken, ...body }),
      signal: 그만.signal,
    });
    return res.ok ? await res.json() : { ok: false, why: 'net' };
  } catch {
    return { ok: false, why: 'net' };
  } finally {
    clearTimeout(시계);
  }
}

/* 팝업 — 상세보기·내용보기와 같은 #diffView. 견적서 관리 판(z 8000) 위로 올라오게 data-docsquote 로 띄웁니다. */
function 견적팝업(머리, 이름, 몸) {
  $('#diffBody').innerHTML = `
      <div class="p-5">
        <div class="flex items-center justify-between gap-3 mb-4">
          <div class="min-w-0">
            <div class="text-[11px] font-bold text-faint tracking-wide">${esc(머리)}</div>
            <div class="text-[16px] font-bold leading-tight break-words">${esc(이름)}</div>
          </div>
          <button id="diffClose" class="btn btn-ghost shrink-0 min-h-[44px] ml-auto">닫기</button>
        </div>
        <div class="dpr-pop">${몸}</div>
      </div>`;
  $('#diffView').hidden = false;
  $('#diffView').scrollTop = 0;
  document.documentElement.setAttribute('data-docsdiff', '1');
  $('#diffClose').onclick = () => {
    $('#diffView').hidden = true;
    document.documentElement.removeAttribute('data-docsdiff');
  };
}

/* 불러온 견적 하나 — 표(시트마다 · PDF 안의 표마다)는 칩으로 골라 보고, PDF·이미지·문서는 「글자」 칩에 글자 그대로. */
function 견적보기(q, 고른) {
  const 표들 = (q.sheets ?? []).filter((t) => t?.rows?.length);
  const 칩들 = [...표들.map((t) => t.name), ...(q.text ? ['글자'] : [])];
  if (!칩들.includes(고른)) 고른 = 칩들[0];
  const t = 표들.find((x) => x.name === 고른);
  견적팝업(`${견적종류(q.mime)} · ${q.modified ?? ''}`, q.name ?? '', `
          ${칩들.length > 1 ? `<div class="dpr-tabs">${칩들.map((n) =>
            `<button type="button" class="chip ${n === 고른 ? 'chip-on' : 'chip-off'}" data-qtab="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
          ${t ? 원본표({ ...t, h: t.h ?? 0 }) : 고른 === '글자' ? `<pre class="dpr-txt">${보임(q.text)}</pre>` : '<div class="dpr-none">읽은 글자 없음</div>'}`);
  for (const btn of $('#diffBody').querySelectorAll('[data-qtab]')) btn.onclick = () => 견적보기(q, btn.dataset.qtab);
}
window.docs견적보기 = (id) => {
  const q = state.quotes.find((x) => x.id === id);
  if (q) 견적보기(q);
};

/* 「구글 드라이브에서 불러오기」 — 견적 파일 목록(찾기 칸)에서 하나 누르면 글자로 바꿔 바로 보여 줍니다. */
window.docs견적고르기 = () => {
  견적팝업('구글 드라이브', '견적 파일', `
          <input id="qtQ" type="search" class="field w-full mb-3" placeholder="파일 이름" />
          <div id="qtList" class="flex flex-col gap-2"></div>`);
  let 차례 = 0;
  const 찾기 = async () => {
    const 나 = ++차례;
    const box = $('#qtList');
    if (!box) return;
    box.innerHTML = '<div class="dpr-none">찾는 중</div>';
    const r = await 견적묻기({ 일: '견적목록', q: $('#qtQ')?.value ?? '' });
    if (나 !== 차례 || !$('#qtList')) return;
    if (!r?.ok) { box.innerHTML = `<div class="dpr-none">${esc(견적탈[r?.why] ?? '실패')}</div>`; return; }
    const 있음 = new Set(state.quotes.map((q) => q.id));
    box.innerHTML = r.files.map((f) => `
            <button type="button" class="dhh-dbox w-full" data-qfile="${esc(f.id)}">
              <span class="dnm break-words">${esc(f.name)}</span>
              <span class="dmt">${esc([견적종류(f.mime), f.modified, 있음.has(f.id) ? '불러옴' : ''].filter(Boolean).join(' · '))}</span>
            </button>`).join('') || '<div class="dpr-none">파일 없음</div>';
    for (const btn of box.querySelectorAll('[data-qfile]')) btn.onclick = () => 읽기(btn.dataset.qfile, btn.querySelector('.dnm').textContent);
  };
  const 읽기 = async (driveId, 이름) => {
    차례++;
    견적팝업('구글 드라이브', 이름, '<div class="dpr-none">읽는 중</div>');
    const r = await 견적묻기({ 일: '견적읽기', driveId });
    if ($('#diffView').hidden) return;
    if (r?.ok && r.quote) { 견적보기({ id: driveId, ...r.quote }); return; }
    견적팝업('구글 드라이브', 이름, `<div class="dpr-none">${esc(견적탈[r?.why] ?? '실패')}</div>`);
  };
  let 쉼 = 0;
  $('#qtQ').oninput = () => { clearTimeout(쉼); 쉼 = setTimeout(찾기, 500); };
  찾기();
};

/* ── 차수 서랍: 올리기 (11-01 사장님) ──────────
   「차수별 상세에서 각 파일을 구글 드라이브에서 불러오는 방식과 직접 업로드 하면 해당 폴더에 저장되게」 → 「둘 다 맡기기」.
   「드라이브에서 불러오기」(차수 밖 파일 옮기기)는 11-02 지웠습니다 — 「그럼 궂이 없어도 되는 버튼 같아」.
   드라이브에 넣는 것은 웹앱(sync.gs 서랍_)이 합니다 — 견적서 관리와 같은 자물쇠(shareAllow·fbKey + 로그인).
   이름은 parse.js 올릴이름 — 그 칸·그 차수로 읽히게 모자란 낱말만 앞에 붙입니다. 붙여도 안 되면 길 규칙(직접 지정).
   서버가 docs_files 를 곧장 써서, 듣고 있던 목록에 저절로 뜹니다(sync 안 부름). */
const 서랍최대 = 30 * 1024 * 1024;    // sync.gs 서랍최대_ 와 같게
const 서랍탈 = { off: '꺼짐 — 설정 필요', who: '권한 없음', out: '범위 밖', bad: '못 찾음', big: `너무 큼 · 최대 ${서랍최대 / 1048576}MB`,
  drive: '드라이브 실패', net: '연결 실패' };
let 서랍켜짐 = false;

/** 그 차수의 드라이브 폴더 'vendor/차수폴더' — 서류 경로에서 가장 많이 나온 것. 못 찾으면 ''. */
function 차수폴더(b) {
  const 셈 = new Map();
  for (const d of b.docs ?? []) {
    const p = String(d.path ?? '').split('/');
    if (p.length < 3 || !/^(제헤우드|해피코|디엠디자인|베이지아)$/.test(p[0].normalize('NFC').trim())) continue;
    if (parseBatch(p[1].replace(/_/g, '-').replace(/(^|[^\d])20(2[4-9])\s*-/g, '$1$2-'))?.label !== b.batch) continue;
    const k = `${p[0]}/${p[1]}`;
    셈.set(k, (셈.get(k) ?? 0) + 1);
  }
  // 서류가 아직 없는 차수는 발주하기가 overlay 에 적어 둔 폴더(11-02)
  return [...셈].sort((x, y) => y[1] - x[1])[0]?.[0] ?? state.overlay[b.id]?.folder ?? '';
}
const 서랍하위 = (key) => SUBDIRS.find((x) => x.key === key)?.dir ?? '';

function 서랍못함(머리, 칸, why) {
  if (why === 'off') 서랍켜짐 = false;
  견적팝업(머리, 칸, `<div class="dpr-none">${esc(서랍탈[why] ?? '실패')}</div>`);
}

/* 이름이 칸에 안 맞아 길 규칙이 필요할 때 — 고르기 서랍의 「직접 지정」 과 같은 규칙입니다. */
async function 서랍규칙(path, key, batch) {
  try {
    await DB.saveRules([{ action: 'assign', matchType: 'path', match: path, batch, ...(서랍하위(key) ? {} : { stageKey: key }) }], state.user?.email);
  } catch (e) {
    toast(`지정 실패: ${e.message}`);
  }
}

const 파일b64 = (f) => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] ?? '');
  r.onerror = () => no(r.error);
  r.readAsDataURL(f);
});

/* ⚠ 파일 고르기는 누른 그 자리에서 바로 엽니다 — 물어보고(await) 열면 폰(사파리)이 안 엽니다. 켜짐은 그동안 묻습니다. */
function 서랍올리기(b, 폴더, key, 칸) {
  if (state.demo) return toast('데모 · 저장 안 됨');
  const 켜짐 = 서랍켜짐 ? Promise.resolve({ ok: true }) : 견적묻기({ 일: '서랍확인' });
  const 고르개 = Object.assign(document.createElement('input'), { type: 'file', multiple: true, hidden: true });
  document.body.append(고르개);
  고르개.onchange = async () => {
    const 파일들 = [...고르개.files];
    고르개.remove();
    if (!파일들.length) return;
    const k = await 켜짐;
    if (!k?.ok) return 서랍못함('올리기', 칸, k?.why);
    서랍켜짐 = true;
    let 된 = 0;
    const 올린것 = [];
    for (const [i, f] of 파일들.entries()) {
      if (f.size > 서랍최대) { 서랍못함('올리기', f.name, 'big'); continue; }
      toast(`올리는 중 ${i + 1}/${파일들.length}`);
      const 이름 = 올릴이름(f.name, key, b.batch);
      let b64;
      try { b64 = await 파일b64(f); } catch { 서랍못함('올리기', f.name, 'bad'); continue; }
      const r = await 견적묻기({ 일: '올리기', path: 폴더, sub: 서랍하위(key), name: 이름.name, mime: f.type, b64 }, 360_000);
      if (!r?.ok) { 서랍못함('올리기', f.name, r?.why); if (r?.why === 'off' || r?.why === 'who') break; continue; }
      if (이름.rule) await 서랍규칙(r.path, key, b.batch);
      된++;
      올린것.push(r.path ?? 이름.name);
    }
    if (된) 기록('올리기', b.id, { 칸, 파일: 올린것.slice(0, 20) });
    if (된) toast(`올림 ${된}건`);
  };
  고르개.click();
}

/* ── 발주하기 (11-02 사장님) ──────────────────────────────
   「이제 파일 직접 올리기가 가능해 졌으니 차수박스도 직접 생성이 가능해야 겠지
     다음발주 예상에 맞는 발주박스를 생성하는 발주하기+ 버튼을 만들어줘」.
   다음 이름은 parse.js 다음차수 — 그 거래처 차수 폴더 중 가장 늦은 것의 꼴로 번호 +1(해가 바뀌면 올해 01).
   폴더 이름은 서버가 드라이브에서 읽어 줍니다(빈 폴더 포함). 그 전에는 서류 경로로 먼저 셉니다.
   바로 만들지 않습니다 — 이름을 보고(고쳐서) 「만들기」. 자물쇠는 올리기와 같습니다(sync.gs 발주하기_). */
const 발주거래처 = ['제헤우드', '해피코', '디엠디자인', '베이지아'];   // sync.gs VENDOR_DIRS 와 같게

/* 발주하기는 차수 서랍 틀 그대로 엽니다(11-02 사장님 「빈페이지 입니다. 페이지의 기본틀은 보여주세요」).
   예전엔 이름 칸 하나뿐인 팝업이라, 꺼져 있으면 「꺼짐」 한 줄만 남은 빈 화면이었습니다.
   만들기 전 서랍은 id 새차수ID — 7단계 칸·상차일·직접 입력이 다 보이되 적지는 않습니다. 만들면 진짜 차수 서랍으로 넘어갑니다. */
const 새차수ID = '__발주하기';
const 새차수 = { vendor: '', name: '', why: '', 고침: false };

function 새차수틀() {
  if (!새차수.vendor) return null;
  const 차수 = batchFromPath(`${새차수.name.normalize('NFC').trim()}/_`)?.label ?? '';
  const [year, no] = 차수 ? 차수.split('-').map(Number) : [0, 0];
  return { ...summarize({ id: 새차수ID, vendor: 새차수.vendor, batch: 차수, year, no, docs: [] }), 제목: 차수 ? `${차수}차` : '새 차수', 새: true };
}

function 발주하기(vendor) {
  const 아는폴더 = new Set();
  for (const f of state.files) {
    const p = String(f.path ?? '').split('/');
    if (p.length > 2 && p[0].normalize('NFC').trim() === vendor && batchFromPath(`${p[1]}/_`)) 아는폴더.add(p[1]);
  }
  for (const ov of Object.values(state.overlay ?? {}))
    if (String(ov?.folder ?? '').startsWith(`${vendor}/`)) 아는폴더.add(ov.folder.slice(vendor.length + 1));
  const 올해 = new Date().getFullYear() % 100;
  const 차수들 = state.batches.filter((b) => b.vendor === vendor).map((b) => b.batch);
  Object.assign(새차수, { vendor, name: 다음차수([...아는폴더], 올해, 차수들)?.name ?? '', why: '', 고침: false });
  openDrawer(새차수ID);
  // 드라이브의 차수 폴더 이름(빈 폴더 포함)으로 다시 셉니다. 꺼져 있으면 여기서 알립니다.
  if (!state.demo) 견적묻기({ 일: '차수목록', vendor }).then((r) => {
    if (state.openId !== 새차수ID || 새차수.vendor !== vendor) return;
    if (!r?.ok) { if (r?.why === 'off' || r?.why === 'who') 새차수탈(서랍탈[r.why], r.why); return; }
    서랍켜짐 = true;
    const 다음 = 다음차수([...r.names, ...아는폴더], 올해, 차수들)?.name;
    if (다음 && !새차수.고침) { 새차수.name = 다음; renderDrawer(새차수ID); }
  });
}

/* 「꺼짐」 「이미 있음」 같은 딱지 — 틀은 그대로 두고 이름 칸 밑에만 적습니다. */
function 새차수탈(글, why) {
  if (why === 'off') 서랍켜짐 = false;
  새차수.why = 글 ?? '';
  const el = $('#nbWhy');
  if (el) { el.textContent = 새차수.why; el.hidden = !새차수.why; }
}

/* 만들기 전 서랍의 이름 칸·「만들기」 — renderDrawer 가 그릴 때마다 붙입니다. */
function 새차수잇기() {
  const 이름칸 = $('#nbName');
  const vendor = 새차수.vendor;
  이름칸.oninput = () => {
    새차수.name = 이름칸.value;
    새차수.고침 = true;
    새차수탈('');
    const 틀 = 새차수틀();   // 머리의 차수 이름만 따라 바꿉니다 — 다시 그리면 글 쓰던 자리를 잃습니다
    const 머리 = $('#drawerBody [data-btitle]');
    if (머리) 머리.textContent = 차수이름(틀);
  };
  $('#nbGo').onclick = async () => {
    const name = 이름칸.value.normalize('NFC').trim();
    const 차수 = batchFromPath(`${name}/_`)?.label;
    if (!차수) return 새차수탈('차수 꼴 아님');
    if (state.batches.some((b) => b.vendor === vendor && b.batch === 차수)) return 새차수탈(`${차수}차 이미 있음`);
    if (state.demo) return toast('데모 · 저장 안 됨');
    $('#nbGo').disabled = true;
    새차수탈('');
    const r = await 견적묻기({ 일: '차수만들기', vendor, name });
    if (state.openId !== 새차수ID) return;
    const 단추 = $('#nbGo');
    if (단추) 단추.disabled = false;
    if (!r?.ok) {
      if (r?.why === 'off' || r?.why === 'who') return 새차수탈(서랍탈[r.why], r.why);
      return 새차수탈(r?.why === 'dup' ? `이미 있음 · ${r.name}` : r?.why === 'bad' ? '차수 꼴 아님' : (서랍탈[r?.why] ?? '실패'));
    }
    // 듣고 있던 overlay 로도 오지만, 먼저 세워 두고 그 차수 서랍으로 넘어갑니다(칸마다 「올리기」).
    기록('발주하기', r.batchId, { folder: r.folder });
    state.overlay[r.batchId] = { ...(state.overlay[r.batchId] ?? {}), batchId: r.batchId, folder: r.folder };
    state.batches = 빈차수더하기(state.파일차수 ?? []);
    새차수.vendor = '';
    openDrawer(r.batchId);
    render();
    toast(`만듦 · ${r.folder.split('/').pop()}`);
  };
}

/* ── 발주서 만들기 (11-06 사장님) ─────────────────────────
   「발주하기 버튼으로 발주생성시 발주서 생성을 위해 제품선택을 해야 합니다 … 일단 여기까지 해보고 화면보면서 수정 합시다」.
   차수 서랍 발주서 칸의 「발주서 만들기」 → #diffView 팝업에 칩 셋: 제품 선택 · 발주함 · 발주서.
   제품 = 그 거래처 차수에서 이미 읽어 둔 발주서·잔액서류 표(js/order.js 발주이력). 드라이브·Firestore 를 새로 안 읽습니다.
   양식 = 브라우저가 엑셀을 분석한 틀(js/order.js 양식분석) — docs_발주양식/{거래처}. 원본은 서버가 거래처/대표양식/ 에(자물쇠 올리기와 같음).
   발주함·입력값 = docs_발주함/{차수 id}. 읽기는 열 때 문서 둘(양식은 창이 열린 동안 한 번), 쓰기는 고친 뒤 1.5초에 한 번.
   완성 파일 내보내기·전송은 아직 없습니다 — order.js 발주서값 이 값을 자리(r·c)와 함께 돌려주니 거기에 붙이면 됩니다. */
let 발주 = null;            // { id, vendor, batch, 제목, 제품들, 판, 양식, 탭, 찾기, 왜, 파일말 … }
const 양식들 = new Map();   // 거래처 → { 틀, 모양, file, path } — 창이 열린 동안 한 번
const 데모함 = new Map();
const 발주되나 = (v) => 발주거래처.includes(v) || state.demo;
const 거래처차수들 = (vendor) => state.batches.filter((b) => b.vendor === vendor)
  .map((b) => ({ ...b, 확정: state.overlay[b.id]?.confirmedOrder ?? null }));
const 오늘글 = () => { const d = new Date(); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
const 발주열림 = () => 발주 && !$('#diffView').hidden && $('#diffBody [data-orderform]');
const 다시그림 = () => { if (발주열림()) 발주그리기(); };
const 흐림칸 = '<td class="num vv-blur" title="권한 있는 아이디만">000,000</td>';

async function 발주서열기(b) {
  const 틀 = b.새 ? 새차수틀() : b;
  if (!틀?.batch) return toast('차수 꼴 아님');
  const id = 틀.새 ? `${틀.vendor}::${틀.batch}` : 틀.id;
  const 나 = (발주 = { id, 원: b, 돈글: undefined, vendor: 틀.vendor, batch: 틀.batch, 제목: 차수이름(틀), 제품들: 발주이력(거래처차수들(틀.vendor)),
    판: { 줄: [], 머리: {}, 아래: {} }, 양식: 양식들.get(틀.vendor) ?? null, 탭: '제품', 찾기: '', 왜: '', 파일말: '', 읽는중: !state.demo, 시계: 0, 저장수: 0 });
  발주그리기();
  if (!단품표 && !state.demo) 단품표읽기().then(다시그림);
  if (!단품연결 && !state.demo) 단품연결읽기().then(다시그림);
  if (가격허락 === null) 가격허락읽기().then(다시그림);
  if (state.demo) {
    if (데모함.has(id)) 나.판 = 데모함.get(id);
  } else {
    const [함, 양식] = await Promise.all([DB.발주함읽기(id), 나.양식 ? null : DB.발주양식읽기(나.vendor)]);
    if (발주 !== 나) return;
    나.읽는중 = false;
    나.돈글 = 함.돈글;
    if (함.ok && 함.값) 나.판 = { 줄: [], 머리: {}, 아래: {}, ...함.값 };
    if (!함.ok) 나.왜 = `발주함 못 읽음 · ${함.why}`;
    if (양식?.ok && 양식.값) {
      나.양식 = { 틀: 양식.값, 모양: 양식.모양 ?? null, file: 양식.doc.file ?? '', path: 양식.doc.path ?? '' };
      양식들.set(나.vendor, 나.양식);
    } else if (양식 && !양식.ok) 나.왜 = `양식 못 읽음 · ${양식.why}`;
  }
  나.판.줄 = 나.판.줄.filter((x) => !빈직접줄(x));
  나.탭 = !나.판.줄.length ? '제품' : 나.양식 ? '발주서' : '발주함';
  다시그림();
}

function 벤더단품(열쇠) {
  if (!단품표?.ok) return null;
  const 이은 = 단품연결?.링크?.get(열쇠);
  return 단품표.사전.get(열쇠) ?? (이은 ? 단품표.사전.get(코드열쇠(이은)) : null) ?? null;
}

function 제품탭() {
  const 담은 = new Set(발주.판.줄.map((x) => x.열쇠));
  if (!발주.제품들.length) return '<div class="dpr-none">발주한 제품 없음</div>';
  return `
    <input id="boQ" type="search" class="field dpr-q" placeholder="코드 · 이름 검색" value="${esc(발주.찾기)}" />
    <div class="dpr-scroll vv-x"><table class="dpr-t">
      <thead><tr><th></th><th class="dpr-k">CODE#</th><th>이름</th><th class="bo-nw">벤더피아</th><th>COLOR</th><th class="num">SIZE</th><th class="num">단가</th><th class="num">최근</th><th class="num">차수</th></tr></thead>
      <tbody>${발주.제품들.map((p) => {
        const vp = 벤더단품(p.열쇠);
        return `<tr data-q="${esc(밑줄보기(`${p.code} ${p.name} ${vp?.이름 ?? ''}`).toLowerCase())}">
          <td><button type="button" class="chip ${담은.has(p.열쇠) ? 'chip-on' : 'chip-off'}" data-boadd="${esc(p.열쇠)}">${담은.has(p.열쇠) ? '담김' : '담기'}</button></td>
          <td class="dpr-k">${보임(p.code)}</td>
          <td class="dpr-m">${보임(p.name)}</td>
          <td>${vp ? 단품단추(vp) : ''}</td>
          <td>${보임(p.color)}</td>
          <td class="num">${보임(p.size)}</td>
          ${가격허락 === true ? `<td class="num">${보임(p.price)}</td>` : p.price ? 흐림칸 : '<td></td>'}
          <td class="num">${esc(p.최근 ?? '')}</td>
          <td class="num">${p.차수수}</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
}

function 발주함탭() {
  const 줄들 = 발주.판.줄;
  const 추가 = '<div class="bo-add"><button type="button" id="boNew" class="chip chip-off">＋ 품목 추가</button></div>';
  if (!줄들.length) return `<div class="dpr-none">담은 제품 없음</div>${추가}`;
  const 직접칸 = (i, 갈래, 글, 말) => `<input class="bo-in bo-${갈래 === 'code' ? 'code' : 'name'}" data-bodirect="${i}:${갈래}" value="${esc(글 ?? '')}" placeholder="${말}" aria-label="${말}" />`;
  return `
    <div class="dpr-scroll vv-x"><table class="dpr-t">
      <thead><tr><th class="dpr-k">CODE#</th><th class="num">수량</th><th>이름</th><th class="num bo-nw">지난 수량</th><th></th></tr></thead>
      <tbody>${줄들.map((x, i) => `<tr>
        <td class="dpr-k">${x.직접 ? 직접칸(i, 'code', x.code, '코드') : 보임(x.code)}</td>
        <td class="num"><span class="bo-step">
          <button type="button" data-bostep="${i}:-1" aria-label="빼기">−</button>
          <input type="text" inputmode="numeric" data-boqty="${i}" value="${x.qty || ''}" aria-label="수량" />
          <button type="button" data-bostep="${i}:1" aria-label="더하기">＋</button>
        </span></td>
        <td class="dpr-m">${x.직접 ? 직접칸(i, 'name', x.name, '이름') : 보임(x.name)}</td>
        <td class="num">${x.옛수량 ?? ''}</td>
        <td><button type="button" class="chip chip-off" data-bodel="${i}">지우기</button></td>
      </tr>`).join('')}</tbody>
    </table></div>${추가}`;
}

function 발주표() {
  const { 틀 } = 발주.양식;
  const 줄들 = 발주.판.줄;
  const 칸들 = 틀.칸.filter((k) => !k.숨김 && k.역할 !== 'image');
  const 가격 = 가격칸키(틀);
  const 가림 = (k) => 가격허락 !== true && 가격.has(k.키);
  const 몸칸 = (k, x, i) => {
    const v = 줄값(k, x, i, 틀);
    if (가림(k)) return v.값 ? 흐림칸 : '<td></td>';
    if (v.계산) return `<td class="num" data-calc="${i}:${esc(k.키)}">${보임(v.값)}</td>`;
    const 수량 = k.역할 === 'qty';
    return `<td${k.역할 === 'code' ? ' class="dpr-k"' : ''}><input class="bo-in bo-${k.역할 || 'etc'}" ${수량 ? 'inputmode="numeric" ' : ''}data-bocell="${i}:${esc(k.키)}" value="${esc(밑줄보기(v.값))}" aria-label="${esc(칸이름(k, 틀))}" /></td>`;
  };
  const 합 = 발주합계(틀, 줄들);
  const 합칸 = (k, c) => (c === 0 && !합.칸[k.키] ? '<td>TOTAL</td>'
    : 가림(k) && 합.칸[k.키] ? 흐림칸 : `<td class="num" data-total="${esc(k.키)}">${esc(합.칸[k.키] ?? '')}</td>`);
  return `
    <div class="dpr-scroll vv-x"><table class="dpr-t bo-t">
      <thead><tr>${칸들.map((k) => `<th${k.역할 === 'code' ? ' class="dpr-k"' : ''}>${esc(칸이름(k, 틀))}</th>`).join('')}</tr></thead>
      <tbody>${줄들.map((x, i) => `<tr>${칸들.map((k) => 몸칸(k, x, i)).join('')}</tr>`).join('')}
        ${줄들.length ? `<tr class="dpr-f">${칸들.map(합칸).join('')}</tr>` : ''}
        ${합.비율줄.map((x) => `<tr class="dpr-f"><td colspan="${Math.max(1, 칸들.length - 1)}">${esc(x.라벨)}</td>${가격허락 === true ? `<td class="num">${esc(x.값)}</td>` : 흐림칸}</tr>`).join('')}
      </tbody>
    </table></div>`;
}

/* 양식 격자 — 올린 엑셀과 같은 칸·같은 서식(js/sheet.js 모양). 입력은 머리칸·품목 줄·아래 글뿐, 나머지는 글자입니다.
   입력 칸을 <input> 으로 안 쓰는 까닭: 줄바꿈·가운데 맞춤·세로 맞춤이 칸 서식 그대로 나오게 하려고요. 글자 칸과 모양이 같습니다. */
const 돈글꼴 = /[¥￥$€£]\s*\d|\b(CNY|USD|RMB)\s*\d/i;   // 숫자가 붙어야 돈입니다 — 「CNY Dollars」 같은 글은 안 가립니다
const 입력칸 = (글, 속성, 서식글, 흐림말 = '') => `<div class="sf-in${/white-space:pre-wrap/.test(서식글) ? ' sf-w' : ''}" contenteditable="plaintext-only" spellcheck="false" role="textbox" ${속성}${흐림말}>${esc(글)}</div>`;

function 격자칸글(칸, 서식글, 값) {
  if (칸.런 && 값 === 칸.t) return 칸.런.map(([글, s]) => `<span style="${esc(발주.양식.모양.서식[s] ?? '')}">${보임(글)}</span>`).join('');
  return 보임(값 ?? '');
}
/* 줄을 안 바꾸는 칸의 긴 글 — 엑셀처럼 옆 빈 칸으로 넘칩니다. 가운데·오른쪽 맞춤은 양쪽·왼쪽으로. */
const 넘침글 = (속, 서식글) => {
  if (/white-space:pre-wrap/.test(서식글)) return 속;
  const 쪽 = /text-align:(center|right)/.exec(서식글)?.[1];
  return 쪽 ? `<div class="sf-j sf-j-${쪽}"><span>${속}</span></div>` : 속;
};
const 칸그림 = (그림들, 모양) => (그림들 ?? []).map((g) => (모양.그림[g.id]
  ? `<img class="sf-g" alt="" src="${esc(모양.그림[g.id])}" style="left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px" />` : '')).join('');

function 양식격자() {
  const { 틀, 모양 } = 발주.양식;
  const 판 = 발주.판;
  const 줄들 = 판.줄;
  const 서식 = 모양.서식;
  const 가격 = 가격칸키(틀);
  const 칸표 = new Map(틀.칸.map((k) => [k.c, k]));
  const 흐림 = (s) => `<td class="sf-${s} vv-blur" title="권한 있는 아이디만">000,000</td>`;
  const 틀줄 = (i) => {
    const n = 모양.틀줄.length;
    if (n < 2) return 모양.틀줄[0];
    return i === 줄들.length - 1 ? 모양.틀줄[n - 1] : 모양.틀줄[Math.min(i, n - 2)];
  };
  const 넓이 = (칸) => `${칸.cs ? ` colspan="${칸.cs}"` : ''}${칸.rs ? ` rowspan="${칸.rs}"` : ''}`;
  const 품목칸 = (칸, x, i) => {
    const k = 칸표.get(칸.c);
    const 서식글 = 서식[칸.s] ?? '';
    const 빈 = `<td class="sf-${칸.s}"${넓이(칸)}></td>`;
    if (!k) return 빈;
    if (k.역할 === 'image') {
      const g = 모양.품목그림?.[x.열쇠];
      if (!g) return 빈;
      // 줄 높이가 양식 그 줄과 다를 수 있습니다 — 칸 안으로 줄여 옆 줄을 덮지 않게
      const 높 = 틀줄(i).h, 배 = Math.min(1, (높 - 4) / g.h);
      return `<td class="sf-${칸.s}"${넓이(칸)}>${칸그림([{ ...g, y: Math.min(g.y, Math.max(0, 높 - g.h * 배 - 2)), w: Math.round(g.w * 배), h: Math.round(g.h * 배) }], 모양)}</td>`;
    }
    const v = 줄값(k, x, i, 틀);
    if (가격허락 !== true && 가격.has(k.키)) return v.값 ? 흐림(칸.s) : 빈;
    if (v.계산) return `<td class="sf-${칸.s}"${넓이(칸)} data-calc="${i}:${esc(k.키)}">${보임(v.값)}</td>`;
    const 수량 = k.역할 === 'qty' ? ' inputmode="numeric"' : '';
    return `<td class="sf-${칸.s} sf-e"${넓이(칸)}>${입력칸(밑줄보기(v.값), `data-bocell="${i}:${esc(k.키)}"${수량} aria-label="${esc(칸이름(k, 틀))}"`, 서식글)}</td>`;
  };
  const 꼬리 = 꼬리값(모양, 틀, 줄들);
  const 아래값 = (줄, 칸) => {
    const 묶음 = 판.아래[`줄${줄.r}`];
    const 글칸들 = 줄.칸.filter((x) => x.a);
    return 판.아래[`줄${줄.r}:${칸.c}`] ?? (글칸들.length === 1 && 묶음 != null ? 묶음 : 칸.t);
  };
  const 고정칸 = (줄, 칸) => {
    const 서식글 = 서식[칸.s] ?? '';
    const 자리 = `${줄.r},${칸.c}`;
    const 그림 = 칸그림(칸.g, 모양);
    const 틀td = (속, 덧 = '') => `<td class="sf-${칸.s}${덧}"${넓이(칸)}>${속}${그림}</td>`;
    if (칸.k) {
      const k = 틀.머리칸.find((x) => x.키 === 칸.k);
      return 틀td(`${칸.앞 ? `<span>${esc(칸.앞)}</span>` : ''}${입력칸(판.머리[칸.k] ?? '', `data-bohead="${esc(칸.k)}" aria-label="${esc(k?.라벨 ?? '')}"`, 서식글, 칸.런 ? ` style="${esc(서식[칸.런[0][1]] ?? '')}"` : '')}`, ' sf-e');
    }
    if (자리 in 꼬리) {
      const 품 = 칸표.get(칸.c);
      if (가격허락 !== true && ((품 && 가격.has(품.키)) || 돈글꼴.test(칸.t ?? ''))) return 꼬리[자리] || 칸.t ? 흐림(칸.s) : 틀td('');
      return `<td class="sf-${칸.s}"${넓이(칸)} data-tail="${자리}">${보임(꼬리[자리])}${그림}</td>`;
    }
    if (칸.a) {
      const 값 = 아래값(줄, 칸);
      if (가격허락 !== true && 돈글꼴.test(값)) return 흐림(칸.s);
      return 틀td(입력칸(값, `data-botail="줄${줄.r}:${칸.c}" aria-label="아래 글"`, 서식글));
    }
    if (가격허락 !== true && 돈글꼴.test(칸.t ?? '')) return 흐림(칸.s);
    if (!칸.t && 줄.r === 틀.머리줄 && 칸표.has(칸.c)) return 틀td(넘침글(보임(칸이름(칸표.get(칸.c), 틀)), 서식글));
    return 틀td(칸.t ? 넘침글(격자칸글(칸, 서식글, 칸.t), 서식글) : '');
  };
  const 고정줄 = (줄) => `<tr style="height:${줄.h}px">${줄.칸.map((칸) => 고정칸(줄, 칸)).join('')}</tr>`;
  const 품목줄 = (x, i) => { const t = 틀줄(i); return `<tr style="height:${t.h}px">${t.칸.map((칸) => 품목칸(칸, x, i)).join('')}</tr>`; };
  const 빈줄 = () => { const t = 모양.틀줄[0]; return t ? `<tr style="height:${t.h}px">${t.칸.map((칸) => `<td class="sf-${칸.s}"${넓이(칸)}></td>`).join('')}</tr>` : ''; };
  const 앞 = 모양.줄.slice(0, 모양.끼움), 뒤 = 모양.줄.slice(모양.끼움);
  const 폭 = 모양.칸.reduce((a, k) => a + k.w, 0);
  return `<style>${서식.map((css, i) => `.sf .sf-${i}{${css}}`).join('')}</style>
    <div class="vv-x sf-box"><table class="sf" style="zoom:${모양.배율};width:${폭}px">
      <colgroup>${모양.칸.map((k) => `<col style="width:${k.w}px" />`).join('')}</colgroup>
      <tbody>${앞.map(고정줄).join('')}${줄들.length ? 줄들.map(품목줄).join('') : 빈줄()}${뒤.map(고정줄).join('')}</tbody>
    </table></div>`;
}

const 판없음글 = () => (발주.판.줄.length ? '' : '<div class="dpr-sn">담은 제품 없음</div>');

function 발주서탭() {
  const 왜 = 발주.양식왜 ? `<div class="dpr-sn">${esc(발주.양식왜)}</div>` : '';
  const 표있나 = !!최근발주표(거래처차수들(발주.vendor));
  const 양식 = 발주.양식;
  if (!양식) return `${왜}
    <div class="dpr-none mb-3">대표양식 없음</div>
    <button type="button" id="boUp" class="btn btn-primary w-full min-h-[44px]">대표양식 올리기</button>
    ${표있나 ? '<button type="button" id="boRecent" class="btn btn-ghost w-full min-h-[44px] mt-2">최근 발주서 칸으로</button>' : ''}`;
  const { 틀 } = 양식;
  for (const k of 틀.머리칸) 발주.판.머리[k.키] ??= 머리기본값(k, { 차수: 발주.batch, 오늘: 오늘글() });
  if (양식.모양) return `${왜}
    <div class="bo-meta"><span class="dpr-sn bo-file">${esc([양식.file, 양식.path ? '' : 발주.파일말].filter(Boolean).join(' · '))}</span>
      ${양식.모양.서식있음 ? '' : '<span class="dpr-sn bo-file">서식 없음 · xlsx 로 저장해 올리기</span>'}
      <button type="button" id="boUp" class="chip chip-off">양식 바꾸기</button></div>
    ${판없음글()}
    ${양식격자()}`;
  const 판 = 발주.판;
  const 머리 = (k) => {
    const v = 판.머리[k.키] ?? '';
    const 긴 = /\n/.test(v) || v.length > 60;
    return `<label class="block${긴 ? ' col-span-2' : ''}">
      <span class="text-[11px] font-bold text-faint tracking-wide">${esc(k.라벨)}</span>
      ${긴 ? `<textarea rows="4" class="field mt-1 resize-y" data-bohead="${esc(k.키)}">${esc(v)}</textarea>`
           : `<input class="field mt-1" data-bohead="${esc(k.키)}" value="${esc(v)}" placeholder="${esc(k.값 ?? '')}" />`}
    </label>`;
  };
  const 아래줄 = (x) => {
    const 값 = 판.아래[x.키] ?? x.글;
    return 가격허락 !== true && 돈글꼴.test(값) ? `<div class="bo-fix vv-blur">000,000</div>`
      : `<input class="bo-in bo-line" data-botail="${esc(x.키)}" value="${esc(값)}" aria-label="아래 글" />`;
  };
  return `${왜}
    <div class="bo-meta"><span class="dpr-sn bo-file">${esc([양식.file, 양식.path ? '' : 발주.파일말].filter(Boolean).join(' · '))}</span>
      <button type="button" id="boUp" class="chip chip-off">양식 바꾸기</button></div>
    <div class="dpr-sn">양식 모양 없음 · 엑셀 원본 올리기</div>
    ${틀.제목 ? `<div class="bo-title">${esc(틀.제목)}</div>` : ''}
    ${틀.고정.map((x) => `<div class="bo-fix">${esc(x.글)}</div>`).join('')}
    ${틀.머리칸.length ? `<div class="grid grid-cols-2 gap-3 my-4">${틀.머리칸.map(머리).join('')}</div>` : ''}
    ${판.줄.length ? 발주표() : '<div class="dpr-none">담은 제품 없음</div>'}
    ${틀.아래.length ? `
      <button type="button" class="dhh-old mt-3" data-botog aria-expanded="false">
        <span class="dhh-old-t">아래 글 (${틀.아래.length})</span><span class="dhh-old-ar">▾</span>
      </button>
      <div class="dhh-old-open">${틀.아래.map(아래줄).join('')}</div>` : ''}`;
}

function 발주그리기() {
  const 함 = 발주.판.줄.length;
  const 탭 = [['제품', `제품 선택 ${발주.제품들.length}`], ['발주함', `발주함 ${함}`], ['발주서', '발주서']];
  const 몸 = 발주.읽는중 ? '<div class="dpr-none">읽는 중</div>'
    : 발주.탭 === '제품' ? 제품탭() : 발주.탭 === '발주함' ? 발주함탭() : 발주서탭();
  $('#diffBody').innerHTML = `
    <div class="p-5">
      <div class="flex items-center justify-between gap-3 mb-4">
        <div class="min-w-0">
          <div class="text-[11px] font-bold text-faint tracking-wide">발주서 만들기</div>
          <div class="text-[16px] font-bold leading-tight break-words">${esc(발주.vendor)} ${esc(발주.제목)}</div>
        </div>
        <span id="boSave" class="text-[11px] font-bold text-faint ml-auto whitespace-nowrap">${esc(발주.저장글 ?? '')}</span>
        <button id="diffClose" class="btn btn-ghost shrink-0 min-h-[44px]">닫기</button>
      </div>
      <div class="dpr-pop" data-orderform>
        ${발주.왜 ? `<div class="dpr-sn">${esc(발주.왜)}</div>` : ''}
        ${단품표 && !단품표.ok ? `<div class="dpr-sn">벤더피아 ${esc(단품표.why)}</div>` : ''}
        ${가격허락 === false ? '<div class="dpr-sn"><span class="dpr-lock">가격 정보 · 권한 있는 아이디만</span></div>' : ''}
        <div class="dpr-tabs">${탭.map(([k, 글]) => `<button type="button" class="chip ${k === 발주.탭 ? 'chip-on' : 'chip-off'}" data-botab="${k}">${esc(글)}</button>`).join('')}</div>
        ${몸}
      </div>
    </div>`;
  $('#diffBody').style.maxWidth = '1120px';   // 표 칸이 많습니다. 닫으면 되돌립니다
  $('#diffView').hidden = false;
  document.documentElement.setAttribute('data-docsdiff', '1');
  격자맞춤();
  발주잇기();
  if (발주.찾기) 발주걸러보기();
}

/* 양식 격자는 엑셀에서 보던 배율로, 그래도 넓으면 판 폭에 맞춰 줄입니다(절반까지). 그 아래는 .vv-x 로 표 안에서 넘깁니다. */
function 격자맞춤() {
  const 표 = $('#diffBody .sf');
  if (!표) return;
  const 배율 = 발주.양식.모양.배율, 폭 = parseFloat(표.style.width);
  const 판폭 = 표.closest('.sf-box').clientWidth;
  표.style.zoom = Math.max(0.5, Math.min(배율, 판폭 / 폭));
}

function 발주걸러보기() {
  const q = 밑줄보기(발주.찾기).trim().toLowerCase();
  for (const tr of $('#diffBody').querySelectorAll('tr[data-q]')) tr.hidden = !!q && !tr.dataset.q.includes(q);
}

function 발주다시셈() {
  if (!발주.양식 || 발주.탭 !== '발주서') return;
  const { 틀 } = 발주.양식;
  const 줄들 = 발주.판.줄;
  const 몸 = $('#diffBody');
  for (const el of 몸.querySelectorAll('[data-calc]')) {
    const 자리 = el.dataset.calc.indexOf(':');
    const i = Number(el.dataset.calc.slice(0, 자리)), 키 = el.dataset.calc.slice(자리 + 1);
    const k = 틀.칸.find((x) => x.키 === 키);
    if (k && 줄들[i]) el.textContent = 밑줄보기(줄값(k, 줄들[i], i, 틀).값);
  }
  // 단가를 넣으면 재료를 몰라 비어 있던 금액 칸이 계산 칸이 됩니다(직접 추가한 줄)
  for (const el of 몸.querySelectorAll('[data-bocell]')) {
    const 자리 = el.dataset.bocell.indexOf(':');
    const i = Number(el.dataset.bocell.slice(0, 자리)), 키 = el.dataset.bocell.slice(자리 + 1);
    const k = 틀.칸.find((x) => x.키 === 키);
    const v = k && 줄들[i] && 줄값(k, 줄들[i], i, 틀);
    if (!v?.계산 || el === document.activeElement) continue;
    const 칸 = el.closest('td');
    칸.dataset.calc = el.dataset.bocell;
    칸.classList.remove('sf-e');
    칸.classList.toggle('num', !칸.className.includes('sf-'));
    칸.textContent = 밑줄보기(v.값);
  }
  const 합 = 발주합계(틀, 줄들);
  for (const el of 몸.querySelectorAll('[data-total]')) el.textContent = 합.칸[el.dataset.total] ?? '';
  if (발주.양식.모양) {
    const 꼬리 = 꼬리값(발주.양식.모양, 틀, 줄들);
    for (const el of 몸.querySelectorAll('[data-tail]')) el.textContent = 밑줄보기(꼬리[el.dataset.tail] ?? '');
  }
}

function 발주저장글(글) {
  발주.저장글 = 글;
  const el = $('#boSave');
  if (el) el.textContent = 글;
}
function 발주바뀜() {
  발주.바뀜 = true;
  발주저장글(state.demo ? '데모 · 저장 안 됨' : '저장 중');
  clearTimeout(발주.시계);
  const 나 = 발주;
  나.시계 = setTimeout(() => 발주저장(나), 1500);
}
async function 발주저장(나) {
  if (!나?.바뀜) return;
  나.바뀜 = false;
  clearTimeout(나.시계);
  if (state.demo) { 데모함.set(나.id, 나.판); return; }
  try {
    나.돈글 = await DB.발주함쓰기(나.id, 나.판, { vendor: 나.vendor, batch: 나.batch, n: 나.판.줄.length, by: state.user?.email ?? '' }, { 틀: 나.양식?.틀, 돈글: 나.돈글 });
    if (발주 === 나) 발주저장글(나.돈글 === undefined ? '저장됨 · 단가·아래 글은 승인된 로그인만' : '저장됨');
    if (++나.저장수 === 1) 기록('발주함 저장', 나.id, { 줄: 나.판.줄.length });
  } catch (e) {
    나.바뀜 = true;
    if (발주 === 나) 발주저장글(`저장 못 함 · ${e?.code || e?.message || ''}`);
  }
}

/* 눌러만 두고 안 적은 직접 줄을 걷습니다 — 발주서로 넘어가기 전·닫을 때. */
function 빈줄걷기(나) {
  const 남길 = 나.판.줄.filter((x) => !빈직접줄(x));
  if (남길.length === 나.판.줄.length) return;
  나.판.줄 = 남길;
  나.바뀜 = true;
}

function 발주잇기() {
  const 몸 = $('#diffBody');
  const 줄들 = 발주.판.줄;
  $('#diffClose').onclick = () => {
    const 나 = 발주;
    빈줄걷기(나);
    $('#diffView').hidden = true;
    $('#diffBody').style.maxWidth = '';
    document.documentElement.removeAttribute('data-docsdiff');
    발주 = null;
    발주저장(나).then(() => { if (나.저장수 > 1) 기록('발주함 저장', 나.id, { 줄: 나.판.줄.length }); });
  };
  for (const btn of 몸.querySelectorAll('[data-botab]')) btn.onclick = () => {
    빈줄걷기(발주);
    if (발주.바뀜) 발주바뀜();
    발주.탭 = btn.dataset.botab;
    발주그리기();
    $('#diffView').scrollTop = 0;
  };
  for (const btn of 몸.querySelectorAll('[data-vpk]')) btn.onclick = () => 단품창(btn.dataset.vpk);
  for (const btn of 몸.querySelectorAll('[data-boadd]')) btn.onclick = () => {
    const 열쇠 = btn.dataset.boadd;
    const i = 줄들.findIndex((x) => x.열쇠 === 열쇠);
    if (i >= 0) 줄들.splice(i, 1);
    else 줄들.push(담을줄(발주.제품들.find((p) => p.열쇠 === 열쇠)));
    btn.className = `chip ${i >= 0 ? 'chip-off' : 'chip-on'}`;
    btn.textContent = i >= 0 ? '담기' : '담김';
    몸.querySelector('[data-botab="발주함"]').textContent = `발주함 ${줄들.length}`;
    발주바뀜();
  };
  const q = $('#boQ');
  if (q) q.oninput = () => { 발주.찾기 = q.value; 발주걸러보기(); };
  for (const btn of 몸.querySelectorAll('[data-bostep]')) btn.onclick = () => {
    const [i, d] = btn.dataset.bostep.split(':').map(Number);
    줄들[i].qty = Math.max(0, (Number(줄들[i].qty) || 0) + d);
    몸.querySelector(`[data-boqty="${i}"]`).value = 줄들[i].qty || '';
    발주바뀜();
  };
  const 수량글 = (v) => Math.max(0, Math.floor(Number(String(v).replace(/[^\d.]/g, '')) || 0));
  for (const el of 몸.querySelectorAll('[data-boqty]')) el.oninput = () => { 줄들[Number(el.dataset.boqty)].qty = 수량글(el.value); 발주바뀜(); };
  const 새줄 = $('#boNew');
  if (새줄) 새줄.onclick = () => {
    줄들.push(직접줄());
    발주바뀜();
    발주그리기();
    몸.querySelector(`[data-bodirect="${줄들.length - 1}:code"]`)?.focus();
  };
  for (const el of 몸.querySelectorAll('[data-bodirect]')) el.oninput = () => {
    const [i, 갈래] = el.dataset.bodirect.split(':');
    직접줄쓰기(줄들[Number(i)], 갈래, el.value, 발주.양식?.틀);
    발주바뀜();
  };
  for (const btn of 몸.querySelectorAll('[data-bodel]')) btn.onclick = () => { 줄들.splice(Number(btn.dataset.bodel), 1); 발주바뀜(); 발주그리기(); };
  const 입력글 = (el) => el.value ?? el.textContent;
  for (const el of 몸.querySelectorAll('[data-bohead]')) el.oninput = () => { 발주.판.머리[el.dataset.bohead] = 입력글(el); 발주바뀜(); };
  for (const el of 몸.querySelectorAll('[data-botail]')) el.oninput = () => { 발주.판.아래[el.dataset.botail] = 입력글(el); 발주바뀜(); };
  // 줄을 안 바꾸는 칸은 Enter 로 글이 두 줄이 되지 않게 — 칸을 벗어납니다
  for (const el of 몸.querySelectorAll('.sf-in:not(.sf-w)')) el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
  for (const el of 몸.querySelectorAll('[data-bocell]')) el.oninput = () => {
    const 자리 = el.dataset.bocell.indexOf(':');
    const i = Number(el.dataset.bocell.slice(0, 자리)), 키 = el.dataset.bocell.slice(자리 + 1);
    const 주수량 = 발주.양식.틀.칸.find((k) => k.역할 === 'qty');
    const 직접갈래 = 줄들[i].직접 && ['code', 'name'].find((r) => 발주.양식.틀.칸.find((k) => k.역할 === r)?.키 === 키);
    if (키 === 주수량?.키) 줄들[i].qty = 수량글(입력글(el));
    else if (직접갈래) 직접줄쓰기(줄들[i], 직접갈래, 입력글(el), 발주.양식.틀);
    else 줄들[i].고침[키] = 입력글(el);
    발주다시셈();
    발주바뀜();
  };
  const 토글 = 몸.querySelector('[data-botog]');
  if (토글) 토글.onclick = () => {
    const 폄 = 토글.getAttribute('aria-expanded') !== 'true';
    토글.setAttribute('aria-expanded', String(폄));
    토글.querySelector('.dhh-old-ar').textContent = 폄 ? '▴' : '▾';
  };
  const 올림 = $('#boUp');
  if (올림) 올림.onclick = 양식고르기;
  const 최근 = $('#boRecent');
  if (최근) 최근.onclick = () => {
    const 틀 = 표로양식(최근발주표(거래처차수들(발주.vendor)));
    if (틀) 양식적용(틀, '최근 발주서'); else { 발주.양식왜 = '품목표 못 찾음'; 발주그리기(); }
  };
}

/* 양식을 고른 자리에서 바로 분석합니다(UrlFetch 없음). 틀은 Firestore, 원본은 서버가 거래처/대표양식/ 에.
   자물쇠가 꺼져 있어도 틀은 돕니다 — 그때는 원본만 안 남습니다. */
function 양식고르기() {
  const 고르개 = Object.assign(document.createElement('input'), { type: 'file', hidden: true, accept: '.xlsx,.xls,.xlsm,.csv,.pdf' });
  document.body.append(고르개);
  const 나 = 발주;
  고르개.onchange = async () => {
    const f = 고르개.files[0];
    고르개.remove();
    if (!f || 발주 !== 나) return;
    나.양식왜 = '';
    if (f.size > 서랍최대) { 나.양식왜 = 서랍탈.big; return 다시그림(); }
    let 틀 = null, 모양 = null;
    if (/\.pdf$/i.test(f.name)) {
      const t = 최근발주표(거래처차수들(나.vendor));
      if (!t) { 나.양식왜 = 'PDF 분석 안 됨 · 엑셀로'; return 다시그림(); }
      틀 = 표로양식(t);
    } else {
      try {
        const 알맹이 = await f.arrayBuffer();
        const wb = XLSX.read(알맹이, { type: 'array', cellStyles: true });
        const 시트들 = 워크북읽기(wb, XLSX);
        틀 = 양식분석(시트들);
        if (틀) 모양 = await 양식모양(알맹이, wb, 시트들.find((x) => x.name === 틀.시트), 틀, f.name);
      } catch (e) { console.warn('양식 못 읽음', e); }
    }
    if (!틀) { 나.양식왜 = '품목표 못 찾음'; return 다시그림(); }
    await 양식적용(틀, f.name, 모양);
    // 잔액서류 같은 것을 발주서 양식으로 올리면 그 자리에서 알립니다(11-07). 맞으면 대표양식 구성도 같이 — 두 번 안 올리게.
    구성뜨기(f).then((구성) => {
      const 맞는 = 구성어긋남(구성, 'order');
      if (맞는) { 나.파일말 = `${종말[맞는]} 구성`; 다시그림(); return; }
      if (!state.캐시.단서 || state.demo) 구성넣기(나.vendor, 'order', 구성);
    }).catch((e) => console.warn('구성 못 뜸', e?.message));
    if (state.demo) return;
    let b64;
    try { b64 = await 파일b64(f); } catch { return; }
    const r = await 견적묻기({ 일: '양식올리기', vendor: 나.vendor, name: f.name, mime: f.type, b64 }, 360_000);
    if (r?.ok) {
      나.양식.path = r.path;
      DB.발주양식쓰기(나.vendor, { path: r.path, driveId: r.driveId }).catch((e) => console.warn('양식 자리 못 씀', e?.message));
    } else 나.파일말 = r?.why === 'off' ? '원본 보관 꺼짐' : `원본 보관 못 함 · ${서랍탈[r?.why] ?? '실패'}`;
    다시그림();
  };
  고르개.click();
}

/* ExcelJS(860KB)는 양식을 올릴 때만 부릅니다. 못 부르거나 못 열면(.xls 도) SheetJS 만으로 — 칸·합침·크기는 맞고 서식이 없습니다. */
let 엑셀라이브러리 = null;
function 엑셀불러오기() {
  엑셀라이브러리 ??= new Promise((된, 안됨) => {
    if (window.ExcelJS) return 된(window.ExcelJS);
    const s = Object.assign(document.createElement('script'), { src: './js/vendor/exceljs.min.js', onload: () => 된(window.ExcelJS), onerror: () => { 엑셀라이브러리 = null; 안됨(new Error('ExcelJS')); } });
    document.head.append(s);
  });
  return 엑셀라이브러리;
}

/* 양식 그림 — 보이는 크기의 두 배로 줄입니다. 문서 한도 때문입니다. 못 그리는 꼴(emf 등)은 뺍니다. */
async function 그림줄이기(재료, 모양) {
  const 크기 = new Map();
  const 재기 = (g) => { const p = 크기.get(g.id) ?? { w: 0, h: 0 }; 크기.set(g.id, { w: Math.max(p.w, g.w), h: Math.max(p.h, g.h) }); };
  for (const 줄 of 모양.줄) for (const 칸 of 줄.칸) (칸.g ?? []).forEach(재기);
  Object.values(모양.품목그림 ?? {}).forEach(재기);
  await Promise.all(재료.map(async (x) => {
    try {
      const 비트 = await createImageBitmap(new Blob([x.바이트], { type: `image/${x.꼴 === 'jpg' ? 'jpeg' : x.꼴}` }));
      const 판 = 크기.get(x.id) ?? { w: 비트.width, h: 비트.height };
      const 배 = Math.min(1, 판.w * 2 / 비트.width, 판.h * 2 / 비트.height);
      const c = Object.assign(document.createElement('canvas'), { width: Math.ceil(비트.width * 배), height: Math.ceil(비트.height * 배) });
      c.getContext('2d').drawImage(비트, 0, 0, c.width, c.height);
      const 웹 = c.toDataURL('image/webp', 0.82);
      모양.그림[x.id] = 웹.startsWith('data:image/webp') ? 웹 : c.toDataURL('image/png');
    } catch (e) { console.warn('양식 그림 못 줄임', x.꼴, e?.message); }
  }));
}

async function 양식모양(알맹이, wb, 시트글, 틀, 이름) {
  let 표본 = null;
  if (/\.xls[xm]$/i.test(이름)) {
    try {
      const E = await 엑셀불러오기();
      const b = new E.Workbook();
      await b.xlsx.load(알맹이);
      표본 = 엑셀표본(b, 틀.시트, wb.Styles?.Fonts?.[0]);
    } catch (e) { console.warn('서식 못 읽음', e?.message); }
  }
  표본 ??= 시트표본(wb.Sheets[틀.시트], 시트글, XLSX);
  const { 모양, 그림재료 } = 모양읽기(표본, 틀, 시트글);
  await 그림줄이기(그림재료, 모양);
  return 모양;
}

async function 양식적용(틀, file, 모양 = null) {
  const 나 = 발주;
  나.양식 = { 틀, 모양, file, path: '' };
  양식들.set(나.vendor, 나.양식);
  나.탭 = '발주서';
  나.파일말 = '';
  다시그림();
  if (state.demo) return;
  try {
    await DB.발주양식쓰기(나.vendor, { 틀, 모양, file, path: '', by: state.user?.email ?? '' });
    기록('양식 올리기', 나.vendor, { file, 칸: 틀.칸.length, 줄: 틀.끝 - 틀.시작 });
  } catch (e) {
    나.양식왜 = `양식 저장 못 함 · ${e?.code || e?.message || ''}`;
    다시그림();
  }
}

/* ── 대표양식 (사장님 11-07) ─────────────────
   업체 서류를 정확히 알아보는 장치입니다 — 나중에 그 업체 발주서를 쓰거나 잔액서류 내용을 파악할 때 씁니다. 특이사항 칸은 지웠습니다(v0.121.0).
   「대표양식 올리기 저런 낱말 더하기가 아니라 실제 양식을 업로드 하면 분석해서 해당업체의 각 서류들이 어떻게 구성되어 있는지 정확히 파악하라는 말이야」
   거래처 판 「대표양식」 타일 → 이 팝업. 종류마다 파일을 올리면 브라우저가 끝까지 분석합니다(js/form.js, UrlFetch 없음).
   구성은 docs_config/서류단서 의 칸마다 `구성글`(JSON 글). 배열 안 배열을 피하려고 글로 둡니다. 사람이 칸 뜻을 고치면 그 값이 남습니다.
   그 거래처 서류의 종류 감지·품목·번호 읽기가 이 구성을 씁니다(구성일). 예전 낱말(칸.낱말)은 안 지웁니다 — 구성이 없는 거래처의 자리이음입니다.
   원본은 서버가 거래처/대표양식/ 에(자물쇠 올리기와 같음). 꺼져 있어도 분석은 돕니다. 발주서 엑셀은 발주서 만들기 양식과 같은 것입니다. */
let 단서창 = null;   // { vendor, 왜, 도는칸, 대기, 저장틀, 시트: { 칸: 시트 번호 } }
const 빈단서 = () => ({ 칸: {} });
const 단서열림 = () => 단서창 && !$('#diffView').hidden && $('#diffBody [data-dandan]');
const 단서판 = (vendor) => (state.단서[vendor] ??= 빈단서());
const 단서칸 = (vendor, key) => ((단서판(vendor).칸 ??= {})[key] ??= { 낱말: [] });
const 종말 = Object.fromEntries(단서종류.map((x) => [x.key, x.label.replace(/\s*\(.*$/, '')]));

const 구성풀이 = new Map();   // 구성글 → 구성 — applyParse 가 서류마다 부릅니다
function 구성풀기(글) {
  if (!글) return null;
  if (!구성풀이.has(글)) {
    let g = null;
    try { g = JSON.parse(글); } catch (e) { console.warn('구성 못 읽음', e?.message); }
    구성풀이.set(글, g);
  }
  return 구성풀이.get(글);
}
/** 그 거래처의 쓸 수 있는 구성 — { order, pi, cipl }. 스캔이라 시트가 없으면 뺍니다. */
function 구성들(vendor) {
  const 칸 = state.단서[vendor]?.칸 ?? {};
  const 답 = {};
  for (const { key } of 단서종류) { const g = 구성풀기(칸[key]?.구성글); if (g?.시트?.length) 답[key] = g; }
  return 답;
}
const 구성일 = {
  감지(f) {
    const 들 = 구성들(f.vendor);
    if (!Object.keys(들).length) return null;
    return (sniff) => 구성맞대기(sniff, 들, { 표들: f.cipl?.sheets ?? [], 말: 종말 });
  },
  보강(doc) {
    const 들 = 구성들(doc.vendor);
    return Object.keys(들).length ? 구성보강(doc, 들) : doc;
  },
};

window.docs단서말 = (vendor) => {
  const n = Object.values(state.단서[vendor]?.칸 ?? {}).filter((x) => x?.구성글).length;
  if (n) return `구성 ${n}/${단서종류.length}`;
  const 낱말 = Object.values(state.단서[vendor]?.칸 ?? {}).flatMap((x) => x.낱말 ?? []).length;
  return 낱말 ? `예전 단서 ${낱말}` : '없음';
};

async function 단서저장(vendor) {
  applyParse();
  if (state.demo) return;
  try { await DB.서류단서쓰기(vendor, 단서판(vendor)); }
  catch (e) {
    if (단서창?.vendor === vendor) { 단서창.왜 = `저장 못 함 · ${e?.code || e?.message || ''}`; 단서그리기(); }
  }
}

let PDF라이브러리 = null;
function PDF불러오기() {
  PDF라이브러리 ??= new Promise((된, 안됨) => {
    const 끝 = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = './js/vendor/pdf.worker.min.js'; 된(window.pdfjsLib); };
    if (window.pdfjsLib) return 끝();
    const s = Object.assign(document.createElement('script'), { src: './js/vendor/pdf.min.js', onload: 끝, onerror: () => { PDF라이브러리 = null; 안됨(new Error('pdf.js')); } });
    document.head.append(s);
  });
  return PDF라이브러리;
}

/** PDF 쪽마다 글자 조각과 자리 — 앞 6쪽. 표가 그 안에서 끝납니다(실물 최대 2쪽). */
async function PDF쪽들(알맹이) {
  const pdf = await (await PDF불러오기()).getDocument({ data: 알맹이 }).promise;
  const 쪽들 = [];
  for (let i = 1; i <= Math.min(6, pdf.numPages); i++) {
    const 쪽 = await pdf.getPage(i);
    const { items } = await 쪽.getTextContent();
    쪽들.push({ 넓이: 쪽.view[2], 높이: 쪽.view[3], 조각: items.map((t) => ({ x: t.transform[4], y: t.transform[5], w: t.width, 글: t.str })) });
  }
  return 쪽들;
}

/** 올린 파일 → 구성. 브라우저 안에서 끝납니다(UrlFetch 없음). */
async function 구성뜨기(f) {
  const 알맹이 = await f.arrayBuffer();
  if (/\.pdf$/i.test(f.name)) {
    const r = PDF시트(await PDF쪽들(알맹이));
    return r.스캔 ? { v: 1, 꼴: 'p', 파일: f.name, 스캔: true, 시트: [], 갈래: { key: '' } } : 구성분석(r.시트들, { 꼴: 'p', 파일: f.name });
  }
  const wb = XLSX.read(알맹이, { type: 'array', cellStyles: true });
  const 숨긴시트 = (wb.Workbook?.Sheets ?? []).filter((s) => s.Hidden).map((s) => s.name);
  return 구성분석(워크북읽기(wb, XLSX), { 파일: f.name, 숨긴시트 });
}

/** 구성을 그 칸에 담습니다. 낱말은 그대로 둡니다. */
async function 구성넣기(vendor, key, 구성, 그대로 = false) {
  const 칸 = 단서칸(vendor, key);
  Object.assign(칸, { 구성글: JSON.stringify(구성), file: 구성.파일, at: new Date().toISOString(), by: state.user?.email ?? '', 그대로 });
  delete 칸.글없음;
  await 단서저장(vendor);
  if (단서창?.vendor === vendor && 단서열림()) 단서그리기();
}

/** 분석이 끝난 파일을 넣습니다 — 발주서 엑셀은 발주서 만들기 양식도 됩니다. */
async function 구성확정(나, key, f, 구성, 그대로 = false) {
  나.대기 = null;
  나.도는칸 = key;
  단서그리기();
  if (key === 'order' && 구성.꼴 === 'x') await 발주틀저장(나.vendor, f);
  await 구성넣기(나.vendor, key, 구성, 그대로);
  기록('대표양식', 나.vendor, { 종류: key, file: f.name, 시트: 구성.시트.length });
  if (!state.demo) await 단서원본(나.vendor, key, f);
  나.도는칸 = '';
  if (단서창 === 나 && 단서열림()) 단서그리기();
}

function 단서올리기(key) {
  const 나 = 단서창;
  const 고르개 = Object.assign(document.createElement('input'), { type: 'file', hidden: true, accept: '.xlsx,.xls,.xlsm,.pdf' });
  document.body.append(고르개);
  고르개.onchange = async () => {
    const f = 고르개.files[0];
    고르개.remove();
    if (!f || 단서창 !== 나) return;
    나.왜 = '';
    나.대기 = null;
    if (f.size > 서랍최대) { 나.왜 = 서랍탈.big; return 단서그리기(); }
    나.도는칸 = key;
    단서그리기();
    let 구성;
    try { 구성 = await 구성뜨기(f); }
    catch (e) {
      console.warn('양식 못 읽음', e);
      나.도는칸 = '';
      나.왜 = '못 읽음';
      return 단서그리기();
    }
    나.도는칸 = '';
    if (단서창 !== 나) return;
    const 맞는 = 구성어긋남(구성, key);
    if (맞는) { 나.대기 = { key, 맞는, f, 구성 }; return 단서그리기(); }   // 넣기 전에 잡습니다
    await 구성확정(나, key, f, 구성);
  };
  고르개.click();
}

/* 발주서 엑셀은 발주서 만들기 양식도 됩니다 — 같은 대표양식을 두 번 올리지 않게. 품목표를 못 찾으면 구성만 남깁니다. */
async function 발주틀저장(vendor, f) {
  try {
    const 알맹이 = await f.arrayBuffer();
    const wb = XLSX.read(알맹이, { type: 'array', cellStyles: true });
    const 시트들 = 워크북읽기(wb, XLSX);
    const 틀 = 양식분석(시트들);
    if (!틀) return;
    const 모양 = await 양식모양(알맹이, wb, 시트들.find((x) => x.name === 틀.시트), 틀, f.name);
    양식들.set(vendor, { 틀, 모양, file: f.name, path: '' });
    if (!state.demo) await DB.발주양식쓰기(vendor, { 틀, 모양, file: f.name, path: '', by: state.user?.email ?? '' });
  } catch (e) { console.warn('발주 양식 못 씀', e?.message); }
}

async function 단서원본(vendor, key, f) {
  const 칸 = 단서칸(vendor, key);
  let b64;
  try { b64 = await 파일b64(f); } catch { return; }
  const r = await 견적묻기({ 일: '양식올리기', 종류: key, vendor, name: f.name, mime: f.type, b64 }, 360_000);
  if (r?.ok) {
    Object.assign(칸, { path: r.path, driveId: r.driveId, 원본말: '' });
    if (key === 'order' && 양식들.get(vendor)) {
      양식들.get(vendor).path = r.path;
      DB.발주양식쓰기(vendor, { path: r.path, driveId: r.driveId }).catch((e) => console.warn('양식 자리 못 씀', e?.message));
    }
  } else 칸.원본말 = r?.why === 'off' ? '원본 보관 꺼짐' : `원본 보관 못 함 · ${서랍탈[r?.why] ?? '실패'}`;
  await 단서저장(vendor);
}

/* 내용으로 가른 서류·못 가른 서류 — 왜 그 종류로 봤는지 봅니다. */
function 감지목록(vendor) {
  const 차수서류 = state.batches.filter((b) => b.vendor === vendor).flatMap((b) => (b.docs ?? []).map((d) => ({ ...d, 차수: b.batch })));
  const 다 = [...new Map([...차수서류, ...state.unassigned.filter((d) => d.vendor === vendor)].map((d) => [d.path, d])).values()];
  const 칸이름 = (k) => STAGE_BY_KEY[k]?.short ?? ASIDE.find((a) => a.key === k)?.label ?? k;
  return 다.filter((d) => d.감지 || (d.sniff && d.stageKey === 'etc'))
    .sort((a, b) => Number(!!b.감지) - Number(!!a.감지) || String(a.차수 ?? '').localeCompare(String(b.차수 ?? '')))
    .map((d) => `<tr><td>${esc(d.차수 ?? '—')}</td><td>${d.감지 ? esc(칸이름(d.stageKey)) : '미분류'}</td><td>${d.감지 ? esc(d.why.replace(/^내용 · /, '')) : d.sniff.text ? '안 맞음' : '글자 없음'}</td><td>${보임(d.display ?? d.name)}</td></tr>`);
}

const 흐림값 = '<span class="vv-blur">000,000</span>';
const 뜻고르개 = (값, 자리, 표) => `<select class="dan-pick" ${자리} aria-label="칸 뜻">${표.map(([k, 말]) => `<option value="${k}" ${k === 값 ? 'selected' : ''}>${esc(말)}</option>`).join('')}</select>`;
const 칸뜻목록 = 뜻차례.map((k) => [k, 뜻말[k]]);
const 머리뜻목록 = Object.entries(머리뜻말);

/* 시트 하나의 구성을 표로 — 고칠 수 있는 칸은 고칠칸=칸 key. 샘플의 돈은 가격 허락을 따릅니다. */
function 시트구성표(시트, s번, 고칠칸) {
  const 가림 = 구성가림(시트);
  const 돈 = (v) => 가격허락 !== true && 돈글꼴.test(String(v ?? ''));
  const 값칸 = (v, 숨김) => (숨김 && v ? 흐림값 : 돈(v) ? 흐림값 : 보임(v ?? ''));
  const 줄 = [];
  if (시트.제목) 줄.push(`<div class="dan-note">제목 ${esc(시트.제목)}</div>`);
  if (시트.표) {
    const 표 = 시트.표;
    const 숨긴칸 = 표.칸.filter((k) => k.숨김);
    const 보인칸 = 표.칸.filter((k) => !k.숨김);
    const 검 = 표.검산.map((x) => `<span class="dan-tag${x.맞음 === x.전체 ? '' : ' dan-bad'}">${esc(x.이름)} ${x.맞음}/${x.전체}</span>`).join('');
    const 뜻칸 = (k) => (고칠칸 ? 뜻고르개(k.뜻 ?? '', `data-gu="${고칠칸}:${s번}:${k.c}"`, 칸뜻목록) : esc(뜻말[k.뜻 ?? ''] ?? ''));
    줄.push(`<div class="dan-sum"><span class="dan-tag">표 ${esc(열글(표.칸[0]?.c ?? 0))}${표.머리 + 1}</span><span class="dan-tag">품목 ${표.품목}줄</span><span class="dan-tag">칸 ${보인칸.length}</span>${숨긴칸.length ? `<span class="dan-tag">숨긴 칸 ${숨긴칸.length}</span>` : ''}${검}</div>`);
    줄.push(`<div class="vv-x"><table class="dpr-t"><thead><tr><th>열</th><th>제목</th><th>뜻</th><th>예</th></tr></thead><tbody>${보인칸.map((k) => {
      const 샘플 = k.샘플 ?? [];
      const 값 = 샘플.length ? 샘플.map((v) => 값칸(v, 가격허락 !== true && 가림.has(k.c))).join(' · ') : '';
      return `<tr><td>${esc(k.열)}</td><td>${k.라벨 ? 보임(k.라벨) : '<span class="dan-none">제목 없음</span>'}</td><td>${뜻칸(k)}${k.출처 === '값' || k.출처 === '셈' ? `<span class="dan-src">${esc(k.출처)}</span>` : ''}</td><td class="dpr-m">${값}</td></tr>`;
    }).join('')}</tbody></table></div>`);
    if (숨긴칸.length) 줄.push(`<div class="dan-note">숨긴 칸 ${숨긴칸.map((k) => `${esc(k.열)}${k.라벨 ? ` ${esc(k.라벨)}` : ''}`).join(' · ')}</div>`);
  } else 줄.push('<div class="dan-note">품목표 없음</div>');
  if (시트.머리칸?.length) {
    const 뜻칸 = (k, i) => (고칠칸 ? 뜻고르개(k.뜻 ?? '', `data-gh="${고칠칸}:${s번}:${i}"`, 머리뜻목록) : esc(머리뜻말[k.뜻 ?? ''] ?? ''));
    줄.push(`<div class="dpr-sn">머리칸</div><div class="vv-x"><table class="dpr-t"><thead><tr><th>자리</th><th>이름</th><th>뜻</th><th>예</th></tr></thead><tbody>${시트.머리칸.map((k, i) =>
      `<tr><td>${esc(k.자리)}</td><td>${보임(k.라벨)}</td><td>${뜻칸(k, i)}</td><td class="dpr-m">${값칸(k.값)}</td></tr>`).join('')}</tbody></table></div>`);
  }
  const 뒤 = [...(시트.표?.합계 ?? []), ...(시트.아래 ?? [])];
  if (뒤.length) 줄.push(`<div class="dpr-sn">합계·부속 ${뒤.length}</div><div class="dan-rows">${뒤.map((v) => `<div>${돈(v) ? 흐림값 : 보임(v)}</div>`).join('')}</div>`);
  return 줄.join('');
}

/* 구성 하나 — 시트 칩 + 고른 시트. */
function 구성본(나, key, 구성, 고칠칸) {
  if (구성.스캔) return '<div class="dan-warn"><b>스캔이라 구조 분석 못 함</b></div>';
  const 시트들 = 구성.시트 ?? [];
  if (!시트들.length) return '<div class="dan-note">시트 없음</div>';
  const 고른 = Math.min(나.시트[key] ?? Math.max(0, 시트들.findIndex((s) => s.표)), 시트들.length - 1);
  const 칩 = 시트들.length > 1 ? `<div class="dpr-tabs dan-tabs">${시트들.map((s, i) => `<button type="button" class="chip ${i === 고른 ? 'chip-on' : 'chip-off'}" data-gs="${key}:${i}">${esc(s.이름 || `시트 ${i + 1}`)}</button>`).join('')}</div>` : '';
  const 숨긴 = 구성.숨긴시트?.length ? `<div class="dan-note">숨긴 시트 ${esc(구성.숨긴시트.join(' · '))}</div>` : '';
  const 쓰임 = state.batches.filter((b) => b.vendor === 나.vendor).flatMap((b) => b.docs ?? []).filter((d) => d.stageKey === key && d.cipl?.구성품목).length;
  return `${칩}${숨긴}${구성.꼴 === 'p' ? '<div class="dan-note">PDF · 글자 자리로 읽음</div>' : ''}${쓰임 ? `<div class="dan-note">구성으로 품목 읽음 ${쓰임}건</div>` : ''}${시트구성표(시트들[고른], 고른, 고칠칸)}`;
}

function 단서그리기() {
  const 나 = 단서창;
  const 판 = 단서판(나.vendor);
  const 칸글 = 단서종류.map((종) => {
    const 칸 = 판.칸?.[종.key] ?? {};
    const 구성 = 구성풀기(칸.구성글);
    const 저장틀 = 종.key === 'order' && !구성 ? 나.저장틀 : null;
    const 보일 = 구성 ?? 저장틀;
    const 도는 = 나.도는칸 === 종.key;
    const 대기 = 나.대기?.key === 종.key ? 나.대기 : null;
    const 틀어긋남 = 저장틀 ? 구성어긋남(저장틀, 'order') : '';
    const 넣은어긋남 = 구성 && !칸.그대로 ? 구성어긋남(구성, 종.key) : '';
    const 경고 = 대기
      ? `<div class="dan-warn"><b>${esc(종말[대기.맞는])} 구성</b><span>${esc((대기.구성.갈래.까닭 ?? []).join(' · '))}</span>
          <div class="dan-go"><button type="button" class="chip chip-on" data-dango="${대기.맞는}">${esc(종말[대기.맞는])} 칸으로</button>
          <button type="button" class="chip chip-off" data-dango="${종.key}">그대로 ${esc(종말[종.key])}</button>
          <button type="button" class="chip chip-off" data-dango="">취소</button></div></div>` : '';
    const 저장경고 = 틀어긋남 ? `<div class="dan-warn"><b>${esc(종말[틀어긋남])} 구성</b><span>저장된 발주서 양식 어긋남</span>
        ${틀어긋남 && !구성풀기(판.칸?.[틀어긋남]?.구성글) ? `<div class="dan-go"><button type="button" class="chip chip-on" data-danmove="${틀어긋남}">${esc(종말[틀어긋남])} 칸으로</button></div>` : ''}</div>` : '';
    const 넣은경고 = 넣은어긋남 ? `<div class="dan-warn"><b>${esc(종말[넣은어긋남])} 구성</b><span>${esc((구성.갈래.까닭 ?? []).join(' · '))}</span></div>` : '';
    const 낱말수 = (칸.낱말 ?? []).length;
    return `<section class="dan-box">
      <div class="dan-top"><b>${esc(종.label)}</b>
        <span class="dan-file">${esc(칸.file ?? 저장틀?.파일 ?? '없음')}</span>
        <button type="button" class="chip chip-off dan-up" data-danup="${종.key}" ${나.도는칸 ? 'disabled' : ''}>${도는 ? '분석 중' : 보일 ? '바꾸기' : '올리기'}</button></div>
      ${칸.원본말 ? `<div class="dan-note">${esc(칸.원본말)}</div>` : ''}
      ${!구성 && 낱말수 ? `<div class="dan-note">예전 단서 ${낱말수}</div>` : ''}
      ${경고}${저장경고}${넣은경고}
      ${대기 ? 구성본(나, 종.key, 대기.구성, '') : 보일 ? 구성본(나, 종.key, 보일, 구성 ? 종.key : '') : ''}
    </section>`;
  }).join('');
  const 줄들 = 감지목록(나.vendor);
  견적팝업('대표양식', 나.vendor, `<div data-dandan>
    ${나.왜 ? `<div class="dpr-sn">${esc(나.왜)}</div>` : ''}
    <div class="dpr-sn">대표양식</div>
    ${칸글}
    <div class="dpr-sn">내용으로 본 서류 ${줄들.length}</div>
    ${줄들.length ? `<div class="vv-x"><table class="dpr-t"><thead><tr><th>차수</th><th>종류</th><th>까닭</th><th>파일</th></tr></thead><tbody>${줄들.join('')}</tbody></table></div>` : '<div class="dpr-none">없음</div>'}
  </div>`);
  const 몸 = $('#diffBody');
  for (const b of 몸.querySelectorAll('[data-danup]')) b.onclick = () => 단서올리기(b.dataset.danup);
  for (const b of 몸.querySelectorAll('[data-gs]')) b.onclick = () => {
    const [k, i] = b.dataset.gs.split(':');
    나.시트[k] = Number(i);
    단서그리기();
  };
  for (const b of 몸.querySelectorAll('[data-dango]')) b.onclick = () => {
    const 대기 = 나.대기;
    const 칸 = b.dataset.dango;
    if (!대기) return;
    if (!칸) { 나.대기 = null; return 단서그리기(); }
    구성확정(나, 칸, 대기.f, 대기.구성, 칸 !== 대기.맞는);
  };
  for (const b of 몸.querySelectorAll('[data-danmove]')) b.onclick = () => {
    구성넣기(나.vendor, b.dataset.danmove, 나.저장틀);
    기록('대표양식 옮김', 나.vendor, { 종류: b.dataset.danmove, file: 나.저장틀.파일 });
  };
  // 사람이 칸 뜻을 고치면 곧장 저장 — 구성을 쓰는 곳이 다시 읽습니다.
  const 고쳐쓰기 = (key, 고침) => {
    const 구성 = 구성풀기(단서칸(나.vendor, key).구성글);
    if (!구성) return;
    고침(구성);
    구성넣기(나.vendor, key, 구성, !!단서칸(나.vendor, key).그대로);
  };
  for (const s of 몸.querySelectorAll('[data-gu]')) s.onchange = () => {
    const [key, 번, c] = s.dataset.gu.split(':');
    고쳐쓰기(key, (구성) => {
      const 칸 = 구성.시트[Number(번)].표.칸.find((k) => k.c === Number(c));
      Object.assign(칸, { 뜻: s.value, 출처: '사람' });
    });
  };
  for (const s of 몸.querySelectorAll('[data-gh]')) s.onchange = () => {
    const [key, 번, i] = s.dataset.gh.split(':');
    고쳐쓰기(key, (구성) => { 구성.시트[Number(번)].머리칸[Number(i)].뜻 = s.value; });
  };
}

/* 발주서 양식이 이미 있으면 틀로 구성을 보여 줍니다. 읽기는 처음 열 때만(양식 문서 1~). 어긋났으면 화면이 알립니다 — 저장본은 안 고칩니다. */
window.docs대표양식 = async (vendor) => {
  const 나 = (단서창 = { vendor, 왜: '', 도는칸: '', 대기: null, 저장틀: null, 시트: {} });
  단서그리기();
  if (가격허락 === null) 가격허락읽기().then(() => { if (단서창 === 나 && 단서열림()) 단서그리기(); });
  if (구성풀기(단서판(vendor).칸?.order?.구성글)) return;
  const 있는 = 양식들.get(vendor);
  const r = 있는 || state.demo ? null : await DB.발주양식읽기(vendor);
  if (r?.ok && r.값) 양식들.set(vendor, { 틀: r.값, 모양: r.모양 ?? null, file: r.doc.file ?? '', path: r.doc.path ?? '' });
  const 양식 = 양식들.get(vendor);
  if (!양식?.틀 || 단서창 !== 나) return;
  나.저장틀 = 틀구성(양식.틀, 양식.file);
  if (단서열림()) 단서그리기();
};

/* 화면에서 한 번 더 거릅니다.
   거르는 규칙은 js/parse.js 의 readItems 가 이미 갖고 있지만, **이미 올라가 있는 자료**에는
   묵은 글귀(주소·은행)가 그대로 남아 있습니다. 서버를 다시 밀어 읽히기 전까지는
   그것이 화면에 뜹니다. 그래서 그릴 때 같은 자로 한 번 더 겁니다.
   같은 자(제품줄인가·글귀_)를 씁니다 — 두 벌로 만들지 않습니다. */
function 제품줄만(items) {
  return (items ?? [])
    .filter((x) => 제품줄인가(String(x?.code ?? '').trim()))
    .map((x) => (글귀_.test(String(x.name ?? '')) ? { ...x, name: '' } : x));
}

/* 모아 둔 날것 꼴 가운데 **많이 쓰인 꼴**을 머리에 세웁니다.
   수가 같으면 먼저 본 꼴입니다. 지어낸 꼴이 아니라 서류에 적힌 꼴 가운데 하나입니다. */
function 머리꼴(셈) {
  return [...셈.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/* ── 단품관리 ─────────────────────────────────────────────
   한 거래처의 차수마다, 그 차수에 온 잔액서류(CI&PL)의 코드와 상품명을 모읍니다.
   ⚠ 코드를 여기서 새로 뽑지 않습니다. 잔액서류에서 읽어 둔 cipl.items 를 그대로 씁니다.
     코드열·상품명 칸이 무엇인지는 js/parse.js 의 readItems 가 정합니다.
   ⚠ 상품명을 못 찾은 코드는 이름을 비워 둡니다. 지어내지 않습니다.
   ⚠ 잔액서류가 아직 안 온 차수도 빈 채로 그대로 돌려줍니다 — 빠뜨리지 않습니다. */
window.docs단품 = (vendor) => {
  if (!vendor) return { codes: [], 차수수: 0 };
  const 칸 = new Map();                         // 코드열쇠 → {꼴, name, 차수들[]}
  const 센차수 = new Set();
  for (const b of state.batches) {
    if ((b.vendor || '(루트)') !== vendor) continue;
    const 서류 = (b.docs ?? []).filter((d) => d.stageKey === 'cipl');
    if (!서류.length) continue;                 // 잔액서류 없는 차수는 안 보입니다
    const 차수 = b.batch ?? '차수 미정';
    for (const d of 서류) {
      for (const it of 제품줄만(d.cipl?.items)) {
        const code = String(it.code ?? '').trim();
        if (!code) continue;
        센차수.add(차수);
        /* 밑줄 꼴만 다른 코드는 **한 제품**입니다 — 열쇠로 묶습니다.
           보이는 코드는 날것입니다. 모은 꼴 가운데 많이 쓰인 것을 머리에 세웁니다. */
        const 열쇠 = 코드열쇠(code);
        if (!칸.has(열쇠)) 칸.set(열쇠, { 꼴: new Map(), name: String(it.name ?? '').trim(), 차수들: [] });
        const 것 = 칸.get(열쇠);
        것.꼴.set(code, (것.꼴.get(code) ?? 0) + 1);
        if (!것.name && it.name) 것.name = String(it.name).trim();
        // 한 차수에 같은 코드가 두 서류(원본·수정본)에 있으면 뒤엣것만 둡니다.
        const 자리 = 것.차수들.findIndex((x) => x.batch === 차수);
        const 줄 = {
          batch: 차수,
          출처: d.path,
          model: String(it.name ?? '').trim() || null,
          color: (it.colors ?? []).join(' · ') || null,
          qty: it.qty ?? null,
          fob: it.price ?? null,
          size: it.size ?? null,
          perCtn: it.perCtn ?? null,
          cbm: it.cbm ?? null,
          pno: it.pno ?? null,
        };
        /* ⚠ **한 서류 안에서** 밑줄 꼴만 다른 두 줄이 온 것이면 더합니다 — 뒤엣것으로 덮지 않습니다.
             덮는 규칙은 원본·수정본 **두 서류**를 위한 것입니다. 같은 서류면 둘 다 진짜 수량입니다.
             (서버가 다시 읽으면 readItems 가 이미 더해 올립니다. 이것은 묵은 자료를 위한 받침입니다) */
        if (자리 >= 0 && 것.차수들[자리].출처 === d.path) {
          const 앞 = 것.차수들[자리];
          앞.qty = (앞.qty ?? 0) + (줄.qty ?? 0);
          if (줄.color && 앞.color !== 줄.color) 앞.color = [앞.color, 줄.color].filter(Boolean).join(' · ');
          if (앞.fob !== 줄.fob) 앞.fob = null;
          if (앞.size !== 줄.size) 앞.size = null;
          if (앞.perCtn !== 줄.perCtn) 앞.perCtn = null;
          if (줄.cbm != null) 앞.cbm = (앞.cbm ?? 0) + 줄.cbm;
          if (앞.pno !== 줄.pno) 앞.pno = null;
        } else if (자리 >= 0) 것.차수들[자리] = 줄;
        else 것.차수들.push(줄);
      }
    }
  }
  const 사전 = 벤더피아?.ok ? 벤더피아.사전 : null;
  // 코드가 안 맞으면 이어 둔 연결(v0.104.0)로 — 사전과 같은 열쇠로 찾습니다.
  const 이은열쇠 = (열쇠) => (사전?.has(열쇠) ? 열쇠 : 단품연결?.링크?.get(열쇠) ? 코드열쇠(단품연결.링크.get(열쇠)) : 열쇠);
  const codes = [...칸.entries()]
    .map(([열쇠, x]) => ({
      code: 머리꼴(x.꼴),
      name: x.name,
      // 밑줄 꼴만 달라 합쳐진 것이면 모은 꼴을 둡니다. 안 합쳐졌으면 null 입니다.
      밑줄꼴: x.꼴.size > 1 ? [...x.꼴.keys()] : null,
      // 벤더피아에서 찾은 단품명. 못 찾으면 비워 둡니다 — 지어내지 않습니다.
      // 저쪽 사전도 같은 열쇠로 지어져 있습니다(js/match.js 벤더피아사전).
      vp: 사전?.get(이은열쇠(열쇠)) ?? '',
      vpq: 벤더피아?.ok ? 벤더피아.양품.get(이은열쇠(열쇠)) : undefined,   // 양품수 — 재고조회에 없으면 undefined
      차수들: x.차수들.sort((a, z) => String(z.batch).localeCompare(String(a.batch))),
    }))
    .sort((a, z) => a.code.localeCompare(z.code));
  return { codes, 차수수: 센차수.size, 맞음: codes.filter((x) => x.vp).length,
           밑줄묶음: codes.filter((x) => x.밑줄꼴).length };
};

/* ── 단품 하나가 차수마다 몇 개인가 ────────────────────
   사장님 10-16 — 「잔액서류 올라오기전 **발주수량(입고전)** · 잔액서류가 있는 차수는 **상차수량**」
   벤더피아가 「수입내역보기」 에서 읽어 갈 것입니다. 저쪽은 **읽기만** 합니다.

   ⚠⚠ **수량만 내줍니다. 금액은 한 글자도 안 내줍니다.**
      FOB·단가·금액은 벤더피아 쪽에서 가립니다 — 여기서 흘리면 그 가림이 뚫립니다.
   ⚠ 사람 이름·전화·주소는 애초에 담지도 않습니다.
   ⚠ 어디서 온 수량인지(`어디`)를 같이 적습니다. 「상차수량」 을 「발주수량」 으로 읽으면 안 됩니다. */
window.docs단품수량 = (vendor, code) => {
  if (!vendor || !code) return { code: code ?? null, 차수들: [] };
  // 어느 서류를 몇 판 세는지는 js/match.js 의 차수수량 한 자리가 정합니다 — 잔액서류, 없으면 발주서 한 판.
  const 차수들 = state.batches
    .filter((b) => (b.vendor || '(루트)') === vendor)
    .map((b) => 차수수량(b, code, state.overlay?.[b.id]?.confirmedOrder ?? null))
    .filter(Boolean);
  차수들.sort((a, z) => String(z.batch).localeCompare(String(a.batch)));
  return { code, 차수들 };
};

/* 단품관리를 열 때, 그 거래처의 차수별 수량을 **창고에 한 번 얹습니다.**
   벤더피아는 `vendorpia.com` 에서 돌아 우리 `window` 를 못 봅니다 — 창고로 건넵니다.
   ⚠ **수량만** 올립니다. 금액·규격은 담는 쪽(`docs단품수량`)에 칸 자체가 없습니다.
   ⚠ 바뀐 줄만 적습니다(`수량올리기` 가 한 번 읽어 견줍니다). 열 때마다 다 쓰면 한도가 닳습니다.
   ⚠ 데모에서는 안 씁니다. 못 써도 화면은 그대로 떠야 합니다 — 여기서 터지면 안 됩니다. */
const 수량올린것 = new Map();   // 열쇠 → 차수들 JSON — 창고와 같다고 아는 줄. 이것과 같으면 창고를 읽지도 않습니다
let 수량도는중 = null;           // 도는 중이면 또 부르지 않습니다 — 끝나고 한 번 더 봅니다
let 수량또 = false;

/* 줄 전체의 짧은 지문 — `docs_config/수량` 에 남겨 다음에 열 때 견줍니다. */
function 수량표(글) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < 글.length; i++) {
    const c = 글.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36) + ':' + 글.length;
}

/* 거래처 하나치 줄을 만듭니다. **수량만** 담깁니다 — 금액·규격은 담는 쪽에 칸이 없습니다. */
function 수량줄(vendor) {
  const { codes } = window.docs단품(vendor);
  return codes
    .map((c) => ({ vendor, code: c.code, 열쇠: 코드열쇠(c.code),
                   차수들: window.docs단품수량(vendor, c.code).차수들 }))
    .filter((r) => r.차수들.length);
}

/**
 * 차수별 수량을 창고에 얹습니다. 벤더피아가 거기서 읽어 갑니다
 * (집이 달라 저쪽이 우리 window 를 못 봅니다).
 *
 * ⚠⚠ **서류관리를 열기만 하면 올라갑니다.** 10-17 에 창고가 **0줄**이었습니다 —
 *    전에는 「거래처 → 단품관리」 를 눌러야만, 그것도 **그 거래처 하나만** 올라갔습니다.
 *    사장님이 거래처마다 세 번씩 누르셔야 했습니다. 그래서 `applyParse` 에 걸었습니다.
 * ⚠ 지문이 같으면 **창고를 읽지도 않습니다.** 매번 읽고 쓰면 무료 한도가 닳습니다.
 * ⚠ 못 올려도 화면은 그대로 떠야 합니다 — 여기서 터지면 안 됩니다.
 */
window.docs수량건네기 = async (vendor) => {
  if (state.demo || !state.user) return null;
  if (state.캐시.files || state.캐시.rules || state.캐시.단서 || state.캐시.overlay) return null;   // 서버 값을 보기 전엔 안 올립니다 — 곧 다시 불립니다
  if (수량도는중) { 수량또 = true; return 수량도는중; }   // 파일·규칙이 따로 와서 겹쳐 불립니다
  수량도는중 = 수량한번(vendor);
  try { return await 수량도는중; }
  finally {
    수량도는중 = null;
    if (수량또) { 수량또 = false; window.docs수량건네기().catch(() => {}); }   // 그사이 바뀐 것 — 전체로 한 번 더
  }
};

async function 수량한번(vendor) {
  try {
    const 거래처들 = vendor ? [vendor]
      : [...new Set(state.batches.map((b) => b.vendor || '(루트)'))];
    const rows = 거래처들.flatMap(수량줄);
    if (!rows.length) return null;
    const 열쇠 = (r) => DB.수량열쇠(r.vendor, r.열쇠);
    if (rows.every((r) => 수량올린것.get(열쇠(r)) === JSON.stringify(r.차수들)))
      return window.docs수량본것 ?? null;   // 바뀐 것이 없습니다
    // 전체일 때만 지문을 견줍니다 — 같으면 창고를 안 읽습니다
    const r = await DB.수량올리기(rows, vendor ? null : 수량표(JSON.stringify(rows)));
    if (r.ok) for (const x of rows) 수량올린것.set(열쇠(x), JSON.stringify(x.차수들));
    window.docs수량본것 = { 거래처: 거래처들.length, 줄: rows.length, ...r };
    return window.docs수량본것;
  } catch (e) {
    window.docs수량본것 = { ok: false, why: String(e?.message ?? e) };
    return window.docs수량본것;
  }
}

/* ── 벤더피아 단품명 ───────────────────────────────────
   단품관리를 열 때 **한 번만** 읽습니다. 코드마다 읽으면 문서마다 돈이 듭니다.
   ⚠ 내용보기 단품 단추와 **같은 목록**(`납품내역_단품목록`, 단품표읽기)을 씁니다 — 창이 열린 동안 둘이 합쳐 한 번.
     예전엔 `vp_상품목록` 을 읽었는데, 그건 10-03 엑셀로 한 번 올린 357줄(단품 213가지)뿐이고
     화베 규칙이 사장님 uid 만 들여보내 다른 계정이면 permission-denied 였습니다(v0.92.0, 11-02).
   ⚠ 못 읽어도 단품관리는 그대로 떠야 합니다 — 여기서 터지면 안 됩니다.
   읽은 결과는 화면이 그대로 적습니다(맞음 N / 전체 M). 숨기지 않습니다. */
let 벤더피아 = null;              // { ok, 사전: 코드열쇠 → 단품명, 단품수, why }

window.벤더피아읽기 = async () => {
  if (벤더피아) return 벤더피아;                  // 창이 열려 있는 동안 한 번
  const [t] = await Promise.all([단품표읽기(), 단품연결읽기()]);
  벤더피아 = t.ok
    ? { ok: true, 사전: new Map([...t.사전].map(([k, v]) => [k, v.이름 || v.코드])), 양품: new Map([...t.사전].map(([k, v]) => [k, v.양품])), 단품수: t.사전.size, 양품없음: t.양품없음 }
    : { ok: false, why: t.why };
  return 벤더피아;
};
window.벤더피아본것 = () => 벤더피아;

/** 메인 박스판에 서는 거래처 이름들 — 제품관리가 거래처마다 단품을 모을 때 씁니다. */
window.docs거래처들 = () => 거래처박스().map((v) => v.name);

window.docsCounts = () => ({
  boxes: 거래처박스().filter((v) => state.demo || 첫판거래처.includes(v.name)),
  has: state.files.length > 0,
  // 올린날이 아직 안 올라와 mtime 으로 갈음한 건수
  올린날갈음: state.files.filter((f) => !f.ctime && f.mtime).length,
});

/* ── 임시통합 — 벤더피아 구매발주목록 (v0.97.0, 11-02) ──────────────
   사장님 11-02 「메인페이지에 임시통합 박스를 만들어서 분석 서류의 구매사명 기준으로 박스만들어 주고
   해당박스클릭시 제헤우드 박스와 동일하게 작동하게 해줘 … 26년 차수별 발주 박스만들어줘
   이 자료는 실제 수입서류 없으니 해당 발주내용을 내용보기에 넣어 정리해줘 단품코드 벤더피아와 일치시 현재 논리에 따라 표기해주고」
   자료는 Firestore docs_임시발주(서버 sync.gs 임시발주_) — 공개 저장소·Pages 에는 안 둡니다.
   읽기: 임시통합을 열 때 `_목록` 한 번, 구매사명을 열 때 그 문서 한 번(창이 열린 동안). 데모는 DEMO.임시.
   차수는 parse.js 임시발주묶기 — PO번호 하나 = 차수 하나(사장님 11-02). 차수 하나 = 거래처 차수와 같은 summarize 꼴(발주서 칸에 그 PO 한 줄, 표는 cipl.sheets) —
   차수 목록·서랍·내용보기·벤더피아 맞대기를 그대로 씁니다. 드라이브 일(올리기·발주하기)은 폴더가 없어 안 뜹니다. */
let 임시목록 = null;                // Promise<{ ok, 사명들, why }>
const 임시문서 = new Map();          // 구매사명 id → Promise<{ ok, 값, why }>
const 데모임시 = () => state.데모임시;

window.docs임시목록 = () => (임시목록 ??= (async () => {
  const r = state.demo ? { ok: !!데모임시(), 값: 데모임시()?.목록 } : await DB.임시읽기('_목록');
  if (!r.ok) { 임시목록 = null; return { ok: false, why: r.why ?? '없음' }; }
  const 사명들 = (r.값.사명들 ?? []).map((m) => {
    return { id: m.id, name: m.name, 구분: m.구분 ?? [], 줄: m.줄 ?? 0, 차수: (m.po ?? []).length };   // PO 하나 = 차수 하나
  });
  return { ok: true, 사명들, at: r.값.at ?? '' };
})());
window.docs임시본것 = () => 임시목록;
window.docs임시인가 = (vendor) => state.임시차수.some((b) => b.vendor === vendor);

/** 구매사명 하나를 엽니다 — 그 문서를 읽어 차수로 묶어 state.임시차수 에 얹습니다. */
window.docs임시열기 = async (m) => {
  if (!임시문서.has(m.id)) 임시문서.set(m.id, state.demo
    ? Promise.resolve({ ok: true, 값: 데모임시()?.사명[m.id] })
    : DB.임시읽기(m.id));
  const r = await 임시문서.get(m.id);
  if (!r.ok || !r.값) { 임시문서.delete(m.id); return { ok: false, why: r.why ?? '없음' }; }
  const 차수들 = 임시발주묶기(m.name, r.값.rows ?? []).map((g) => {
    const p = g.po;
    const docs = [{
      path: `임시/${m.id}/${p.po}`, name: `PO ${p.po}`, display: `PO ${p.po}`,
      vendor: m.name, stageKey: 'order', date: p.발주일, 임시: p, cipl: { sheets: [g.표] },
    }];
    return { ...summarize({ id: g.id, vendor: m.name, batch: g.batch, year: 0, no: 0, docs }), 제목: g.제목, 임시: true };
  });
  state.임시차수 = [...state.임시차수.filter((b) => b.vendor !== m.name), ...차수들];
  return { ok: true, 차수: 차수들.length };
};

/* ── 토스트 ───────────────────────────────────────────── */

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.style.opacity = '0'), 2600);
}

boot();
