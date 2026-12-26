/**
 * VIVIVIC 서류관리 — 파일명 파서
 * 순수 함수만 둡니다. 브라우저와 Node(테스트) 양쪽에서 그대로 씁니다.
 */

export const STAGES = [
  { id: 1, key: 'order', label: '발주서', short: '발주' },
  { id: 2, key: 'pi', label: '계약금서류 (PI 30%)', short: 'PI' },
  { id: 3, key: 'piReceipt', label: '계약금영수증', short: '계약금영수증' },
  { id: 4, key: 'loading', label: '상차이미지', short: '상차' },
  { id: 5, key: 'cipl', label: '잔액서류 (CI&PL 70%)', short: 'CI&PL' },
  { id: 6, key: 'balReceipt', label: '잔액입금영수증', short: '잔금영수증' },
  { id: 7, key: 'bl', label: '선하증권', short: 'B/L' },
];

/** 7단계에 속하지 않지만 따로 모아두면 유용한 분류 */
export const ASIDE = [
  { key: 'dev', label: '제품개발' },
  { key: 'fta', label: 'FTA · 원산지' },
  { key: 'etc', label: '미분류' },
];

/** 차수 폴더 안의 하위폴더 — 폴더째로 한 칸에 모읍니다. 7단계 진행에는 안 셉니다.
    상차이미지 바로 아래에 섭니다. */
export const SUBDIRS = [
  { key: 'inspect', label: '검수', dir: '검수' },
  { key: 'sample', label: '샘플', dir: '샘플' },
];

/** 도면관리 — 차수 서랍에 따로 서는 칸(사장님 11-24). 7단계 진행에는 안 셉니다.
    도면으로 잡힌 파일은 다른 칸(발주서·검수·샘플…)에 안 들어가고 여기에만 섭니다. */
export const DRAWING = { key: 'drawing', label: '도면관리' };

export const STAGE_BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s]));

/** 카카오톡 다운로드 접두사, 중복 확장자 등을 걷어냅니다. */
export function normalizeName(name) {
  // 맥은 파일명의 한글을 자모로 쪼개 저장합니다(NFD). 그대로 두면 "영수증" 이
  // 규칙의 "영수증" 과 안 맞습니다. 먼저 합쳐 놓고 시작합니다.
  let n = String(name).normalize('NFC');
  n = n.replace(/^TalkFile_+/i, '');
  // "....pdf.pdf" → "....pdf"
  n = n.replace(/(\.[a-z0-9]{2,5})\1+$/i, '$1');
  return n.trim();
}

/* 크롬 계열이 파일째 공유를 받는 꼴 — MDN Navigator.share 「Shareable file types」 그대로.
   엑셀·워드·피피티·zip·도면은 없습니다. canShare 는 참을 돌려주고 share 가 거절합니다. */
const 크롬공유꼴 = /\.(pdf|flac|m4a|mp3|oga|ogg|opus|wav|weba|avif|bmp|gif|ico|jfif|jpe?g|pjp|pjpeg|png|svgz?|tiff?|webp|xbm|css|csv|ehtml|html?|shtml?|shtm|text|txt|m4v|mp4|mpeg|mpg|ogm|ogv|webm)$/i;

/** 이 이름의 파일을 공유판에 파일째 넘길 수 있나. 크롬 계열 밖(사파리 등)은 막지 않습니다. */
export function 파일째공유되나(이름, 크롬계열) {
  return !크롬계열 || 크롬공유꼴.test(String(이름 ?? '').trim());
}

/** 서버가 PDF 로 바꿔 내줄 수 있는 꼴 — sync.gs PDF꼴_ 과 같습니다. 같이 고치세요. */
export function PDF로바꿀꼴(이름) {
  return /\.(xlsx|xlsm|xls|docx|doc|pptx|ppt)$/i.test(String(이름 ?? '').trim());
}

export function extOf(name) {
  const m = /\.([a-z0-9]{1,6})$/i.exec(name);
  return m ? m[1].toLowerCase() : '';
}

const IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'heic', 'webp', 'gif']);

/* 파일 종류 갈래 — 사장님이 대신 다섯 그대로입니다.
   cad · spread · ppt · pdf · 기타. 확장자만 봅니다.
   애매한 것(그림·글·한글문서·압축·확장자 없는 것)은 억지로 끼우지 않고 기타로 둡니다. */
export const KINDS = [
  { key: 'cad', label: 'cad' },
  { key: 'spread', label: 'spread' },
  { key: 'ppt', label: 'ppt' },
  { key: 'pdf', label: 'pdf' },
  { key: 'etc', label: '기타' },
];

const KIND_EXT = {
  cad: ['dwg', 'dxf', 'dwf', 'dwt', 'stp', 'step', 'igs', 'iges', 'skp', '3dm',
        'sldprt', 'sldasm', 'ipt', 'iam', 'catpart', 'prt'],
  spread: ['xls', 'xlsx', 'xlsm', 'xlsb', 'csv', 'tsv', 'ods', 'numbers'],
  ppt: ['ppt', 'pptx', 'pps', 'ppsx', 'odp', 'key'],
  pdf: ['pdf'],
};

const EXT_KIND = new Map(
  Object.entries(KIND_EXT).flatMap(([k, list]) => list.map((e) => [e, k]))
);

/* 도면 — CAD 확장자이거나, 이름(또는 차수 폴더 밑 폴더 이름)에 도면·图纸·drawing.
   이름에 「도면」 이 든 것은 예전엔 제품개발(dev)로 갔습니다. */
const 도면말 = /도면|图纸|圖紙|(?<![A-Za-z])drawings?(?![A-Za-z])/i;
export function 도면인가(rawName, path = '') {
  const n = normalizeName(rawName);
  if (KIND_EXT.cad.includes(extOf(n))) return true;
  if (도면말.test(n)) return true;
  // 차수 폴더 아래 폴더 이름 — 「Zh-26-30/도면/a.pdf」. 거래처·차수 폴더 이름 자체는 안 봅니다.
  const 폴더 = String(path).split('/').slice(0, -1);
  const 차 = 폴더.findIndex((x, i) => i > 0 && parseBatch(x.replace(/_/g, '-').replace(/(^|[^\d])20(2[4-9])\s*-/g, '$1$2-')));
  return 차 >= 0 && 폴더.slice(차 + 1).some((x) => 도면말.test(x.normalize('NFC')));
}

/** 파일 이름 → 갈래. 어디에도 안 맞으면 'etc'(기타) 입니다. 빠지는 파일은 없습니다. */
export function kindOf(rawName) {
  return EXT_KIND.get(extOf(normalizeName(rawName))) ?? 'etc';
}

/**
 * 파일명에 나오는 거래처 코드.
 * 폴더는 사람이 잘못 넣을 수 있으니, 파일명에 근거가 있으면 그쪽을 믿습니다.
 * 확실한 것만 둡니다 — ING·JW 처럼 여러 거래처에 걸쳐 나오는 표기는 넣지 않습니다.
 */
export const VENDOR_ALIAS = {
  ZH: '제헤우드',
  ZEHE: '제헤우드',
};

/* 베이지아(포니엘)는 파일 이름에 차수 대신 자기 번호(F-021)·선사 번호만 적어 보냅니다. 12-26 서류를 하나씩 열어
   번호·수량·송금액·날짜로 맞춘 표입니다. 새 F-번호가 차수 폴더 밖에 오면 여기 한 줄 더합니다. [번호, 차수, 갈래(이름으로 모를 때만)] */
const 베이지아표 = [
  [/(?<![A-Za-z0-9])F-021(?!\d)|SNKO024251202766/, '25-05'],
  [/(?<![A-Za-z0-9])F-022(?!\d)|SNKO024260100568/, '25-06'],
  [/(?<![A-Za-z0-9])F-023(?!\d)|SNKO024260202076/, '25-07'],
  [/_talkf_wzmz5RVWpU_/, '25-07', 'balReceipt'],
  [/(?<![A-Za-z0-9])F-024(?!\d)|SNKO024260302283/, '26-01'],
  [/_talkf_wznPs6jLFn_/, '26-01', 'piReceipt'],
  [/(?<![A-Za-z0-9])F-025(?!\d)|SNKO024260401651/, '26-02'],
  [/_talkf_wznWcB5VeN_/, '26-02', 'piReceipt'],
  [/(?<![A-Za-z0-9])F-027(?!\d)|SNKO024260502736/, '26-03'],
  [/(?<![A-Za-z0-9])F-026(?!\d)|SNKO024260600415/, '26-04'],
  [/(?<![A-Za-z0-9])S?[FN]-028(?!\d)/, '26-05'],
  [/^베이지아\/19[2-7]\.JPG$/, '26-05', 'loading'],
  [/(?<![A-Za-z0-9])F-029(?!\d)/, '26-06'],
];
/** 베이지아 서류면 { batch, key }. 다른 거래처 폴더에 잘못 든 것도 찾습니다. 이번 스캔에 베이지아가 없으면 null. */
function 베이지아찾기(f, vendors) {
  if (!vendors.includes('베이지아')) return null;
  const path = `${f.path ?? ''}`.normalize('NFC');
  const name = normalizeName(f.name);
  const 줄 = 베이지아표.find(([re]) => re.test(name) || re.test(path));
  if (!줄 && /poniel|포니엘/i.test(name)) return { batch: null, key: null };   // 포니엘 = 베이지아가 만드는 상품 이름
  if (!줄 || !(f.vendor === '베이지아' || /形式发票|SNKO|_talkf_/.test(name + path))) return null;
  const [year, no] = 줄[1].split('-').map(Number);
  return { batch: { label: 줄[1], year, no }, key: 줄[2] ?? (/SNKO/.test(name) ? 'bl' : null) };
}

/** 서류 안에 찍혀 오는 상호 → 거래처. 파일명·폴더가 없을 때의 마지막 근거입니다. */
export const SUPPLIER_ALIAS = [
  [/zehe/i, '제헤우드'],
  [/beijia/i, '베이지아'],
];

/**
 * 파일명만 보고 거래처를 정합니다. 근거가 없으면 null 을 돌려주고,
 * 그때만 폴더 이름을 씁니다.
 * @param vendors 이번 스캔에서 실제로 본 거래처 이름들
 */
export function parseVendor(rawName, vendors = [], doc = null) {
  const n = normalizeName(rawName);

  // 0) 서류 안에 상호가 찍혀 있으면 그게 가장 확실합니다.
  const supplier = doc?.cipl?.supplier;
  if (supplier) {
    const hit = SUPPLIER_ALIAS.find(([re]) => re.test(supplier));
    if (hit && vendors.includes(hit[1])) return hit[1];
  }

  // 1) 거래처 이름이 그대로 적혀 있으면 가장 확실합니다.
  for (const v of vendors) {
    if (v && v !== '(루트)' && n.includes(v)) return v;
  }

  // 2) 문서번호 안의 거래처 코드 — "26-085-AMT-ZH-16"
  const m = /-AMT-([A-Z]{2,4})-/i.exec(n);
  if (m) {
    const hit = VENDOR_ALIAS[m[1].toUpperCase()];
    if (hit && vendors.includes(hit)) return hit;
  }

  // 3) "AMT(ZH)26-11", "ZEHE-ING26 -15"
  const m2 = /\(([A-Z]{2,4})\)|\b(ZEHE|ZH)\b/i.exec(n);
  const code = (m2?.[1] ?? m2?.[2] ?? '').toUpperCase();
  const hit2 = VENDOR_ALIAS[code];
  if (hit2 && vendors.includes(hit2)) return hit2;

  return null;
}

