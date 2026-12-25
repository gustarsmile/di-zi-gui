// 書的資料：載入、頁序、原文處理。這裡的函式都不碰 DOM。
import { MATCH_AFTER, QUIZ_ROUND } from './config.js';

const DATA = 'js/data';

async function defaultFetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`讀不到 ${path}（${res.status}）`);
  return res.json();
}

export async function loadBook(fetchJson = defaultFetchJson) {
  const [chapters, glossary, daily, match] = await Promise.all([
    fetchJson(`${DATA}/chapters.json`),
    fetchJson(`${DATA}/glossary.json`),
    fetchJson(`${DATA}/daily.json`),
    fetchJson(`${DATA}/match.json`),
  ]);
  return { chapters, glossary, daily, match };
}

// 這一頁的「腳印」清單：一列是四句十二個字，走一步。每一頁都有。
// 程式裡沿用《太上感應篇》那本的名字 lamps，畫面上一律稱「腳印」「步」
export function lampList(chapter) {
  return chapter.blocks.find((b) => b.type === 'list' && b.role === 'lamps') || null;
}

// 第 part 篇的各頁（長的幾篇分成兩三頁）
export function partChapters(chapters, part) {
  return chapters.filter((c) => c.part === part);
}

// 有幾篇
export function partCount(chapters) {
  return Math.max(...chapters.map((c) => c.part));
}

// 「一步一腳印」有幾格：一篇一格，加上「古今對照」
export function plotCount(chapters) {
  return partCount(chapters) + 1;
}

// 頁名：入則孝（二）
export function chapterTitle(chapter) {
  return chapter.seq ? `${chapter.title}（${chapter.seq}）` : chapter.title;
}

// 翻頁順序：各頁依序，「古今對照」接在第 MATCH_AFTER 頁後面，最後是「一步一腳印」
export function pages(chapters) {
  const out = [];
  for (const ch of chapters) {
    out.push(`ch/${ch.no}`);
    if (ch.no === MATCH_AFTER) out.push('match');
  }
  out.push('land');
  return out;
}

// 封面（''）的下一頁是第一頁；不在頁序裡的頁（目錄、考考你、每日三問…）沒有上下頁
export function nextRoute(chapters, route) {
  const list = pages(chapters);
  if (route === '') return list[0];
  const i = list.indexOf(route);
  return i < 0 ? null : list[i + 1] ?? null;
}

export function prevRoute(chapters, route) {
  const list = pages(chapters);
  const i = list.indexOf(route);
  if (i < 0) return null;
  return i === 0 ? '' : list[i - 1];
}

// 「繼續閱讀」「回到書裡」和「‹ 回到…」要接到哪一頁；還沒開始讀是 null。
// 「一步一腳印」是看進度的地方，不算讀到哪，app.js 不會記它。但 2026-12-26 以前的版本會，
// 讀者的瀏覽器裡可能還留著停在那裡的舊紀錄：這種就接最後翻到的新頁
export function resumeRoute(chapters, store) {
  const last = store.getLast();
  if (last !== 'land') return pages(chapters).includes(last) ? last : null;
  const ch = chapters.find((c) => c.id === store.lastSeen());
  return ch ? `ch/${ch.no}` : null;
}

// 朗讀用：依 。！？； 斷成一句一句（不用 lookbehind，舊版 Safari 不支援）
export function splitSentences(text) {
  const clean = String(text || '').replace(/[「」『』\s]/g, '');
  return clean.match(/[^。！？；]+[。！？；]?/g) || [];
}

export function chapterRaw(chapter) {
  return chapter.blocks
    .map((b) => (b.type === 'list' ? b.items.map((it) => it.raw).join('') : b.raw))
    .join('');
}

// ── 一列＝四句十二個字＝兩組（「父母呼，應勿緩；」「父母命，行勿懶。」） ──

const PUNCT = /[，；。？：！]/;

// 一列的白話：前後兩組各一句，接起來就是整列的白話
export function rowPlain(item) {
  return (item.says || []).join('');
}

