import { readFileSync } from 'node:fs';

const read = (name) => JSON.parse(readFileSync(`js/data/${name}`, 'utf8'));

// 測試用：直接從磁碟讀四份資料檔
export function loadBookFromDisk() {
  return {
    chapters: read('chapters.json'),
    glossary: read('glossary.json'),
    daily: read('daily.json'),
    match: read('match.json'),
  };
}

// 注音資料（選配，不在 loadBook 的四份資料裡）
export const loadZhuyinFromDisk = () => read('zhuyin.json');
export const loadPinyinFromDisk = () => read('pinyin.json');

// 給 loadBook(fetchJson) 用的假 fetch
export const fetchJsonFromDisk = async (path) => JSON.parse(readFileSync(path, 'utf8'));

// 畫面測試用的「樣本書」：真的資料當底，只把第 3 頁〈入則孝（二）〉換成測試自己準備的內容（原文一個字都不動）。
// 書裡的每一頁都只有一張腳印清單；樣本把這一頁的第 1 列改成一個「段落」區塊、其餘 4 列留在清單裡並分成三組，
// 這樣段落的畫法（chapterView.js 的 passageBlock、「白話：開／關」）和清單分組的畫法都還測得到。
// 「選了情境題要顯示哪一句回饋」「點難詞要出現哪一條註解」「補充說明什麼時候出現」這類測試需要固定的內容；
// 書裡的白話、註解、情境題之後還會再修，畫面測試不該跟著稿子變紅。
// 稿子本身合不合規定，由 data.test.js 去守；真的資料畫不畫得出來，各個畫面測試裡另有逐頁的檢查。
export const SAMPLE = {
  no: 3,
  id: 'ch03',
  // 段落：書裡這一頁的第 1 列
  passageRaw: '事雖小，勿擅為；苟擅為，子道虧。',
  passagePlain: '樣本白話：這一段是段落的白話。',
  // 小標與各組的列數（合計 4 列）。書裡的清單都不分組，這是樣本自己加的，用來測分組的畫法
  groups: [['樣本甲組', 1], ['樣本乙組', 2], ['樣本丙組', 1]],
  // 清單各列的原文（書裡這一頁的第 2–5 列）
  rowRaws: [
    '物雖小，勿私藏；苟私藏，親心傷。',
    '親所好，力為具；親所惡，謹為去。',
    '身有傷，貽親憂；德有傷，貽親羞。',
    '親愛我，孝何難？親憎我，孝方賢。',
  ],
  // 一列的白話分前後兩句（資料的 says），畫面上接起來顯示
  rowSays: (i) => [`樣本白話：第 ${i + 1} 列的前兩句，`, `接著是第 ${i + 1} 列的後兩句。`],
  rowPlain: (i) => SAMPLE.rowSays(i).join(''),
  // 鍵 → 詞條。「擅為」「虧」在段落裡，「私藏」在清單第 1 列
  glossary: {
    '樣本-擅為': { term: '擅為', note: '樣本註解：沒有問過就自己去做。' },
    '樣本-虧': { term: '虧', note: '樣本註解：有欠缺。' },
    '樣本-私藏': { term: '私藏', note: '樣本註解：偷偷收起來。' },
  },
  passageTerms: ['擅為', '虧'], // 段落裡的兩個難詞，照原文的順序（「擅為」出現兩次，標的是第一次）
  rowTerm: '私藏',              // 清單第 1 列「物雖小，勿私藏；苟私藏，親心傷。」裡的難詞
  // 清單第 2 列附有補充說明，其他列都沒有
  noteRow: 1,
  note: '樣本說明：這一列附了一句補充。',
  scenario: {
    prompt: '樣本情境：這時你會怎麼做？',
    options: [
      { text: '樣本選項甲', reply: '樣本回饋甲' },
      { text: '樣本選項乙', reply: '樣本回饋乙' },
      { text: '樣本選項丙', reply: '樣本回饋丙' },
    ],
  },
  takeaway: '樣本：一句帶走的話。',
};

export function loadSampleBook() {
  const book = loadBookFromDisk();
  const ch = book.chapters[SAMPLE.no - 1];
  const groupOf = (i) => {
    let end = 0;
    for (const [name, size] of SAMPLE.groups) { end += size; if (i < end) return name; }
    return SAMPLE.groups.at(-1)[0];
  };
  const list = ch.blocks.find((b) => b.type === 'list');
  const [first, ...rest] = list.items;
  ch.blocks = [
    { type: 'passage', raw: first.raw, plain: SAMPLE.passagePlain, terms: ['樣本-擅為', '樣本-虧'] },
    {
      ...list,
      items: rest.map((it, i) => ({
        group: groupOf(i),
        raw: it.raw,
        says: SAMPLE.rowSays(i),
        ...(i === 0 ? { terms: ['樣本-私藏'] } : {}),
        ...(i === SAMPLE.noteRow ? { note: SAMPLE.note } : {}),
      })),
    },
  ];
  ch.scenario = SAMPLE.scenario;
  ch.takeaway = SAMPLE.takeaway;
  book.glossary = { ...book.glossary, ...SAMPLE.glossary };
  return book;
}

// 固定的亂數（mulberry32）：同一個種子每次出來的順序都一樣。「考考你」的出題、洗牌用它測
export function seededRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 記憶體版 localStorage
export function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map,
  };
}

// 一碰就丟例外的 storage（模擬無痕模式或被瀏覽器擋掉的 iframe）
export function brokenStorage() {
  const boom = () => { throw new Error('storage blocked'); };
  return { getItem: boom, setItem: boom, removeItem: boom };
}