/**
 * 파일명에서 차수를 뽑습니다. → { year: 26, no: 18, label: '26-18' } | null
 * 확신이 높은 패턴부터 시도합니다.
 */
export function parseBatch(rawName) {
  const n = normalizeName(rawName);

  // 「第26-27次」 는 26·27 두 차수를 묶은 서류입니다 — 26년 27차가 아닙니다. 들어 있는 폴더의 차수를 씁니다.
  // ⚠ appsscript/sync.gs 차수표_ 와 같게.
  if (/第\s*\d{1,2}\s*[-~～]\s*\d{1,2}\s*次/.test(n)) return null;

  // 1) 한글 명시형이 가장 확실합니다: "제헤우드 26-18차", "26-14차"
  let m = /(\d{2})\s*-\s*(\d{1,2})\s*차/.exec(n);
  if (m) return mk(m[1], m[2]);

  // 2) 거래처 코드가 붙은 형태: "AMT(ZH)26-18", "ING26-14", "ZEHE-ING26 -15"
  // (?<![A-Za-z]) — loading, shipping 처럼 단어 안의 ing 가 잡히던 것을 막는다.
  m = /(?<![A-Za-z])(?:ZH|ING|JW|BJ)\)?\s*-?\s*(?:20)?(\d{2})\s*-\s*(\d{1,2})(?!\d)/i.exec(n);
  if (m) return mk(m[1], m[2]);

  // 3) "AMT2026-18", "AMT2026-19书架"
  m = /AMT\s*(?:20)?(\d{2})\s*-\s*(\d{1,2})(?!\d)/i.exec(n);
  if (m) return mk(m[1], m[2]);

  // 4) 문서번호가 해를 알려주는 경우: "25-182-AMT-13-B-포니엘 6차" → 25-06
  //    문서번호 앞 두 자리가 해입니다. 차수는 "N차" 표기를 먼저 믿고,
  //    없으면 "AMT-ZH-16" 처럼 거래처 코드 뒤에 붙은 번호를 씁니다.
  const docNo = /(\d{2})-\d{3}-AMT/i.exec(n);
  if (docNo) {
    const cha = /(?:^|[^\d])(\d{1,2})\s*차/.exec(n);
    if (cha) return mk(docNo[1], cha[1]);
    const tail = /-AMT-(?:[A-Z]{2}-)?(\d{1,2})(?!\d)/i.exec(n);
    if (tail) return mk(docNo[1], tail[1]);
  }

  // 5) "(제헤우드 26-16)" 처럼 차 없이 적힌 것, "26-16.17" 같은 복수 차수 → 첫 번째만.
  //    뒤에 숫자가 더 붙으면 차수가 아니라 문서번호입니다 — 26-085 는 26-08차가 아닙니다.
  m = /(?:^|[^\d])(2[4-9])\s*-\s*(\d{1,2})(?!\d)/.exec(n);
  if (m) return mk(m[1], m[2]);

  return null;

  function mk(y, no) {
    const year = Number(y) % 100;
    const num = Number(no);
    if (!(year >= 24) || !Number.isFinite(num) || num < 1 || num > 60) return null;   // 「ZH-04-26.03.23」 은 04년이 아닙니다
    return { year, no: num, label: `${String(year).padStart(2, '0')}-${String(num).padStart(2, '0')}` };
  }
}

/**
 * 파일명을 7단계 중 하나(또는 부가 분류)로 판정합니다.
 * → { key, stage|null, why }
 */
export function classify(rawName) {
  const n = normalizeName(rawName);
  const ext = extOf(n);
  const hit = (key, why) => ({ key, stage: STAGE_BY_KEY[key]?.id ?? null, why });

  // 7. 선하증권 — SHBL / HBL / MBL / B/L / 선하증권
  // 가름字는 몇 자든 받습니다 — 「SHBL- SITTAGPT…」 처럼 빼기표 뒤에 빈칸이 더 붙습니다.
  if (/선하증권|\b(?:SH|H|M)?BL[-_ \t]*[A-Z0-9]{4,}|\bB\s*\/\s*L\b|提单/i.test(n)) return hit('bl', '선하증권 키워드');

  // 6/3. 영수증 계열은 30% / 70% 로 갈립니다
  const isReceipt = /영수증|수령증|receipt/i.test(n);
  if (isReceipt) {
    if (/잔금|잔액|70\s*%|balance/i.test(n)) return hit('balReceipt', '영수증 + 잔금/70%');
    if (/계약금|30\s*%|선수금|deposit/i.test(n)) return hit('piReceipt', '영수증 + 계약금/30%');
    return hit('piReceipt', '영수증 (기본 계약금으로 분류)');
  }

  // 5. 베이지아 「F-023形式发票和装箱单」 — 패킹리스트까지 든 것은 선적 때 온 잔액서류입니다(12-26). 形式发票 만이면 계약금서류.
  if (/形式发票.*装箱单/.test(n)) return hit('cipl', '송장 + 装箱单');

  // 2. 계약금서류 — PI 는 패킹리스트보다 먼저 본다.
  if (/(?<![A-Za-z])PI(?![A-Za-z])|proforma|形式发票/i.test(n)) return hit('pi', 'PI 번호');

  // 5. 잔액서류 — CI&PL / 인보이스+패킹
  // ⚠ 낱말을 더하면 appsscript/sync.gs CIPL_NAME · 이름갈래_ 도 같이. 시험이 맞대 봅니다.
  if (/CI\s*[&＆和]\s*PL|CI\s*_?\s*PL\b|packing\s*list|装箱单|出货明细/i.test(n)) return hit('cipl', 'CI&PL');
  if (/70\s*%/.test(n)) return hit('cipl', '70% 표기');

  // 2. 계약금서류 — PI 번호, 그리고 거래처가 보내오는 订单合同(주문계약서)
  // 合同 은 계약서입니다. 이걸 받고 계약금 30%를 넣으므로 발주서가 아니라 계약금서류로 봅니다.
  if (/合同|계약서|주문계약/.test(n)) return hit('pi', '계약서(合同)');
  if (/30\s*%/.test(n)) return hit('pi', '30% 표기');

  // 4. 상차이미지
  if (/상차|装[车車]|裝車|loading/i.test(n)) return hit('loading', '상차 키워드');

  // 1. 발주서 — AMT이 내보내는 Ordersheet·PO 쪽만입니다.
  //    거래처가 보내오는 중국어 파일(订单·报价 등)은 발주서가 될 수 없습니다.
  if (/ordersheet|order\s*sheet|(?<![A-Za-z])PO(?![A-Za-z])|purchase\s*order|발주서|주문서/i.test(n))
    return hit('order', '발주 키워드');
  // 해피코 발주서는 낱말 없이 「HPC-26-10차 _20260325.pdf」 꼴뿐입니다(10-30, 105개 모두 PURCHASE ORDER).
  // ⚠ appsscript/sync.gs 의 HAPPYCO_PO_ 와 같아야 서버가 발주서 표를 뜹니다.
  if (/^HPC\s*-\s*\d{2}\s*-\s*\d{1,2}\s*차/i.test(n)) return hit('order', '해피코 발주서');

  // 부가: FTA·원산지
  if (/\bFTA\b|원산지|C\/O\b|certificate\s*of\s*origin/i.test(n)) return hit('fta', 'FTA·원산지');

  // 부가: 제품개발 (견적/도면/작업지시)
  if (/견적|报价|報價|quotation|도면|작업지.{0,2}서|지시서|설명서|说明|사양|스펙|spec/i.test(n) || ext === 'dxf')
    return hit('dev', '견적·도면·지시서');

  // 이미지인데 상차 표기가 없는 경우
  if (IMAGE_EXT.has(ext)) return hit('etc', '분류 근거 없는 이미지');

  return hit('etc', '규칙에 걸리지 않음');
}


/* ── 내용 감지 — 이름으로 못 가른 서류를 안의 글로 가릅니다 (사장님 11-07) ──────
   sniff = 서버가 파일마다 한 번 떠 둔 재료 { kind:'x'|'p', sheets:[시트 이름], text:'앞부분 글자' } — docs_files 의 칸.
   판정을 앱에서 하므로 낱말을 고쳐도 드라이브·UrlFetch 를 안 부릅니다(서버는 sync.gs 감지대상_ 만 압니다).
   차례: 공통 선하증권·원산지 → 거래처 대표양식 구성(js/form.js 구성맞대기) → 공통 PI·잔액서류·발주서. 글이 없으면(스캔 PDF) 안 가릅니다.
   예전 낱말 단서(v0.114.0)는 구성이 아직 없는 거래처의 자리이음으로만 남습니다(사장님 11-07 「저런 낱말 더하기가 아니라」).
   11-07 실물 572개로 잰 값·문턱은 CLAUDE.md. */

/** 거래처별 대표양식을 받는 칸. 선하증권은 없습니다 — 업체가 달라도 공통 낱말로 잡힙니다. */
export const 단서종류 = [
  { key: 'order', label: '발주서' },
  { key: 'pi', label: '계약금서류 (PI)' },
  { key: 'cipl', label: '잔액서류 (CI/PL)' },
];
const 단서무게 = { 직접: 3, 시트: 2, 제목: 2, 머리: 1 };
const 단서문턱 = 3;       // 낱말 둘은 맞아야 합니다(직접 넣은 낱말은 하나로)