// 一列的原文要在第幾個字後面換行：第二個標點的後面（兩組各佔一行，像課本那樣）。找不到就回 -1
export function rowBreak(raw) {
  let seen = 0;
  const chars = [...String(raw || '')];
  for (let i = 0; i < chars.length; i += 1) {
    if (PUNCT.test(chars[i])) {
      seen += 1;
      if (seen === 2) return i + 1 < chars.length ? i + 1 : -1;
    }
  }
  return -1;
}

// 把一列拆成兩組。每一組：
//   a、b    前三個字、後三個字（不含標點）
//   text    「父母呼，應勿緩」
//   say     這一組的白話
//   lead    接龍題目裡，空格前面要顯示的原文（第二組會帶著同一列的第一組，才不會有兩句「不如人，＿＿＿」分不出來）
//   tail    空格後面的那個標點
export function rowCouplets(item) {
  const chars = [...String(item.raw || '')];
  const phrases = [];
  const marks = [];
  let cur = '';
  for (const c of chars) {
    if (PUNCT.test(c)) { phrases.push(cur); marks.push(c); cur = ''; } else cur += c;
  }
  if (phrases.length !== 4) return [];
  const [a1, b1, a2, b2] = phrases;
  return [
    { a: a1, b: b1, text: `${a1}${marks[0]}${b1}`, say: item.says?.[0] ?? '', lead: `${a1}${marks[0]}`, tail: marks[1] },
    { a: a2, b: b2, text: `${a2}${marks[2]}${b2}`, say: item.says?.[1] ?? '', lead: `${a1}${marks[0]}${b1}${marks[1]}${a2}${marks[2]}`, tail: marks[3] },
  ];
}

// 全書的 180 組，依原文的順序。「考考你」從這裡出題
export function allCouplets(chapters) {
  const out = [];
  for (const ch of chapters) {
    const list = lampList(ch);
    if (!list) continue;
    list.items.forEach((item, row) => {
      rowCouplets(item).forEach((c, k) => out.push({ ...c, key: `${ch.id}-${row}-${k}`, part: ch.part, raw: item.raw, note: item.note || '' }));
    });
  }
  return out;
}

// 洗牌（Fisher–Yates）。rng 可注入，測試時用固定的亂數
export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 出一回合的題目。mode：'chain'（經典接龍：看上一句，接下一句）或 'decode'（白話解碼：看白話，找原文）。
// parts 是要考的篇（[2, 3]）；空的或 null 就是全部。每題四個選項，其中一個是答案；
// 另外三個從全書別的組裡抽，文字不會和答案相同、彼此也不重複。
export function buildQuiz(chapters, mode, parts, rng = Math.random, size = QUIZ_ROUND) {
  const all = allCouplets(chapters);
  const pool = parts && parts.length ? all.filter((c) => parts.includes(c.part)) : all;
  const pick = (c) => (mode === 'decode' ? c.text : c.b);
  return shuffle(pool, rng).slice(0, size).map((c) => {
    const answer = pick(c);
    const others = [];
    for (const d of shuffle(all, rng)) {
      const text = pick(d);
      if (d.key === c.key || text === answer || others.includes(text)) continue;
      // 接龍：上一句一樣的另一組（兩句「不如人」）也不拿來當選項，免得看起來兩個都對
      if (mode !== 'decode' && d.a === c.a) continue;
      others.push(text);
      if (others.length === 3) break;
    }
    return {
      key: c.key,
      part: c.part,
      mode: mode === 'decode' ? 'decode' : 'chain',
      prompt: mode === 'decode' ? c.say : c.lead,
      tail: c.tail,
      answer,
      options: shuffle([answer, ...others], rng),
      text: c.text,   // 這一組的原文：父母呼，應勿緩
      raw: c.raw,     // 這一組所在的那一列（四句）：答完後整列顯示，順便複習前後句
      note: c.note,   // 那一列的補充說明（沒有就是空字串）：答完後一起顯示
      say: c.say,     // 這一組的白話
    };
  });
}