const 고른글 = (v) => String(v ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const 낱글 = (m) => m.replace(/\s+/g, ' ').trim();

function 감지값(key, 말) {
  return { key, stage: STAGE_BY_KEY[key]?.id ?? null, why: `내용 · ${말.toUpperCase()}`, 감지: true };
}

function 공통첫째(글) {
  const m = /bill of lading|sea waybill|提单|선하증권/.exec(글);
  if (m) return 감지값('bl', 낱글(m[0]));
  if (/\bshipper\b/.test(글) && /\bconsignee\b/.test(글) && /port of (?:loading|discharge)|\bvessel\b/.test(글)) return 감지값('bl', 'SHIPPER · CONSIGNEE');
  const o = /certificate of origin|exporter'?s name|원산지증명/.exec(글);
  if (o) return 감지값('fta', 낱글(o[0]));
  return null;
}

function 공통둘째(시트들, 글) {
  const m = /proforma|形式发票|sales contract|销售合同|合同/.exec(글);
  if (m) return 감지값('pi', 낱글(m[0]));
  const 인보 = 시트들.find((s) => /invoice|^ci$/.test(s));
  const 패킹 = 시트들.find((s) => /packing|^pl$/.test(s));
  if (인보 && 패킹) return 감지값('cipl', `시트 ${인보} · ${패킹}`);
  const c = /packing list|装箱单|出货明细|commercial invoice|商业发票/.exec(글);
  if (c) return 감지값('cipl', 낱글(c[0]));
  const o = /purchase order|order ?sheet|발주서/.exec(글);
  if (o) return 감지값('order', 낱글(o[0]));
  if (/\bpo no\b/.test(글) && /\border date\b/.test(글)) return 감지값('order', 'PO NO · ORDER DATE');
  return null;
}

/** 두 종류 이상에 나온 낱말은 못 가르니 뺍니다. → 종류별 [{ 글, 곳 }] */
function 가르는낱말(나) {
  const 칸들 = 나?.칸 ?? {};
  const 수 = new Map();
  for (const k of Object.keys(칸들)) {
    for (const 글 of new Set((칸들[k]?.낱말 ?? []).map((x) => 고른글(x.w)))) 수.set(글, (수.get(글) ?? 0) + 1);
  }
  return Object.fromEntries(Object.keys(칸들).map((k) => [k,
    (칸들[k]?.낱말 ?? []).map((x) => ({ 글: 고른글(x.w), 곳: x.곳 })).filter((x) => x.글.length >= 2 && 수.get(x.글) === 1)]));
}

function 단서로(나, 시트들, 글) {
  const 표 = 가르는낱말(나);
  const 점수 = Object.entries(표).map(([key, 낱말들]) => {
    const 맞음 = 낱말들.filter((x) => (x.곳 === '시트' ? 시트들.includes(x.글) : 글.includes(x.글) || 시트들.includes(x.글)));
    return { key, 맞음, 합: 맞음.reduce((s, x) => s + (단서무게[x.곳] ?? 1), 0) };
  }).sort((a, b) => b.합 - a.합);
  const [첫, 둘] = 점수;
  if (!첫 || 첫.합 < 단서문턱 || 첫.합 === 둘?.합) return null;
  return 감지값(첫.key, `단서 ${첫.맞음.slice(0, 3).map((x) => x.글).join(' · ')}`);
}

/**
 * 안의 글로 서류 종류를 가립니다. 못 가르면 null — 그대로 미분류입니다.
 * 나 = 그 거래처 단서 { 칸: { order: { 낱말: [{ w, 곳, 임시 }] }, … } } — 구성이 없을 때만 씁니다.
 * 구성으로 = 그 거래처에 구성이 있을 때 (sniff) => { key, 말 } | null. parse.js 는 form.js 를 모릅니다(앱이 건넵니다).
 */
export function 내용판별(sniff, 나, 구성으로 = null) {
  if (!sniff) return null;
  const 시트들 = (sniff.sheets ?? []).map(고른글).filter(Boolean);
  const 글 = 고른글(sniff.text);
  if (글.length < 20 && !시트들.length) return null;   // 글자 없는 스캔은 무리하지 않습니다
  const 다 = `${시트들.join(' | ')} ${글}`;
  const 공통 = 공통첫째(다);
  if (공통) return 공통;
  if (구성으로) {
    const r = 구성으로(sniff);
    return r ? 감지값(r.key, r.말) : 공통둘째(시트들, 다);
  }
  return 단서로(나, 시트들, 다) ?? 공통둘째(시트들, 다);
}

/* ── 중국어 파일명 뜻풀이 ─────────────────────────────── */

/**
 * 거래처가 보내오는 파일명에 나오는 말들입니다.
 * 긴 것부터 맞춰 보므로 순서가 중요합니다 — 形式发票和装箱单 이 形式发票 보다 먼저.
 */
export const CJK_GLOSS = [
  ['形式发票和装箱单发给客户', 'PI·패킹리스트 거래처 발송'],
  ['形式发票和装箱单', 'PI·패킹리스트'],
  ['形式发票', '프로포마 인보이스(PI)'],
  ['装箱单', '패킹리스트'],
  ['出货明细', '출고 명세'],
  ['电放单', '전신방출 선하증권'],
  ['立方数', '제품 부피'],
  ['两种方案', '두 가지 안'],
  ['组合柜', '조합장'],
  ['转角柜', '코너장'],
  ['复合板', '복합판'],
  ['白色', '흰색'],
  ['箱唛', '화인'],
  ['旋转', '회전'],
  ['书架', '책장'],
  ['产品', '제품'],
  ['订单', '주문'],
  ['合同', '계약서'],
  ['报价', '견적'],
  ['報價', '견적'],
  ['发票', '인보이스'],
  ['提单', '선하증권'],
  ['装车', '상차'],
  ['裝車', '상차'],
  ['客户', '거래처'],
  ['发给', '발송'],
  ['说明', '설명'],
  ['方案', '안'],
  ['贸易', '무역'],
  ['床', '침대'],
  ['柜', '장'],
  ['加', '추가'],
  ['和', '및'],
  ['年', '년'],
];

/**
 * 중국어가 든 파일명을 대충 풀어 줍니다. 없으면 null.
 * 사전에 있는 말만 바꾸고 모르는 글자는 그대로 둡니다 — 번역기가 아니라 길잡이입니다.
 */
export function glossCJK(rawName) {
  const runs = normalizeName(rawName).match(/[\u4e00-\u9fff]+/g);
  if (!runs) return null;

  return runs
    .map((run) => {
      let rest = run;
      const words = [];
      while (rest) {
        const hit = CJK_GLOSS.find(([zh]) => rest.startsWith(zh));
        if (hit) {
          words.push(hit[1]);
          rest = rest.slice(hit[0].length);
        } else {
          words.push(rest[0]); // 모르는 글자는 그대로 둡니다
          rest = rest.slice(1);
        }
      }
      return words.join(' ');
    })
    .join(' · ');
}

/* ── 잔액서류(CI&PL) 요약 ──────────────────────────────── */

/** 셀 글자를 견주기 좋게 다듬습니다 — "G.W. \n(KGS)" 를 "gwkgs" 로. */
const cell = (v) => String(v ?? '').replace(/[\s.()]+/g, '').toLowerCase();

/**
 * 어느 칸이 무엇인지 알아보는 규칙.
 * 거래처마다 머리글이 다릅니다 — "Qty Carton" 도 있고 "PACKING (CTNS)" 도 있습니다.
 */
const CIPL_COLS = [
  ['cartons', [/qtycarton/, /ctns/, /箱数/]],
  ['cbm', [/totalcbm/, /^volumecbm$/, /^cbm$/, /立方/]],
  ['gross', [/^gw/, /grossweight/, /毛重/]],
  ['net', [/^nw/, /netweight/, /净重/]],
  ['pcs', [/qtypcs/, /quantitypcs/, /^pcs$/]],
];

/** 합계 줄임을 대놓고 밝히는 말 */
const TOTAL_ROW = /total|合计|總計|总计|小计|합계/i;

/**
 * 잔액서류(CI&PL)의 패킹리스트에서 카톤수·CBM·중량을 뽑습니다.
 * rows 는 sheet_to_json(header:1) 로 뽑은 배열의 배열입니다.
 *
 * 합계 줄을 같이 더하면 두 배가 됩니다. 그런데 합계 줄이 "TOTAL" 이라고
 * 써 있는 양식도 있고, 그냥 숫자만 있는 양식도 있습니다. 그래서 마지막 줄이
 * 나머지의 합과 맞아떨어지면 그건 합계 줄로 보고 빼냅니다.
 */
export function readCipl(rows) {
  if (!Array.isArray(rows)) return null;

  // 1) 머리글 찾기. 두 줄에 걸쳐 있는 양식이 있어 아랫줄까지 붙여 봅니다.
  let head = -1;
  let cols = {};
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const merged = [];
    for (const r of [rows[i] ?? [], rows[i + 1] ?? []])
      r.forEach((v, c) => (merged[c] = (merged[c] ?? '') + cell(v)));

    const found = {};
    merged.forEach((t, c) => {
      if (!t) return;
      for (const [key, res] of CIPL_COLS)
        if (found[key] === undefined && res.some((re) => re.test(t))) found[key] = c;
    });
    if (found.cartons !== undefined && found.cbm !== undefined) {
      head = i;
      cols = found;
      break;
    }
  }
  if (head < 0) return null;

  // 2) 카톤 칸에 숫자가 있는 줄만 추립니다. 합계라고 써 있는 줄은 뺍니다.
  const keys = Object.keys(cols);
  const picked = [];
  for (let i = head + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    if (row.some((v) => TOTAL_ROW.test(String(v ?? '')))) continue;
    if (!Number.isFinite(Number(row[cols.cartons]))) continue;
    picked.push(Object.fromEntries(keys.map((k) => [k, Number(row[cols[k]]) || 0])));
  }
  if (!picked.length) return null;

  // 3) 마지막 줄이 나머지의 합이면 그건 합계 줄입니다.
  const add = (list, k) => list.reduce((n, r) => n + r[k], 0);
  const last = picked[picked.length - 1];
  const rest = picked.slice(0, -1);
  const looksTotal =
    rest.length > 0 && Math.abs(add(rest, 'cartons') - last.cartons) <= Math.max(1, last.cartons * 0.02);
  const body = looksTotal ? rest : picked;

  const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
  const a = add(body, 'gross');
  const b = add(body, 'net');
  // 총중량은 순중량보다 작을 수 없습니다(포장 무게가 더해지니까요).
  // 실제 서류에는 두 칸이 뒤바뀐 게 흔해서, 큰 쪽을 총중량으로 봅니다.
  const swapped = a > 0 && b > 0 && a < b;
  return {
    lines: body.length,
    pcs: Math.round(add(body, 'pcs')),
    cartons: Math.round(add(body, 'cartons')),
    cbm: round(add(body, 'cbm'), 3),
    gross: round(Math.max(a, b), 1),
    net: round(a && b ? Math.min(a, b) : 0, 1),
    swapped,
  };
}

/* ── 서류 간추리기 ────────────────────────────────────── */

/** 머리말에 이름표를 달고 오는 값들 */
const BRIEF_LABELS = [
  ['piNo', /^pino$/],
  ['orderDate', /^orderdate$/],
  ['deliveryDate', /^deliverydate$/],
  ['invoiceDate', /^invoicedate/],
];

/** 합계 줄에서 찾을 칸 */
const BRIEF_COLS = [
  ['qty', [/^quantity$/, /qtypcs/, /^수량$/]],
  ['amount', [/^amount$/, /^총액$/]],
  ['cbm', [/^cbm$/, /totalcbm/]],
];

/** "2026.08.03" · "20260803" → 2026-08-03 */
function briefDate(v) {
  const t = String(v ?? '').trim();
  let m = /(20\d{2})[.\-/]?(\d{1,2})[.\-/]?(\d{1,2})/.exec(t);
  if (!m) return null;
  const [, y, mo, d] = m;
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return null;
  return `${y}-${String(+mo).padStart(2, '0')}-${String(+d).padStart(2, '0')}`;
}

/**
 * 서류 한 장을 한 줄로 간추립니다.
 * 같은 칸에 서류가 여러 장일 때 무엇이 다른지 눈으로 가리려는 용도입니다.
 * (수정본이 쌓이면 파일명만으로는 구별이 안 됩니다.)
 */
export function readBrief(rows) {
  if (!Array.isArray(rows)) return null;
  const out = {};

  // 1) 이름표가 붙은 값 — 이름표 오른쪽에서 가장 가까운 값을 집습니다.
  for (let i = 0; i < Math.min(rows.length, 14); i++) {
    const row = rows[i] ?? [];
    for (let c = 0; c < row.length; c++) {
      const key = cell(row[c]).replace(/[:：]/g, '');
      const hit = BRIEF_LABELS.find(([, re]) => re.test(key));
      if (!hit) continue;
      for (let k = c + 1; k < row.length; k++) {
        const v = String(row[k] ?? '').trim();
        if (!v) continue;
        out[hit[0]] = hit[0].endsWith('Date') ? briefDate(v) ?? v : v;
        break;
      }
    }
  }

  // 2) 합계 줄 — 머리글로 어느 칸이 무엇인지 알아냅니다.
  let head = -1;
  let cols = {};
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const found = {};
    (rows[i] ?? []).forEach((v, c) => {
      const t = cell(v);
      if (!t) return;
      for (const [key, res] of BRIEF_COLS)
        if (found[key] === undefined && res.some((re) => re.test(t))) found[key] = c;
    });
    if (found.qty !== undefined && found.amount !== undefined) {
      head = i;
      cols = found;
      break;
    }
  }
  if (head >= 0) {
    for (let i = head + 1; i < rows.length; i++) {
      const row = rows[i] ?? [];
      if (!/^total$/i.test(String(row[0] ?? '').trim())) continue;
      for (const [key, c] of Object.entries(cols)) {
        const n = Number(row[c]);
        if (Number.isFinite(n) && n) out[key] = n;
      }
      // 컨테이너 표기가 같은 줄에 섞여 옵니다 — "40HC*1"
      const box = row.map((v) => String(v ?? '')).find((v) => /\d{2}\s*(HC|GP|FT)\b/i.test(v));
      if (box) out.container = box.trim();
      break;
    }
  }

  // 3) 계약금·잔금
  for (const row of rows) {
    const label = (row ?? []).map((v) => cell(v)).find((t) => /^(deposit|balance)\d{0,3}%?$/.test(t));
    if (!label) continue;
    const nums = (row ?? []).map(Number).filter((n) => Number.isFinite(n) && n);
    if (nums.length) out[label.startsWith('deposit') ? 'deposit' : 'balance'] = nums[nums.length - 1];
  }

  return Object.keys(out).length ? out : null;
}

/* ── 서류 안의 품목 ───────────────────────────────────── */

/* ── 코드 열쇠 ────────────────────────────────────────
   **밑줄 자리를 「표식」 으로 봅니다. 날것 코드는 한 글자도 안 고칩니다.**
   사장님 10-11 말씀 — 「문자와 문자 사이에 모양은 같지만 어긋나는 `_` 표시가 있다는
   약속하에, 완전동일하다면 고, `_` 때문에 완전동일 하지 못하더라도 `_` 때문이라면 고」

   관리자가 진짜 자료로 쟀습니다 — 코드 213가지 가운데 `_`(U+005F) 가 123가지,
   `▁`(U+2581 LOWER ONE EIGHTH BLOCK) 가 57가지. 눈에는 똑같은데 딴 글자라
   같은 제품이 두 꼴로 갈려 **46쌍**이 따로 세어졌습니다(myT_3C ↔ myT▁3C).

   그래서 **고쳐 담지 않고**, 맞댈 때 쓰는 **열쇠**에서만 표식 자리를 하나로 봅니다.
   화면에 보이는 것은 서류에 적힌 그대로입니다.
     myT▁3C 와 myT_3C → 열쇠가 둘 다 myT_3C → 좌 「myT」·우 「3C」 가 같으니 한 제품

   ⚠⚠ **밑줄 꼴만 모읍니다.** `-`(U+002D) 는 **넣지 마십시오** — 진짜로 다른 제품입니다
      (`BHP8_B` 와 `BHP_B` 는 남입니다). `.`·`/` 도 마찬가지입니다.
   ⚠ **대소문자를 뭉개지 마십시오.** `myT_3C` 와 `MYT_3C` 는 같다고 하지 않습니다.
   ⚠ **서류끼리 합칠 때도 벤더피아와 맞댈 때도 이 하나를 부릅니다.** 두 벌로 만들지 마십시오. */
const 밑줄꼴_ = /[\u005F\u2581\uFF3F\u2017]/g;
export const 코드열쇠 = (v) => String(v ?? '').replace(밑줄꼴_, '_');

/* ── 화면에 찍는 글자 ─────────────────────────────────
   사장님 10-29 「…_ 표기를 복사해서 다른 프로그램에 넣으면 이언더바를 인식하지 못해 복사 붙여넣기
   검색이 안되고 있습니다. 이 언더바 표기를 실제 표준자판의 _ 표기로 복사되도록 해주세요」
   텍스트화 표에 **찍는 글자만** 밑줄 꼴을 표준 `_`(U+005F)로 둡니다. 복사도 그 글자로 됩니다.
   10-29 실물(중국 폴더 엑셀·PDF)에서 센 밑줄 꼴은 `_` 와 `▁`(U+2581) 둘뿐 — `＿`·`‗` 는 0.
   ⚠ **담은 값·열쇠·묶음 셈은 그대로 날것입니다.** 이건 그릴 때만 부릅니다.
     data-* 처럼 다시 읽어 맞대는 자리에는 쓰지 마십시오(그 값은 날것과 맞대야 합니다). */
export const 밑줄보기 = (v) => String(v ?? '').replace(밑줄꼴_, '_');

/* 코드 칸 머리 — 품목 읽기(readItems)·발주서 대조·벤더피아 맞대기가 같이 씁니다. 한 곳만 고치면 어긋납니다.
   「ITEM NO」(해피코 잔액서류 — 값은 LS-liok · 18_ru12C 꼴)는 CODE# 이 없는 표에서만 코드로 봅니다.
   ⚠ 값이 전부 숫자면 코드가 아니라 줄 번호입니다(품번칸되나).
   ⚠ 「ITEM NO : ZH-31」 처럼 값이 붙은 글(견적서 글귀)은 머리가 아닙니다 — `^…$` 로 꼭 맞춥니다.
   ⚠ 서버 sync.gs ITEM_COLS_ 에는 아직 없습니다 — 그래서 ITEM NO 서류는 cipl.items 가 빕니다. 표(cipl.sheets)는 뜹니다. */
export const 코드머리 = [/^code#?$/, /^품번$/, /^코드$/];
export const 품번머리 = [/^itemno#?$/];
/** ITEM NO 칸 값들 → 코드로 써도 되나. 숫자뿐이거나 비었으면 안 됩니다. */
export const 품번칸되나 = (값들) => 값들.map((v) => String(v ?? '').trim()).some((v) => v && !/^\d+$/.test(v));

const ITEM_COLS = [
  ['code', 코드머리],
  ['itemno', 품번머리],
  ['alt', [/^zh#?$/, /^no#?$/]],
  ['name', [/^productmodel$/, /^itemname$/, /^품명$/, /^descriptionofgoods$/]],
  ['qty', [/^quantity$/, /^orderqty$/, /^qtypcs$/, /^qty$/, /^수량$/]],
  // 가격 — 거래처마다 머리글이 다릅니다. 한 꼴에 맞춰 박지 않습니다.
  // 없으면 빈칸으로 둡니다. 0 으로 채우지 않습니다 — 공짜와 모름은 다릅니다.
  ['price', [/^unitprice$/, /^price$/, /^fobprice$/, /^fob$/, /^fobusd$/, /^단가$/, /^unitpriceusd$/, /^u\/price$/]],
  ['amount', [/^amount$/, /^totalamount$/, /^totalvalue$/, /^amountusd$/, /^금액$/, /^합계금액$/]],
  /* 사장님 10-11 — 단품관리에서 코드를 누르면 보일 다섯 칸입니다.
     Qty pcs 는 위 qty 가, FOB 는 위 price 가 이미 받습니다. 아래 셋을 더 받습니다.
     ⚠ cell() 이 빈칸·마침표·괄호를 털고 소문자로 바꿔 놓고 견줍니다 —
       「Packing size(mm)」 는 packingsizemm, 「carton Volume (CBM)」 는 cartonvolumecbm 이 됩니다.
     ⚠ 거래처마다 머리글이 다릅니다. 여기 적은 것은 지금까지 본 꼴이고, 새 꼴이 오면 더합니다. */
  // 색 — 같은 코드가 색깔별로 여러 줄인 양식이 있습니다. 그 색을 읽습니다.
  ['color', [/^color$/, /^colour$/, /^색상$/, /^색$/, /^颜色$/, /^颜色色号$/]],
  ['size', [/^packingsize/, /^포장규격$/, /^외箱尺寸$/, /^外箱尺寸$/, /^카톤규격$/]],
  ['perCtn', [/^pcs\/ctn$/, /^pcsctn$/, /^pcsperctn$/, /^입수$/, /^装箱数$/, /^qty\/ctn$/]],
  ['cbm', [/^cartonvolume/, /^cbm$/, /^volumecbm$/, /^부피$/, /^立方数$/]],
  // 产品号 — 거래처 쪽 제품번호. 제품정보 박스에 보입니다(사장님 10-21). 글자 그대로 담습니다.
  ['pno', [/^产品号$/, /^产品编号$/, /^产品编码$/]],
];

/**
 * 서류의 품목 줄을 뽑습니다 — 무엇이 몇 개인지.
 * 합계만 견주면 "수량 +10" 까지만 알 수 있습니다.
 * 어떤 제품이 늘고 줄었는지 보려면 품목이 있어야 합니다.
 */
/* 서류 아래쪽 글귀가 품목 칸으로 겹쳐 들어온 것 — 이름 자리만 비웁니다.
   줄째 버리지 않습니다. 겹친 것뿐이고 그 줄은 진짜 제품일 수 있습니다.
   ⚠ 이 낱말 목록은 받치는 그물입니다. 가르는 일은 아래 제품꼴_ 의 꼴이 합니다. */
/* ⚠⚠ **쌍점 가지에 `^` 와 「숫자 없는 앞머리」 를 둔다. 그냥 `[:：]` 로 되돌리지 마라.**
      쌍점이 **어디에 있든** 걸면 **진짜 제품 이름이 통째로 지워진다.**
      10-11 관리자가 쟀다 — 「3단 교구장 (상판:오크)」 · 「책장 2단 : 화이트」 가 다 빈칸이 됐다.
      이름표는 **맨 앞에 글자 몇 자 쓰고 쌍점**이 온다(Beneficiary: · ADDRESS: · 地址：).
      제품 이름은 앞머리에 **숫자나 여는 괄호**가 섞인다. 그것으로 가른다. */
/* ⚠⚠ **한자 낱말은 `\b` 가지 **밖**에 둔다. 한 묶음으로 되돌리지 마라.**
      자바스크립트의 `\b` 는 **ASCII 글자만** 본다. 「地址」 뒤에는 `\b` 가 **아예 안 선다**.
      그래서 한자 낱말을 `\b` 가지에 넣어 두면 **하나도 안 걸린다.**
      v0.57.0 에서는 「글자만 있는 낱말은 코드가 아니다」 가 우연히 받쳐 줘서 안 드러났고,
      10-11 에 그 규칙을 길이로 한정하자 **地址·开户行 이 그대로 샜다**(관리자가 쟀다). */
export const 글귀_ = /^\s*(?:(?:beneficiary|bank|account|a\/c|swift|address|tel|fax|attn|notify|consignee|shipper|applicant)\b|(?:地址|电话|开户|收款|银行))|^[A-Za-z一-鿿][A-Za-z一-鿿 .\/#]{0,22}[:：]\s*\S/i;

/**
 * 이 줄이 진짜 제품 줄인가 — **코드 칸의 꼴만 봅니다. 옆 칸은 안 봅니다.**
 * 사장님 규칙은 「코드 옆에 Product model·가격·수량이 서 있을 때 그것이 코드」 였지만,
 * 옆 칸을 **필수로 걸면 진짜 제품이 사라집니다** — 이름도 단가도 비고 수량만 있는
 * 제품이 실제로 있습니다(wdB_5). 그래서 가르는 일은 코드 칸의 꼴이 합니다.
 * 주소·은행 글귀는 옆 칸을 안 봐도 꼴에서 다 걸립니다(10-11 에 여섯 줄로 쟀습니다).
 * ⚠ 이 글을 「옆 칸을 본다」 로 되돌려 적지 마십시오. 코드는 옆 칸을 안 봅니다.
 */
export function 제품줄인가(code) {
  // 짧습니다. 주소·문장은 깁니다.
  if (code.length > 24) return false;
  // 쌍점이 붙으면 「ADDRESS: …」 같은 이름표입니다.
  if (/[:：]/.test(code)) return false;
  // 띄어쓰기가 둘 이상이면 문장입니다.
  if ((code.match(/ /g) ?? []).length > 1) return false;
  /* ⚠⚠ **글자만 있는 코드는 「길 때만」 버린다. 길이 재는 것을 지우지 마라.**
        10-11 관리자가 쟀다 — 길이를 안 보고 버렸더니 **진짜 제품 `newX 신규 깔판 2종`**
        이 단품관리에서 사라졌다(코드 5개 → 4개). 숫자도 가름표도 없는 짧은 코드가 실제로 있다.
        글귀는 길다(Beneficiary 11 · Consignee 9). 코드는 짧다(newX 4 · CHAIR 5 · 床订单 3).
        짧은 글귀(TEL · Bank · 地址)는 **아래 낱말 그물이 받는다** — 여기서 안 버려도 된다. */
  if (code.length > 8 && !/[0-9]/.test(code) && !/[_\-./]/.test(code)) return false;
  // 받치는 그물 — 꼴을 빠져나온 이름표를 마지막으로 거릅니다.
  if (글귀_.test(code)) return false;
  return true;
}

/** 글자 앞머리의 숫자만 뽑습니다 — 「1pcs/ctn」 → 1. 숫자로 시작하지 않으면 빈칸입니다. */
function 앞숫자(v) {
  const 글 = String(v ?? '').replace(/[,\s]/g, '');
  const m = 글.match(/^\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

export function readItems(rows) {
  if (!Array.isArray(rows)) return null;

  let head = -1;
  let cols = {};
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const found = {};
    (rows[i] ?? []).forEach((v, c) => {
      const t = cell(v);
      if (!t) return;
      for (const [key, res] of ITEM_COLS)
        if (found[key] === undefined && res.some((re) => re.test(t))) found[key] = c;
    });
    if (found.qty !== undefined && (found.code !== undefined || found.itemno !== undefined || found.alt !== undefined)) {
      head = i;
      cols = found;
      break;
    }
  }
  if (head < 0) return null;

  let 품번칸;
  if (cols.itemno !== undefined) {
    const 끝 = rows.findIndex((r, i) => i > head && (r ?? []).some((v) => TOTAL_ROW.test(String(v ?? ''))));
    if (품번칸되나(rows.slice(head + 1, 끝 < 0 ? rows.length : 끝).map((r) => r?.[cols.itemno]))) 품번칸 = cols.itemno;
  }
  const codeCol = cols.code ?? 품번칸 ?? cols.alt;
  if (codeCol === undefined) return null;
  const out = new Map();                  // 열쇠 → 품목
  const 꼴수 = new Map();                 // 열쇠 → (날것 코드 → 몇 번 쓰였나)
  for (let i = head + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    if (row.some((v) => TOTAL_ROW.test(String(v ?? '')))) break; // 합계 줄에서 멈춥니다
    const code = String(row[codeCol] ?? '').trim().replace(/\s+/g, ' ');
    const qty = Number(row[cols.qty]);
    if (!code || !Number.isFinite(qty)) continue;

    // 셀 병합이 풀리면 은행·주소 글귀가 마지막 품목의 이름 칸에 겹쳐 들어옵니다.
    // 그때는 이름만 비웁니다 — 줄은 진짜 제품일 수 있습니다.
    const 날이름 = String(row[cols.name] ?? '').trim().split(/\r?\n/)[0].slice(0, 40);
    const name = 글귀_.test(날이름) ? '' : 날이름;
    // 못 읽은 칸은 null 입니다. 0 으로 채우면 '공짜' 로 읽힙니다.
    const 숫자칸 = (c) => {
      if (c === undefined) return null;
      /* ⚠⚠ **빈 칸을 먼저 걸러 낸다. 이 줄을 지우지 마라.**
            Number('') 은 NaN 이 아니라 **0** 이다. 이것을 안 거르면 빈 단가·금액이
            0 으로 들어가 화면에 「0」 이 찍힌다 — 공짜로 읽힌다. 바로 윗줄에 적어 둔
            약속이 깨진다. 10-11 관리자가 쟀다: 빈 칸 하나가 「단가 0 · 금액 0」 이 됐다.
            null 이어야 화면이 「—」 로 두고 「빈칸 n」 으로 센다(js/app.js 제품표). */
      const 글 = String(row[c] ?? '').replace(/[,\s$]/g, '');
      if (!글) return null;
      const n = Number(글);
      return Number.isFinite(n) ? n : null;
    };
    const price = 숫자칸(cols.price);
    const amount = 숫자칸(cols.amount);
    // ⚠ Packing size(mm) 는 숫자가 아닙니다 —「800*400*250」 처럼 생겼습니다.
    //   숫자칸으로 읽으면 통째로 빈칸이 됩니다. 글자 그대로 담습니다.
    // 색은 숫자가 아닙니다. 글자 그대로 담습니다.
    const color = cols.color === undefined ? null
      : (String(row[cols.color] ?? '').trim().slice(0, 24) || null);
    const size = cols.size === undefined ? null
      : (String(row[cols.size] ?? '').trim().slice(0, 40) || null);
    /* ⚠ 입수 칸에는 **숫자에 단위가 붙어** 옵니다 — 「1pcs/ctn  」 꼴입니다.
         10-15 에 제헤우드 20장(품목 391줄)을 세어 보니 **349줄이 그 꼴**이고 숫자는 42줄뿐이라,
         숫자칸으로 읽으면 pcs/ctn 이 **11%** 만 찼습니다. 앞 숫자를 읽어 100% 로 채웁니다.
       ⚠ **입수 칸만 이렇게 읽습니다.** 단가·금액·부피까지 이 자로 읽지 마십시오 —
         거기 글자가 섞이면 값이 아니라 **잘못 읽은 것**이라 빈칸이 맞습니다. */
    const perCtn = 앞숫자(row[cols.perCtn]);
    const cbm = 숫자칸(cols.cbm);
    const pno = cols.pno === undefined ? null
      : (String(row[cols.pno] ?? '').trim().slice(0, 40) || null);

    /* 사장님 2026-10-11 규칙 —
       「코드열에 코드가 있다면 그 옆으로 Product model, 가격, 수량 등
         실제 발송된 제품일 때 그 열값이 코드인거야」
       코드 칸에 글자가 있다고 코드가 아닙니다. 옆 칸이 제품의 꼴을 갖춰야 코드입니다.
       합계 줄이 없는 양식에서는 서류 아래 주소·은행 글귀가 그대로 품목으로 샜습니다. */
    if (!제품줄인가(code)) continue;

    /* 맞대는 것은 **열쇠**입니다. 담는 것은 **날것**입니다.
       밑줄 꼴만 다른 두 줄은 여기서 한 줄이 됩니다 — 사장님이 보시는 것은 제품 하나입니다. */
    const 열쇠 = 코드열쇠(code);
    const 셈 = 꼴수.get(열쇠) ?? new Map();
    셈.set(code, (셈.get(code) ?? 0) + 1);
    꼴수.set(열쇠, 셈);

    const had = out.get(열쇠);
    // 같은 코드가 색깔별로 여러 줄인 양식이 있습니다 — 합쳐서 셉니다.
    // 금액은 더합니다. 단가는 줄마다 다를 수 있어, 다르면 빈칸으로 둡니다.
    if (had) {
      had.qty += qty;
      if (amount !== null) had.amount = (had.amount ?? 0) + amount;
      if (had.price !== price) had.price = null;
      // 포장 꼴도 단가와 같은 잣대입니다 — 줄마다 다르면 빈칸으로 둡니다.
      // 색은 합치지 않고 모읍니다 — 같은 코드가 색깔별로 여러 줄이면 색이 여럿입니다.
      if (color && !had.colors.includes(color)) had.colors.push(color);
      if (had.size !== size) had.size = null;
      if (had.perCtn !== perCtn) had.perCtn = null;
      if (cbm !== null) had.cbm = (had.cbm ?? 0) + cbm;
      if (had.pno !== pno) had.pno = null;
    } else out.set(열쇠, { code, name, qty, price, amount,
                          colors: color ? [color] : [], size, perCtn, cbm, pno });
  }
  /* 머리에 세울 꼴 — **많이 쓰인 꼴**입니다. 수가 같으면 먼저 본 꼴입니다(sort 가 차례를 지킵니다).
     지어낸 꼴이 아니라 서류에 적힌 꼴 가운데 하나입니다. */
  for (const [열쇠, it] of out) {
    const 셈 = [...(꼴수.get(열쇠) ?? new Map()).entries()].sort((a, b) => b[1] - a[1]);
    if (셈.length) it.code = 셈[0][0];
    // 밑줄 꼴만 달라 합쳐진 것이면 표시를 남깁니다 — 숨기면 거짓말이 됩니다.
    if (셈.length > 1) it.밑줄꼴 = 셈.map(([c]) => c);
  }
  return out.size ? [...out.values()] : null;
}

/* ── 발주서 PDF 안의 품목 ─────────────────────────────────
 * 구글 문서로 바꾸면 표가 "탭 + 칸 내용" 으로 풀립니다.
 * 칸 순서는 판마다 조금씩 다릅니다(일련번호 유무, 빈 칸 하나 더).
 * 그래서 자리를 세지 않고 **금액 → 수량 → 금액** 이 이어지는 자리를 찾습니다.
 * 그 바로 앞 두 칸이 코드·색이고, 이름은 거기서 몇 칸 더 앞을 되짚어 찾습니다.
 */

const PDF_MONEY = /^[¥$₩]\s*[\d,]+(?:\.\d+)?$/;
const PDF_INT = /^[\d,]+$/;
/* ⚠ 밑줄 꼴(`▁`·`＿`·`‗`)을 받아야 합니다 — 안 받으면 그 줄을 **통째로 버립니다.**
      날것은 안 고칩니다. 맞대는 일은 js/match.js 의 itemRows 가 코드열쇠로 합니다. */
const PDF_CODE = /^[A-Za-z0-9][A-Za-z0-9_\u2581\uFF3F\u2017\-./]{1,24}$/;
const PDF_SIZE = /^\d+\s*\*/;

export function readPdfItems(text) {
  if (!text) return null;
  const cells = String(text)
    .split('\t')
    .map((c) => c.replace(/\u00a0/g, ' ').trim());

  const out = new Map();
  let lastName = '';

  for (let i = 2; i + 2 < cells.length; i++) {
    if (!PDF_MONEY.test(cells[i])) continue;
    if (!PDF_INT.test(cells[i + 1]) || !PDF_MONEY.test(cells[i + 2])) continue;

    /* 코드는 보통 돈 칸 **두 칸 앞**입니다. 그런데 색이 「내추럴오크 / Natural Oak」 처럼
       두 칸으로 풀리는 발주서가 있어 그때는 한 칸 더 앞입니다(10-16 에 진짜 발주서로 봤습니다).
       그래서 **두 칸 앞을 먼저 보고**, 코드 꼴이 아니면 **몇 칸 더 되짚습니다.**
       ⚠ 되짚는 폭을 넓히지 마십시오 — 멀리 가면 앞 줄의 코드를 집습니다. */
    let code = '';
    for (let k = i - 2; k >= i - 5 && k >= 0; k--) {
      if (PDF_CODE.test(cells[k])) { code = cells[k]; break; }
    }
    if (!code) continue;

    // 이름은 색·코드·치수 앞에 있습니다. 색깔만 다른 이어지는 줄은
    // 앞 칸이 죄다 비어 있어, 바로 위 품목의 이름을 물려받습니다.
    let name = '';
    for (let k = i - 3; k >= i - 6 && k >= 0; k--) {
      const c = cells[k];
      if (!c || PDF_SIZE.test(c) || PDF_MONEY.test(c) || PDF_INT.test(c) || PDF_CODE.test(c)) continue;
      name = c.split(/\r?\n/)[0].trim().slice(0, 40);
      break;
    }
    if (name) lastName = name;
    else name = lastName;

    const qty = Number(cells[i + 1].replace(/,/g, ''));
    if (!Number.isFinite(qty)) continue;

    const had = out.get(code);
    if (had) had.qty += qty;
    else out.set(code, { code, name, qty });
  }

  return out.size ? [...out.values()] : null;
}

/* ── 사용자 정의 규칙 ─────────────────────────────────────
 * 파일명 규칙만으로 안 잡히는 파일을 사람이 직접 정의합니다.
 * rule = {
 *   id, matchType: 'path' | 'contains' | 'regex',
 *   match,                     // 경로(전체 일치) 또는 키워드/정규식
 *   action: 'assign' | 'exclude',
 *   vendor?, batch?, stageKey?, // action === 'assign' 일 때
 *   note?
 * }
 * 적용 순서: 패턴 규칙(등록 순) → 개별 파일 지정(가장 강함)
 */

export function ruleMatches(rule, doc) {
  const hay = `${doc.path} ${doc.name}`.normalize('NFC');
  switch (rule.matchType) {
    case 'path':
      return doc.path === rule.match;
    case 'contains':
      return hay.toLowerCase().includes(String(rule.match).toLowerCase());
    case 'regex':
      try {
        return new RegExp(rule.match, 'i').test(hay);
      } catch {
        return false;
      }
    default:
      return false;
  }
}

/** 한 파일에 적용될 규칙들을 순서대로 겹쳐 최종 판정을 냅니다. */
export function applyRules(doc, rules) {
  if (!rules || !rules.length) return doc;
  const ordered = [
    ...rules.filter((r) => r.matchType !== 'path'),
    ...rules.filter((r) => r.matchType === 'path'),
  ];
  let out = doc;
  for (const rule of ordered) {
    if (!ruleMatches(rule, doc)) continue;
    if (rule.action === 'exclude') {
      out = { ...out, excluded: true, excludedBy: rule.id ?? rule.match };
      continue;
    }
    out = {
      ...out,
      excluded: false,
      ...(rule.vendor ? { vendor: rule.vendor } : {}),
      ...(rule.batch ? { batch: rule.batch, batchBy: rule.id ?? rule.match } : {}),
      ...(rule.stageKey ? { stageKey: rule.stageKey, stageId: STAGE_BY_KEY[rule.stageKey]?.id ?? null, why: '직접 지정' } : {}),
    };
  }
  return out;
}

/** 파일명에서 규칙 후보 키워드를 뽑아 제안합니다. */
export function suggestKeyword(name) {
  const n = normalizeName(name).replace(/\.[a-z0-9]{1,6}$/i, '');
  // 날짜·괄호·연번을 걷어내고 남는 가장 긴 토막
  const cleaned = n
    .replace(/\(\d+\)/g, ' ')
    .replace(/20\d{2}[.\-_ ]?\d{2}[.\-_ ]?\d{2}/g, ' ')
    .replace(/\d{6,}/g, ' ')
    .replace(/[_\-.]+/g, ' ');
  const parts = cleaned
    .split(/\s+/)
    .map((x) => x.replace(/^\d+/, '').replace(/\d+$/, ''))
    .filter((x) => x.length >= 2);
  if (!parts.length) return n.slice(0, 20);
  return parts.sort((a, b) => b.length - a.length)[0].slice(0, 30);
}

/** 파일명에서 날짜(YYYY-MM-DD)를 추정합니다. */
export function parseDate(rawName) {
  const n = normalizeName(rawName);
  let m = /(20\d{2})[.\-_ ]?(\d{2})[.\-_ ]?(\d{2})(?!\d)/.exec(n);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /(?:^|[^\d])(2[4-9])(\d{2})(\d{2})(?!\d)/.exec(n); // 260813
  if (m) return `20${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

/**
 * 판 날짜 — 이름에 적힌 날짜 가운데 **가장 늦은 것**.
 * parseDate 는 첫 날짜만 봅니다. 「…_20260813_1차수정(26.09.02).pdf」 는 뒤엣것이 그 판의 날짜입니다.
 * 달·날이 말이 안 되면(오타 202600602 등) 날짜가 아닙니다.
 */
export function 판날짜(rawName) {
  const n = normalizeName(rawName);
  const 답 = [];
  const 더함 = (y, m, d) => { if (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31) 답.push(`${y}-${String(+m).padStart(2, '0')}-${String(+d).padStart(2, '0')}`); };
  for (const x of n.matchAll(/(?<!\d)(20\d{2})[.\-_ ]?(\d{2})[.\-_ ]?(\d{2})(?!\d)/g)) 더함(x[1], x[2], x[3]);
  for (const x of n.matchAll(/(?<![\d.\-])(2[4-9])(\d{2})(\d{2})(?!\d)/g)) 더함(`20${x[1]}`, x[2], x[3]);
  for (const x of n.matchAll(/(?<![\d.\-])(2[4-9])\.(\d{1,2})\.(\d{1,2})(?!\d)/g)) 더함(`20${x[1]}`, x[2], x[3]);
  return 답.sort().at(-1) ?? null;
}

/**
 * 수정 차례 — 원본 0 · 「수정」 1 · 「2차수정」 2 · 끝에 「최종」 이 있으면 조금 위.
 * ⚠ 「HPC-26-7차(수정)」 의 7차는 차수입니다. 숫자 앞이 `-` 면 안 봅니다. 「13차~16차 수정」 도 마찬가지.
 */
export function 수정차례(rawName) {
  const n = String(rawName ?? '').normalize('NFC');
  const m = /(?<![\d\-~])(\d{1,2})\s*차\s*수정/.exec(n);
  const 차례 = m ? Number(m[1]) : /수정|修改|revis/i.test(n) ? 1 : 0;
  return 차례 + (/최종|final/i.test(n) ? 0.5 : 0);
}

/** PI 문서번호 (예: 26-094-AMT-ZH-18 → 26-094) */
export function parseDocNo(rawName) {
  const m = /(\d{2}-\d{3})-AMT/i.exec(normalizeName(rawName));
  return m ? m[1] : null;
}

/**
 * 경로에 차수 폴더가 있으면 거기서 읽습니다 — "제헤우드/Zh-26-18차/사진.jpg" → 26-18.
 * 파일명에 차수가 있으면 그게 먼저고, 없을 때만 폴더를 봅니다.
 */
export function batchFromPath(path) {
  const parts = String(path).split('/').slice(0, -1); // 파일명은 뺍니다
  for (let i = parts.length - 1; i >= 0; i--) {
    // 폴더 이름은 사람이 직접 짓습니다. 밑줄도, 네 자리 연도도 받아 줍니다.
    // (파일명에는 이렇게까지 풀어주지 않습니다 — 날짜를 차수로 잘못 읽을 수 있어서요.)
    const seg = parts[i].replace(/_/g, '-').replace(/(^|[^\d])20(2[4-9])\s*-/g, '$1$2-');
    const got = parseBatch(seg);
    if (got) return got;
  }
  return null;
}

/* 다음 발주 차수 폴더 이름 (11-02 사장님 「다음발주 예상에 맞는 발주박스를 생성하는 발주하기+ 버튼」).
   그 거래처 차수 폴더 가운데 가장 늦은 차수의 이름 꼴(접두어·대소문자·자릿수)을 그대로 두고 번호만 하나 올립니다.
     Zh-26-30 → Zh-26-31 · zh-26-07 → zh-26-08 · Hp-26-29 → Hp-26-30
   번호는 폴더와 차수들(파일 이름으로만 아는 차수 「26-31」) 가운데 가장 늦은 것 + 1 — 폴더 없는 차수와 안 겹치게.
   해가 바뀌면(올해 > 가장 늦은 차수의 해) 같은 꼴로 올해 01 차입니다 — Zh-26-31 → (27년) Zh-27-01.
   차수 폴더가 없거나 60차를 넘으면 null(사람이 적습니다). 올해는 두 자리(26). */
export function 다음차수(이름들, 올해, 차수들 = []) {
  const 늦나 = (a, b) => !b || a.year > b.year || (a.year === b.year && a.no > b.no);
  let 끝 = null;
  for (const raw of 이름들 ?? []) {
    const name = String(raw ?? '').normalize('NFC').trim();
    const got = batchFromPath(`${name}/_`);
    if (got && 늦나(got, 끝)) 끝 = { ...got, name };
  }
  if (!끝) return null;
  let 맨끝 = 끝;
  for (const l of 차수들 ?? []) {
    const m = /^(\d{2})-(\d{2})$/.exec(String(l ?? ''));
    const got = m && { year: Number(m[1]), no: Number(m[2]) };
    if (got && 늦나(got, 맨끝)) 맨끝 = got;
  }
  const 새해 = Number(올해) % 100 > 맨끝.year;
  const year = 새해 ? Number(올해) % 100 : 맨끝.year;
  const no = 새해 ? 1 : 맨끝.no + 1;
  if (no > 60) return null;
  const m = new RegExp(`(^|\\D)((?:20)?)${String(끝.year).padStart(2, '0')}(\\s*[-_]\\s*)(0*${끝.no})(?!\\d)`).exec(끝.name);
  if (!m) return null;
  const 앞 = 끝.name.slice(0, m.index) + m[1] + m[2] + String(year).padStart(2, '0') + m[3];
  const 이름 = 앞 + String(no).padStart(m[4].length, '0') + 끝.name.slice(m.index + m[0].length).replace(/\s*\(\d+\)$/, '');
  return { name: 이름, label: `${String(year).padStart(2, '0')}-${String(no).padStart(2, '0')}` };
}

/**
 * 차수 폴더 바로 밑 하위폴더(검수·샘플)에 든 파일이면 그 갈래를 돌려줍니다.
 * "제헤우드/zh-26-07/검수/a.jpg" → SUBDIRS 의 검수. 그 밑에 폴더가 더 있어도 검수입니다.
 */
export function subdirOf(path) {
  const parts = String(path).split('/').slice(0, -1);
  for (let i = parts.length - 2; i >= 0; i--) {
    const seg = parts[i].replace(/_/g, '-').replace(/(^|[^\d])20(2[4-9])\s*-/g, '$1$2-');
    if (!parseBatch(seg)) continue;
    const next = parts[i + 1].normalize('NFC').trim();
    return SUBDIRS.find((x) => x.dir === next) ?? null;
  }
  return null;
}

/* 차수 서랍에서 올리거나 옮겨 넣는 파일 이름 (11-01 사장님 「직접 업로드 하면 해당 폴더에 저장되게」).
   칸은 이름으로 정해지니, 원래 이름은 살리고 모자란 것만 앞에 붙입니다.
     칸이 안 맞으면 「칸낱말_」, 이름 속 차수가 다르면 「26-29차_」 — 이름 속 차수가 폴더보다 이깁니다.
   검수·샘플은 폴더가 칸을 정하니 차수만 봅니다.
   붙여도 다른 칸으로 읽히면(이름에 PI·영수증·B/L 같은 센 낱말) 원래 이름 그대로 rule: true — 길 규칙(직접 지정)을 따로 씁니다. */
export const 칸낱말 = {
  order: '발주서', pi: 'PI', piReceipt: '계약금영수증', loading: '상차',
  cipl: 'CI&PL', balReceipt: '잔금영수증', bl: '선하증권',
};

/** 이 이름이 그 차수 폴더(검수·샘플이면 그 밑)에 놓였을 때 읽히는 칸·차수 — buildBatches 와 같은 셈. */
function 놓인칸(name, sub) {
  const fromName = parseBatch(name);
  let key = classify(name).key;
  if (!fromName && key === 'etc' && IMAGE_EXT.has(extOf(normalizeName(name)))) key = 'loading';
  return { key: sub ? sub : key, batch: fromName?.label ?? null };
}

export function 올릴이름(raw, stageKey, batch) {
  const 원 = String(raw ?? '').normalize('NFC').replace(/[\\/]/g, '_').trim();
  const sub = SUBDIRS.some((x) => x.key === stageKey) ? stageKey : null;
  const 맞나 = (n) => {
    const r = 놓인칸(n, sub);
    return r.key === stageKey && (!r.batch || r.batch === batch);
  };
  const 낱말 = 칸낱말[stageKey];
  const 후보 = [원, 낱말 && `${낱말}_${원}`, `${batch}차_${원}`, 낱말 && `${batch}차_${낱말}_${원}`].filter(Boolean);
  const 맞은 = 후보.find(맞나);
  return 맞은 ? { name: 맞은, rule: false } : { name: 원, rule: true };
}

/**
 * 한 발주에서 나온 서류들을 잇는 번호를 뽑습니다.
 * 차수 표기가 없어도 이 번호가 같으면 같은 발주입니다.
 */
export function orderIds(rawName) {
  const n = normalizeName(rawName);
  const out = new Set();
  // 거래처 문서번호 — F-021, SN-028
  for (const m of n.matchAll(/(?:^|[^A-Za-z0-9])([FS]N?-\d{3})(?!\d)/gi)) out.add(m[1].toUpperCase());
  // 선사 예약번호 — SOFRNQB2615115
  for (const m of n.matchAll(/(SOF[A-Z]{2,3}QB\d{6,7})/gi)) out.add(m[1].toUpperCase());
  // 원산지증명 번호 — XLTTJ26010059
  for (const m of n.matchAll(/(XLTTJ\d{8,})/gi)) out.add(m[1].toUpperCase());
  // AMT 문서번호 — 26-085
  for (const m of n.matchAll(/(\d{2}-\d{3})-AMT/gi)) out.add(m[1]);
  /* 비엘번호 — 선하증권·전신방출·원산지증명이 **같은 선적이면 같은 번호**를 답니다.
     ⚠⚠ **선사 이름을 늘어놓지 마십시오.** 10-15 에 진짜 드라이브의 비엘 파일 21장을 세어 보니
        `SOF..QB…` 말고도 `SITTAGPT2635144` · `DJSCTAO260008515` 가 나왔습니다 — 선사마다 다릅니다.
        그래서 **머리글(HBL/SHBL/MBL)에 걸어** 바로 뒤 토막을 집습니다. 선사를 몰라도 잡힙니다.
     ⚠ 머리글에 걸어 두었기에 날짜·컨테이너번호를 비엘로 잘못 읽을 일이 없습니다.
        머리글이 없는 이름(「선하증권 ZH-26-22.pdf」)에서는 **아무것도 안 집습니다** — 없는 것을
        지어내지 않습니다.
     ⚠ 비엘번호는 **잔액서류에 안 적힙니다**(선적 전에 발행되니까요). 그래서 이것만으로는
        차수를 못 정합니다 — 선적 서류 하나가 차수에 붙으면 나머지가 따라오는 끈입니다. */
  /* ⚠ 머리글을 **낱낱이 적습니다.** `[SM]?HBL` 로 줄이면 **`MBL` 이 빠집니다**(H 가 없어서).
       10-15 에 관리자가 잡았습니다 — `MBL-COSU6412345678.pdf` 가 하나도 안 걸렸습니다.
     ⚠⚠ **`BL` 두 글자만 받게 넓히지 마십시오.** 아무 말에나 걸립니다.
     ⚠ 칸띄개에 밑줄을 넣습니다 — 사장님 쪽 이름에 `SHBL_…` 이 섞입니다.
       (`normalizeName` 은 밑줄을 안 풉니다. 폴더 이름 쪽만 풉니다)
     ⚠ 뒤 토막 `[A-Z]{3,}[A-Z0-9]{5,}` 는 **그대로 두십시오** — 날짜를 막는 것이 그 부분입니다. */
  for (const m of n.matchAll(/(?:^|[^A-Za-z])(?:SHBL|MHBL|HBL|MBL)\s*[-–_]?\s*([A-Z]{3,}[A-Z0-9]{5,})/gi))
    out.add(m[1].toUpperCase());
  return [...out];
}

/**
 * 선적일. 선하증권은 "HBL-...-ING-4.29.pdf" 처럼 월.일만 적혀 옵니다.
 * 해는 파일이 올라온 시각에서 빌립니다 — 그래서 추정입니다.
 */
export function shipDate(doc) {
  const exact = parseDate(doc.name);
  if (exact) return exact;
  const m = /-[A-Z]{2,4}-(\d{1,2})\.(\d{1,2})(?!\d)/i.exec(normalizeName(doc.name));
  if (!m || !doc.mtime) return null;
  const year = new Date(doc.mtime).getFullYear();
  return `${year}-${String(Number(m[1])).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
}

const NEAR_DAYS = 7;
const NEAR_DAYS_PAPER = 14;
/** 선적 시점에 오가는 문서 — 이름에 차수가 없어도 날짜로 이을 만합니다. */
const SHIP_TIME = new Set(['bl', 'fta']);
/** 서류 안에 인보이스 날짜가 적혀 오는 것들 */
const PAPER_TIME = new Set(['pi', 'cipl']);

/** 이 서류가 오간 시점 — 이름에 날짜가 없으면 올라온 시각으로 갈음합니다. */
const whenOf = (d) => d.date ?? (d.mtime ? new Date(d.mtime).toISOString().slice(0, 10) : null);
const dayGap = (a, b) => Math.abs(new Date(a) - new Date(b)) / 86400000;

/**
 * 파일 목록 → 차수별로 묶인 구조.
 * files: [{ name, path, size, mtime, vendor }]
 */
export function buildBatches(files, rules = [], 단서 = {}, 구성일 = {}) {
  // 이번 스캔에서 본 거래처 이름들 — 파일명에서 거래처를 읽을 때 대조표로 씁니다.
  const vendors = [...new Set(files.map((f) => f.vendor).filter(Boolean))];

  const docs = [];
  const excluded = [];

  for (const f of files) {
    const 베이 = 베이지아찾기(f, vendors);
    const fromName = parseBatch(f.name) ?? 베이?.batch ?? null;
    const fromPath = fromName ? null : batchFromPath(f.path);
    const parsed = fromName ?? fromPath;

    let cls = classify(f.name);
    // 차수 폴더에 올린 사진은 상차 이미지입니다. 파일명이 해시라도 이걸로 잡힙니다.
    if (fromPath && cls.key === 'etc' && IMAGE_EXT.has(extOf(f.name)))
      cls = { key: 'loading', stage: STAGE_BY_KEY.loading.id, why: '차수 폴더에 올린 사진' };
    // 이름으로 못 가른 서류만 안의 글로 봅니다. 서버가 파일마다 한 번 떠 둔 sniff 를 씁니다 — 드라이브를 다시 안 부릅니다.
    if (cls.key === 'etc' && f.sniff) cls = 내용판별(f.sniff, 단서?.[f.vendor], 구성일.감지?.(f) ?? null) ?? cls;
    // 검수·샘플 폴더에 든 것은 이름이 무엇이든 그 칸입니다. 사진이 상차로 새지 않습니다.
    const sub = subdirOf(f.path);
    if (sub) cls = { key: sub.key, stage: null, why: `${sub.label} 폴더` };
    // 도면은 어느 칸보다 먼저 — 도면 PDF 가 발주서 칸에, 도면 그림이 검수·샘플에 섞이지 않게.
    if (도면인가(f.name, f.path)) cls = { key: DRAWING.key, stage: null, why: '도면' };

    if (베이?.key && cls.key === 'etc') cls = { key: 베이.key, stage: STAGE_BY_KEY[베이.key].id, why: '베이지아 번호표' };

    const named = 베이 ? '베이지아' : parseVendor(f.name, vendors, f);
    let doc = {
      ...f,
      // 폴더는 사람이 잘못 넣을 수 있습니다. 파일명에 근거가 있으면 그쪽이 이깁니다.
      vendor: named ?? f.vendor,
      folderVendor: f.vendor,
      misfiled: !!named && named !== f.vendor,
      display: normalizeName(f.name),
      stageKey: cls.key,
      stageId: cls.stage,
      why: cls.why,
      ...(cls.감지 ? { 감지: true } : {}),
      date: parseDate(f.name),
      docNo: parseDocNo(f.name),
      batch: parsed ? parsed.label : null,
      batchBy: fromName ? 'name' : fromPath ? 'folder' : null,
    };
    doc = applyRules(doc, rules);
    // 대표양식 구성으로 품목·번호를 채웁니다 — 판정이 끝난 뒤라야 어느 서류의 구성인지 압니다(앱이 건넵니다).
    doc = 구성일.보강?.(doc) ?? doc;
    if (doc.excluded) {
      excluded.push(doc);
      continue;
    }
    doc.ids = orderIds(doc.name);
    docs.push(doc);
  }

  // ── 같은 발주끼리 잇습니다 ──
  // 차수 표기든 문서번호든, 하나라도 겹치면 같은 발주로 봅니다.
  const parent = docs.map((_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const first = new Map();
  docs.forEach((d, i) => {
    const keys = [];
    if (d.batch) keys.push(`${d.vendor}|b:${d.batch}`);
    for (const id of d.ids) keys.push(`${d.vendor}|i:${id}`);
    for (const k of keys) {
      if (first.has(k)) union(first.get(k), i);
      else first.set(k, i);
    }
  });

  // 묶음마다 차수 이름을 정합니다 — 회원 중에 차수를 가진 게 있으면 그걸 씁니다.
  const members = new Map();
  docs.forEach((d, i) => {
    const r = find(i);
    if (!members.has(r)) members.set(r, []);
    members.get(r).push(d);
  });

  const batches = new Map();
  const unassigned = [];

  for (const group of members.values()) {
    const votes = new Map();
    for (const d of group) if (d.batch) votes.set(d.batch, (votes.get(d.batch) ?? 0) + 1);
    const label = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    // 차수 이름이 없는 묶음은 아직 발주로 못 봅니다. 미분류로 둡니다.
    if (!label) {
      unassigned.push(...group);
      continue;
    }
    for (const d of group) {
      // 자기 이름엔 차수가 없었는데 번호로 딸려온 서류입니다.
      // 자기 이름에 차수가 적혀 있으면 그것을 지킨다. 예전에는 다수결로 정한 차수를
      // 덮어써서, 한 파일에 두 차수가 묶여 오면 소수 쪽 차수가 통째로 사라졌다.
      if (d.batch) { put(d, d.batch); continue; }
      d.joinedBy = d.ids.join(', ');
      d.batch = label;
      put(d, label);
    }
  }

  // ── 아직 못 붙은 서류를 선적일로 이어봅니다 ──
  // 선하증권처럼 이름에 차수가 없는 것들입니다. 후보가 하나뿐일 때만 붙입니다.
  const stillLoose = [];
  for (const d of unassigned) {
    // 어디에 견줄지는 서류 성격에 따라 다릅니다.
    let when = null;
    let pool = null;
    let gate = NEAR_DAYS;
    let why = '';

    if (SHIP_TIME.has(d.stageKey)) {
      // 선하증권은 이름에 선적일이 적혀 옵니다. 선적 시점 문서(CI&PL)하고만 견줍니다.
      when = shipDate(d);
      pool = (b) => b.docs.filter((x) => x.stageKey === 'cipl' && x.date).map((x) => x.date);
      why = '선적일';
    } else if (PAPER_TIME.has(d.stageKey) && d.cipl?.invoiceDate) {
      // 파일명에 차수가 없는 거래처는 서류 **안**의 인보이스 날짜가 유일한 단서입니다.
      when = d.cipl.invoiceDate;
      pool = (b) => b.docs.map(whenOf).filter(Boolean);
      gate = NEAR_DAYS_PAPER;
      why = '서류에 적힌 날짜';
    }

    if (!when || !pool) {
      stillLoose.push(d);
      continue;
    }

    const ranked = [...batches.values()]
      .filter((b) => b.vendor === d.vendor)
      .map((b) => ({ b, gap: Math.min(...pool(b).map((x) => dayGap(x, when)), Infinity) }))
      .filter((x) => x.gap <= gate)
      .sort((a, b) => a.gap - b.gap);

    // 1등이 2등보다 확실히 가까울 때만 붙입니다. 비슷하면 사람이 봐야 합니다.
    const clear = ranked[0] && (!ranked[1] || ranked[1].gap - ranked[0].gap >= 2);

    // 잔액서류는 선적 수치의 근거라, 이미 제대로 붙은 게 있으면 추정으로 얹지 않습니다.
    // 이때 2등으로 떠넘기지도 않습니다 — 엉뚱한 차수에 들어가느니 미분류가 낫습니다.
    const taken =
      clear && d.stageKey === 'cipl' && ranked[0].b.docs.some((x) => x.stageKey === 'cipl' && !x.guessed);

    if (clear && !taken) {
      d.batch = ranked[0].b.batch;
      d.guessed = `${why} ${when} — 이 차수 서류와 ${Math.round(ranked[0].gap)}일 차이`;
      ranked[0].b.docs.push(d);
    } else {
      /* 못 붙였어도 **어디가 가까웠는지는 적어 둡니다.**
         사장님 10-15 — 「어느 차수에 맞는지 그 차수 이름을 같이 적으십시오」.
         붙이지는 않습니다. 보여 주기만 합니다 — 고르는 것은 사람입니다. */
      if (ranked.length) d.후보 = ranked.slice(0, 2).map((x) => ({ batch: x.b.batch, gap: Math.round(x.gap) }));
      stillLoose.push(d);
    }
  }

  const list = [...batches.values()].map(summarize);
  list.sort((a, b) => b.year - a.year || b.no - a.no || a.vendor.localeCompare(b.vendor));
  return { batches: list, unassigned: collapse(stillLoose), excluded: collapse(excluded) };

  function put(doc, label) {
    const [y, no] = label.split('-').map(Number);
    const id = `${doc.vendor}::${label}`;
    if (!batches.has(id)) batches.set(id, { id, vendor: doc.vendor, batch: label, year: y, no, docs: [] });
    batches.get(id).docs.push(doc);
  }
}

/** 차수 하나에 대해 단계별 채움 여부·진행률·이상 징후를 계산합니다. */
export function summarize(raw) {
  // 내용이 같은 파일은 한 건으로 접고 시작합니다.
  const b = { ...raw, docs: collapse(raw.docs) };

  const stages = STAGES.map((s) => ({
    ...s,
    docs: b.docs.filter((d) => d.stageKey === s.key),
  }));
  const aside = ASIDE.map((a) => ({ ...a, docs: b.docs.filter((d) => d.stageKey === a.key) }));
  const sub = SUBDIRS.map((x) => ({ ...x, docs: b.docs.filter((d) => d.stageKey === x.key) }));
  const drawing = { ...DRAWING, docs: b.docs.filter((d) => d.stageKey === DRAWING.key) };

  const done = stages.filter((s) => s.docs.length > 0).length;
  const issues = findIssues(b, stages);

  // 마지막으로 움직인 날짜
  const dates = b.docs.map((d) => d.date).filter(Boolean).sort();
  const lastDate = dates.length ? dates[dates.length - 1] : null;

  return {
    ...b,
    stages,
    aside,
    sub,
    drawing,
    done,
    total: STAGES.length,
    percent: Math.round((done / STAGES.length) * 100),
    issues,
    lastDate,
    status: done === STAGES.length ? 'done' : done === 0 ? 'empty' : 'active',
  };
}

/** 서류 흐름상 앞뒤가 안 맞는 지점을 찾아냅니다. */
export function findIssues(b, stages) {
  const out = [];
  const has = (key) => stages.find((s) => s.key === key).docs.length > 0;

  // 영수증은 있는데 원본 서류가 없는 경우
  if (has('piReceipt') && !has('pi'))
    out.push({ level: 'warn', text: 'PI 원본 없음' });
  if (has('balReceipt') && !has('cipl'))
    out.push({ level: 'warn', text: 'CI&PL 없음' });

  // 뒷단계가 앞단계를 앞질러 간 경우
  const filled = stages.filter((s) => s.docs.length > 0).map((s) => s.id);
  if (filled.length) {
    const max = Math.max(...filled);
    const gaps = [];
    for (let i = 1; i < max; i++) if (!filled.includes(i)) gaps.push(i);
    if (gaps.length)
      out.push({
        level: 'warn',
        text: `${max}단계 진행 · ${gaps.map((g) => `${g}단계`).join(', ')} 빔`,
      });
  }

  // 파일명이 가리키는 거래처와 실제 폴더가 다른 경우
  for (const d of b.docs.filter((x) => x.misfiled)) {
    out.push({
      level: 'warn',
      text: `"${d.display}" · ${d.folderVendor} 폴더 → ${d.vendor}`,
    });
  }

  // 같은 파일이 여러 벌
  for (const dup of findDuplicates(b.docs)) {
    out.push({
      level: 'info',
      text: `"${dup.display}" ${dup.count}벌${dup.byHash ? ' · 내용 같음' : ''}`,
      files: dup.files,
    });
  }

  return out;
}

/**
 * 같은 파일인지 가리는 열쇠.
 * 드라이브가 주는 md5 가 있으면 **내용**으로 봅니다 — 이름이 달라도 내용이 같으면 한 파일입니다.
 * md5 가 없으면(브라우저 수동 스캔) 이름·크기로 갈음합니다.
 */
export function dupKey(d) {
  const who = d.vendor ?? '';
  if (d.md5) return `${who}|h:${d.md5}`;
  return `${who}|n:${d.display}|${d.size ?? ''}`;
}

/**
 * 내용이 같은 파일을 한 건으로 접습니다.
 * 남는 건 사라지지 않고 copies 에 경로로 남아, 어디에 몇 벌 있는지 볼 수 있습니다.
 */
export function collapse(docs) {
  const first = new Map();
  const out = [];
  // 예전에 올라가 md5 가 없는 목록(제헤우드/분류전)은 크기까지 같은 파일이 있으면 그 사본입니다.
  const 크기 = (d) => `${d.vendor ?? ''}|${extOf(d.name ?? '')}|${d.size}`;
  const 있는 = new Map(docs.filter((d) => d.md5 && d.size).map((d) => [크기(d), dupKey(d)]));
  for (const d of [...docs].sort((a, b) => !a.md5 - !b.md5)) {
    const k = (!d.md5 && 있는.get(크기(d))) || dupKey(d);
    const head = first.get(k);
    if (head) {
      head.copies.push(d.path);
      continue;
    }
    const doc = { ...d, copies: [], byHash: !!d.md5 };
    first.set(k, doc);
    out.push(doc);
  }
  return out;
}

/** 접힌 결과에서 중복 묶음만 추려냅니다. */
export function findDuplicates(docs) {
  return docs
    .filter((d) => d.copies?.length)
    .map((d) => ({
      display: d.display,
      count: d.copies.length + 1,
      files: [d.path, ...d.copies],
      byHash: !!d.byHash,
    }));
}

/* ── 임시통합 — 벤더피아 구매발주목록 (v0.97.0, 11-02) ─────────────
   사장님 11-02 「메인페이지에 임시통합 박스를 만들어서 분석 서류의 구매사명 기준으로 박스만들어 주고 …
   26년 차수별 발주 박스만들어줘 이 자료는 실제 수입서류 없으니 해당 발주내용을 내용보기에 넣어 정리해줘」.
   서버(sync.gs 임시발주_)가 `중국/26년 수입/` 의 구매발주목록 엑셀을 구매사명마다 한 문서로 적고, 여기서 차수로 묶습니다.
   줄 하나 = 임시칸 차례의 글자 13개(서버가 그대로 떠 둔 것). */
export const 임시칸 = ['PO번호', '구매발주명', '내자/외자 구분', '입고창고', '발주일', '입고일', '단품코드', '단품명', '발주수량', '입고수량', '단가', '금액', '입고여부'];
const 임시자리 = Object.fromEntries(임시칸.map((k, i) => [k, i]));

const 임시수 = (v) => {
  const n = Number(String(v ?? '').replace(/[,\s원₩]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const 임시셈 = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US');

/**
 * 구매사명 하나의 줄들 → 차수 묶음. **PO번호 하나 = 차수 하나**(사장님 11-02 「A열의 po번호별 묶음이 한 차수 입니다」).
 * 제목은 그 PO 의 발주명 그대로, 차례는 발주일 늦은 것 먼저(같으면 PO번호 큰 것 먼저).
 * 표(내용보기)는 그 PO 의 줄만 — 원본처럼 PO번호·발주명·발주일을 첫 줄에만, 끝에 합계줄 — { name, rows:[{c}], h:1, f }.
 */
export function 임시발주묶기(vendor, rows) {
  const pos = new Map();
  for (const r of rows ?? []) {
    const c = r.c ?? r;
    const po = String(c[임시자리.PO번호] ?? '').trim();
    if (!po) continue;
    if (!pos.has(po)) pos.set(po, { po, 이름: String(c[임시자리.구매발주명] ?? '').trim(), 구분: String(c[임시자리['내자/외자 구분']] ?? '').trim(),
      발주일: String(c[임시자리.발주일] ?? '').trim(), 입고일: String(c[임시자리.입고일] ?? '').trim(), 줄: [] });
    pos.get(po).줄.push(c);
  }
  const PO수 = (p) => Number(p.po) || 0;
  return [...pos.values()]
    .sort((a, b) => b.발주일.localeCompare(a.발주일) || PO수(b) - PO수(a) || b.po.localeCompare(a.po))
    .map((p) => {
      const { 줄, ...q } = p;
      return {
        id: `임시:${vendor}::${p.po}`,
        vendor,
        batch: p.po,
        제목: p.이름 || `PO ${p.po}`,
        po: { ...q, 줄수: 줄.length,
          금액: 줄.reduce((n, c) => n + 임시수(c[임시자리.금액]), 0),
          입고: 줄.every((c) => /^y/i.test(String(c[임시자리.입고여부] ?? '').trim())) },
        표: 임시표([p]),
      };
    });
}

const 표칸 = ['PO번호', '구매발주명', '발주일', '입고일', '단품코드', '단품명', '발주수량', '입고수량', '단가', '금액', '입고여부'];
function 임시표(pos) {
  const 숫칸 = new Set(['발주수량', '입고수량', '단가', '금액']);
  const 합 = { 발주수량: 0, 입고수량: 0, 금액: 0 };
  const rows = [{ c: 표칸.map((k) => (k === '구매발주명' ? '발주명' : k)) }];
  for (const p of pos) {
    p.줄.forEach((c, i) => {
      for (const k of Object.keys(합)) 합[k] += 임시수(c[임시자리[k]]);
      rows.push({ c: 표칸.map((k) => {
        if (i && (k === 'PO번호' || k === '구매발주명' || k === '발주일')) return '';
        const v = String(c[임시자리[k]] ?? '').trim();
        return 숫칸.has(k) && v !== '' ? 임시셈(임시수(v)) : v;
      }) });
    });
  }
  const f = rows.length;
  rows.push({ c: 표칸.map((k) => (k === 'PO번호' ? '합계' : k in 합 ? 임시셈(합[k]) : '')) });
  return { name: '발주', rows, h: 1, f };
}
