import { describe, it, expect } from 'vitest';
import { fetchJsonFromDisk, seededRng } from './helpers/loadBook.js';
import {
  loadBook, lampList, partChapters, partCount, plotCount, chapterTitle, pages, nextRoute, prevRoute,
  splitSentences, chapterRaw, rowPlain, rowBreak, rowCouplets, allCouplets, shuffle, buildQuiz,
} from '../js/book.js';
import { PARTS, MATCH_AFTER, QUIZ_ROUND, LAMP_COUNTS } from '../js/config.js';

const book = await loadBook(fetchJsonFromDisk);
const { chapters } = book;
const isHan3 = (s) => /^[㐀-鿿]{3}$/.test(s);

describe('loadBook', () => {
  it('讀進四份資料', () => {
    expect(book.chapters).toHaveLength(18);
    expect(Object.keys(book.glossary).length).toBeGreaterThan(0);
    for (const entry of Object.values(book.glossary)) expect(entry.note).toBeTruthy();
    expect(book.daily.items).toHaveLength(3);
    expect(book.match.pairs).toHaveLength(8);
  });
  it('讀的是 js/data/ 底下的 chapters、glossary、daily、match 四個檔', async () => {
    const asked = [];
    await loadBook(async (p) => { asked.push(p); return fetchJsonFromDisk(p); });
    expect(asked.sort()).toEqual(['js/data/chapters.json', 'js/data/daily.json', 'js/data/glossary.json', 'js/data/match.json']);
  });
  it('任何一份讀不到就整個失敗（不要半套資料）', async () => {
    for (const name of ['chapters', 'glossary', 'daily', 'match']) {
      const flaky = async (p) => { if (p.includes(name)) throw new Error('404'); return fetchJsonFromDisk(p); };
      await expect(loadBook(flaky), name).rejects.toThrow();
    }
  });
});

describe('章節查詢', () => {
  it('lampList：每一頁都有一張腳印清單（role 是 lamps），性質都是 good', () => {
    expect(chapters.filter((c) => lampList(c)).map((c) => c.no)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    for (const ch of chapters) {
      expect(lampList(ch).tone, ch.id).toBe('good');
      expect(lampList(ch).items, ch.id).toHaveLength(LAMP_COUNTS[ch.no - 1]);
      expect(lampList(ch), ch.id).toBe(ch.blocks[0]);
    }
    // role 不是 lamps 的清單不算腳印；沒有清單的頁回 null
    expect(lampList({ blocks: [{ type: 'list', role: 'plain-list', items: [] }] })).toBeNull();
    expect(lampList({ blocks: [{ type: 'passage', raw: '句', plain: '白話' }] })).toBeNull();
  });
  it('partChapters：八篇各有哪幾頁（長的幾篇分成兩三頁）', () => {
    const want = [[1], [2, 3, 4], [5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15], [16], [17, 18]];
    want.forEach((nos, i) => {
      expect(partChapters(chapters, i + 1).map((c) => c.no), `第 ${i + 1} 篇〈${PARTS[i]}〉`).toEqual(nos);
    });
    expect(want.flat()).toEqual(chapters.map((c) => c.no)); // 每一頁都屬於某一篇，沒有漏掉
    expect(partChapters(chapters, 0)).toEqual([]);
    expect(partChapters(chapters, 9)).toEqual([]);
  });
  it('partChapters 看的是 part，不是頁次', () => {
    const tiny = [{ no: 1, part: 1 }, { no: 2, part: 2 }, { no: 3, part: 2 }, { no: 4, part: 3 }];
    expect(partChapters(tiny, 2).map((c) => c.no)).toEqual([2, 3]);
    expect(partChapters(tiny, 3).map((c) => c.no)).toEqual([4]);
    expect(partCount(tiny)).toBe(3); // 篇數，不是頁數
    expect(plotCount(tiny)).toBe(4);
  });
  it('partCount 是篇數（8）；plotCount 是「一步一腳印」的格數：一篇一格，加上「古今對照」（9）', () => {
    expect(partCount(chapters)).toBe(8);
    expect(partCount(chapters)).toBe(PARTS.length);
    expect(plotCount(chapters)).toBe(9);
  });
  it('chapterTitle：分成幾頁的篇，頁名帶著（一）（二）（三）；只有一頁的篇就是篇名', () => {
    expect(chapters.map(chapterTitle)).toEqual([
      '總敘',
      '入則孝（一）', '入則孝（二）', '入則孝（三）',
      '出則弟（一）', '出則弟（二）',
      '謹（一）', '謹（二）', '謹（三）',
      '信（一）', '信（二）', '信（三）',
      '汎愛眾（一）', '汎愛眾（二）', '汎愛眾（三）',
      '親仁',
      '餘力學文（一）', '餘力學文（二）',
    ]);
    expect(new Set(chapters.map(chapterTitle)).size).toBe(18); // 十八頁的頁名都不一樣
  });
  it('chapterTitle：資料裡有 seq 的頁才加上序號', () => {
    expect(chapterTitle({ title: '甲', seq: '二' })).toBe('甲（二）');
    expect(chapterTitle({ title: '甲' })).toBe('甲');
  });
  it('chapterRaw 是整頁原文', () => {
    expect(chapterRaw(chapters[0])).toBe('弟子規，聖人訓；首孝弟，次謹信。汎愛眾，而親仁；有餘力，則學文。');
    expect(chapterRaw(chapters[1])).toMatch(/^父母呼，應勿緩；父母命，行勿懶。.*居有常，業無變。$/);
    expect(chapterRaw(chapters[17])).toMatch(/^房室清，牆壁淨；几案潔，筆硯正。.*勿自暴，勿自棄；聖與賢，可馴致。$/);
    // 有段落的頁（這本書沒有，函式仍然支援）：段落和清單照順序接起來
    expect(chapterRaw({ blocks: [{ type: 'passage', raw: '甲。' }, { type: 'list', items: [{ raw: '乙。' }, { raw: '丙。' }] }] })).toBe('甲。乙。丙。');
  });
});

describe('頁序', () => {
  it('第 1–18 頁 → 古今對照 → 一步一腳印，共 20 頁', () => {
    const p = pages(chapters);
    expect(p).toHaveLength(20);
    expect(p).toEqual([...Array.from({ length: 18 }, (_, i) => `ch/${i + 1}`), 'match', 'land']);
  });
  it('古今對照接在第 MATCH_AFTER 頁（第 18 頁，全文的最後一頁）後面，不看頁的類型', () => {
    expect(MATCH_AFTER).toBe(18);
    expect(chapterTitle(chapters[MATCH_AFTER - 1])).toBe('餘力學文（二）');
    const p = pages(chapters);
    expect(p[p.indexOf('match') - 1]).toBe(`ch/${MATCH_AFTER}`);
    // 類型怎麼寫都一樣
    const plain = Array.from({ length: 18 }, (_, i) => ({ no: i + 1, kind: i < 3 ? 'evil' : 'text' }));
    expect(pages(plain)).toEqual(pages(chapters));
    expect(pages(plain).filter((r) => r === 'match')).toHaveLength(1);
  });
  it('nextRoute', () => {
    expect(nextRoute(chapters, '')).toBe('ch/1'); // 封面的下一頁
    expect(nextRoute(chapters, 'ch/9')).toBe('ch/10');
    expect(nextRoute(chapters, 'ch/17')).toBe('ch/18');
    expect(nextRoute(chapters, 'ch/18')).toBe('match');
    expect(nextRoute(chapters, 'match')).toBe('land');
    expect(nextRoute(chapters, 'land')).toBeNull();
    for (const route of ['toc', 'quiz', 'daily', 'about']) expect(nextRoute(chapters, route), route).toBeNull(); // 不在頁序裡
    expect(nextRoute(chapters, 'ch/19')).toBeNull(); // 沒有這一頁
  });
  it('prevRoute', () => {
    expect(prevRoute(chapters, 'ch/1')).toBe(''); // 回封面
    expect(prevRoute(chapters, 'ch/18')).toBe('ch/17');
    expect(prevRoute(chapters, 'match')).toBe('ch/18');
    expect(prevRoute(chapters, 'land')).toBe('match');
    expect(prevRoute(chapters, '')).toBeNull();
    for (const route of ['toc', 'quiz', 'daily', 'about']) expect(prevRoute(chapters, route), route).toBeNull();
  });
});

describe('原文處理', () => {
  it('splitSentences 依 。！？； 斷句，去掉引號，不留空字串', () => {
    expect(splitSentences('「親愛我，孝何難？親憎我，孝方賢。')).toEqual(['親愛我，孝何難？', '親憎我，孝方賢。']);
    expect(splitSentences('父母呼，應勿緩；父母命，行勿懶。')).toEqual(['父母呼，應勿緩；', '父母命，行勿懶。']);
    expect(splitSentences('讀書法，有三到：心眼口，信皆要。')).toEqual(['讀書法，有三到：心眼口，信皆要。']); // 冒號不斷句
    expect(splitSentences('')).toEqual([]);
    expect(splitSentences('沒有句尾標點')).toEqual(['沒有句尾標點']);
  });
  it('每一頁的原文斷句之後再接起來，一個字都不少', () => {
    for (const ch of chapters) expect(splitSentences(chapterRaw(ch)).join(''), ch.id).toBe(chapterRaw(ch));
  });
});

describe('一列（四句十二個字）', () => {
  const item = { raw: '父母呼，應勿緩；父母命，行勿懶。', says: ['前兩句的白話，', '後兩句的白話。'] };

  it('rowPlain：前後兩句的白話接起來，就是整列的白話', () => {
    expect(rowPlain(item)).toBe('前兩句的白話，後兩句的白話。');
    expect(rowPlain({ raw: '句' })).toBe(''); // 沒有 says 不當機
    for (const ch of chapters) {
      for (const it of lampList(ch).items) {
        expect(rowPlain(it), it.raw).toBe(it.says[0] + it.says[1]);
        expect(rowPlain(it).length, it.raw).toBeGreaterThan(10);
      }
    }
  });
  it('rowBreak：在第二個標點的後面換行（兩組各佔一行）', () => {
    expect(rowBreak(item.raw)).toBe(8);
    expect([...item.raw].slice(0, 8).join('')).toBe('父母呼，應勿緩；');
    expect(rowBreak('親愛我，孝何難？親憎我，孝方賢。')).toBe(8); // 第二個標點是問號
    expect(rowBreak('讀書法，有三到：心眼口，信皆要。')).toBe(8); // 第二個標點是冒號
  });
  it('rowBreak：找不到第二個標點、或第二個標點已經是最後一個字，就不換行（-1）', () => {
    expect(rowBreak('父母呼，應勿緩；')).toBe(-1);
    expect(rowBreak('父母呼，應勿緩')).toBe(-1);
    expect(rowBreak('沒有標點')).toBe(-1);
    for (const junk of ['', null, undefined]) expect(rowBreak(junk), String(junk)).toBe(-1);
  });
  it('書裡每一列都在第 8 個字後面換行：前後各是六個字、兩個標點', () => {
    for (const ch of chapters) {
      for (const it of lampList(ch).items) {
        expect(rowBreak(it.raw), it.raw).toBe(8);
        expect([...it.raw], it.raw).toHaveLength(16);
      }
    }
  });
  it('rowCouplets：把一列拆成兩組，各有前三字、後三字、原文、白話、接龍的題幹和句尾的標點', () => {
    expect(rowCouplets(item)).toEqual([
      { a: '父母呼', b: '應勿緩', text: '父母呼，應勿緩', say: '前兩句的白話，', lead: '父母呼，', tail: '；' },
      { a: '父母命', b: '行勿懶', text: '父母命，行勿懶', say: '後兩句的白話。', lead: '父母呼，應勿緩；父母命，', tail: '。' },
    ]);
  });
  it('rowCouplets：第二組的題幹帶著同一列的第一組；句尾是問號、冒號的列也照樣拆', () => {
    const [q1, q2] = rowCouplets({ raw: '財物輕，怨何生？言語忍，忿自泯。', says: ['甲', '乙'] });
    expect([q1.text, q1.tail, q2.text, q2.tail]).toEqual(['財物輕，怨何生', '？', '言語忍，忿自泯', '。']);
    expect(q2.lead).toBe('財物輕，怨何生？言語忍，');
    const [c1] = rowCouplets({ raw: '讀書法，有三到：心眼口，信皆要。', says: ['甲', '乙'] });
    expect([c1.text, c1.tail]).toEqual(['讀書法，有三到', '：']);
  });
  it('rowCouplets：不是四句的列回空陣列；沒有 says 時白話是空字串', () => {
    expect(rowCouplets({ raw: '父母呼，應勿緩；' })).toEqual([]);
    expect(rowCouplets({ raw: '' })).toEqual([]);
    expect(rowCouplets({})).toEqual([]);
    expect(rowCouplets({ raw: '一，二；三，四；五，六。' })).toEqual([]);
    expect(rowCouplets({ raw: item.raw }).map((c) => c.say)).toEqual(['', '']);
  });
});

describe('allCouplets：全書的 180 組', () => {
  const all = allCouplets(chapters);

  it('共 180 組，照原文的順序；每一組加上句尾的標點接起來，就是全文', () => {
    expect(all).toHaveLength(180);
    expect(all.map((c) => c.text + c.tail).join('')).toBe(chapters.map(chapterRaw).join(''));
  });
  it('每一組：前後各三個字，有白話，記著是哪一篇、哪一列', () => {
    for (const c of all) {
      expect(isHan3(c.a) && isHan3(c.b), c.text).toBe(true);
      expect(c.text, c.key).toBe(`${c.a}，${c.b}`);
      expect(c.say.trim().length, c.text).toBeGreaterThan(0);
      expect(c.raw, c.key).toContain(c.text);
      expect(c.raw.startsWith(c.lead), c.key).toBe(true);
      expect(c.raw, c.key).toContain(`${c.lead}${c.b}${c.tail}`);
    }
    expect(new Set(all.map((c) => c.key)).size).toBe(180);
    expect(all[0].key).toBe('ch01-0-0');
    expect(all[1].key).toBe('ch01-0-1');
    expect(all.at(-1).key).toBe('ch18-5-1');
    expect(all.at(-1).text).toBe('聖與賢，可馴致');
  });
  it('每一組帶著那一列的補充說明（note）：同一列的兩組一樣；沒有說明的列是空字串', () => {
    for (const ch of chapters) {
      lampList(ch).items.forEach((item, row) => {
        const pair = all.filter((c) => c.key.startsWith(`${ch.id}-${row}-`));
        expect(pair, `${ch.id}｜${item.raw}`).toHaveLength(2);
        for (const c of pair) expect(c.note, c.key).toBe(item.note || '');
      });
    }
    expect(all.every((c) => typeof c.note === 'string')).toBe(true);
    expect(all.some((c) => c.note !== '')).toBe(true);
    expect(all.some((c) => c.note === '')).toBe(true);
    // 有說明的組數，正好是有說明的列數乘以二
    const noted = chapters.flatMap((ch) => lampList(ch).items).filter((item) => item.note).length;
    expect(all.filter((c) => c.note !== '')).toHaveLength(noted * 2);
  });
  it('各篇的組數：總敘只有 4 組，其他篇都超過一回合的題數', () => {
    const counts = PARTS.map((_, i) => all.filter((c) => c.part === i + 1).length);
    expect(counts).toEqual([4, 28, 22, 34, 30, 30, 8, 24]);
    expect(counts.filter((n) => n < QUIZ_ROUND)).toEqual([4]);
  });
  it('題目不會撞在一起：每一組的原文、後三字、白話、接龍的題幹，全書都不重複', () => {
    for (const field of ['text', 'b', 'say', 'lead']) {
      expect(new Set(all.map((c) => c[field])).size, field).toBe(180);
    }
  });
  it('前三字只有「不如人」重複（「不如人，當自礪」「不如人，勿生戚」），兩組都是各自那一列的第二組，題幹不一樣', () => {
    const seen = new Map();
    for (const c of all) seen.set(c.a, [...(seen.get(c.a) || []), c]);
    const repeated = [...seen.values()].filter((list) => list.length > 1);
    expect(repeated.map((list) => list.map((c) => c.text))).toEqual([['不如人，當自礪', '不如人，勿生戚']]);
    const [x, y] = repeated[0];
    expect([x.key, y.key]).toEqual(['ch11-4-1', 'ch11-5-1']);
    expect(x.lead).toBe('唯德學，唯才藝；不如人，');
    expect(y.lead).toBe('若衣服，若飲食；不如人，');
  });
  it('沒有腳印清單的頁直接跳過', () => {
    const withPassage = [{ id: 'x', part: 1, blocks: [{ type: 'passage', raw: '甲，乙；丙，丁。' }] }, chapters[0]];
    expect(allCouplets(withPassage).map((c) => c.key)).toEqual(['ch01-0-0', 'ch01-0-1', 'ch01-1-0', 'ch01-1-1']);
  });
});

describe('shuffle', () => {
  it('回傳新的陣列，成員一樣，不動到原來的', () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = shuffle(list, seededRng(7));
    expect(out).not.toBe(list);
    expect(list).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...out].sort((a, b) => a - b)).toEqual(list);
  });
  it('亂數可以注入：同一個種子，順序每次都一樣；不同的種子會洗出不同的順序', () => {
    const list = Array.from({ length: 30 }, (_, i) => i);
    expect(shuffle(list, seededRng(3))).toEqual(shuffle(list, seededRng(3)));
    expect(shuffle(list, seededRng(3))).not.toEqual(shuffle(list, seededRng(4)));
    expect(shuffle(list, seededRng(3))).not.toEqual(list);
    expect(shuffle(list, () => 0.999999)).toEqual(list); // Fisher–Yates：每次都抽到自己，就是原來的順序
  });
  it('空陣列、只有一個的陣列', () => {
    expect(shuffle([])).toEqual([]);
    expect(shuffle(['甲'])).toEqual(['甲']);
  });
});

describe('buildQuiz：出一回合的題目', () => {
  const all = allCouplets(chapters);
  const byKey = new Map(all.map((c) => [c.key, c]));
  const SEEDS = [1, 2, 3, 5, 8, 13, 21, 34];

  it('一回合預設五題（QUIZ_ROUND），題目不重複', () => {
    expect(QUIZ_ROUND).toBe(5);
    for (const mode of ['chain', 'decode']) {
      const quiz = buildQuiz(chapters, mode, null, seededRng(1));
      expect(quiz, mode).toHaveLength(5);
      expect(new Set(quiz.map((q) => q.key)).size, mode).toBe(5);
    }
  });
  it('經典接龍（chain）：題幹是空格前面的原文，答案是接下去的三個字', () => {
    for (const q of buildQuiz(chapters, 'chain', null, seededRng(2), 180)) {
      const c = byKey.get(q.key);
      expect(q.mode, q.key).toBe('chain');
      expect(q.prompt, q.key).toBe(c.lead);
      expect(q.answer, q.key).toBe(c.b);
      expect(q.tail, q.key).toBe(c.tail);
      expect(isHan3(q.answer), q.key).toBe(true);
      expect(q.raw, q.key).toContain(`${q.prompt}${q.answer}${q.tail}`); // 題幹＋答案＋標點，就是那一列原文的一段
      expect([q.text, q.say, q.part], q.key).toEqual([c.text, c.say, c.part]);
      expect(q.raw, q.key).toBe(c.raw);
    }
  });
  it('每一題帶著那一列的補充說明（note）：答完後和原文、白話一起顯示；那一列沒有說明就是空字串', () => {
    for (const mode of ['chain', 'decode']) {
      const quiz = buildQuiz(chapters, mode, null, seededRng(3), 180);
      for (const q of quiz) expect(q.note, `${mode}｜${q.key}`).toBe(byKey.get(q.key).note);
      expect(quiz.some((q) => q.note !== ''), mode).toBe(true);
      expect(quiz.some((q) => q.note === ''), mode).toBe(true);
    }
    // 題目的欄位就是這些
    const [q] = buildQuiz(chapters, 'chain', null, seededRng(3));
    expect(Object.keys(q).sort()).toEqual(['answer', 'key', 'mode', 'note', 'options', 'part', 'prompt', 'raw', 'say', 'tail', 'text']);
  });
  it('資料裡沒有 note 的小書：題目的 note 是空字串，不是 undefined', () => {
    const tiny = [{ id: 't', part: 1, blocks: [{ type: 'list', role: 'lamps', items: [{ raw: '甲甲甲，乙乙乙；丙丙丙，丁丁丁。', says: ['一', '二'] }] }] }];
    expect(allCouplets(tiny).map((c) => c.note)).toEqual(['', '']);
    expect(buildQuiz(tiny, 'decode', null, seededRng(1)).map((x) => x.note)).toEqual(['', '']);
  });
  it('白話解碼（decode）：題幹是那一組的白話，答案是那一組的原文（六個字）', () => {
    for (const q of buildQuiz(chapters, 'decode', null, seededRng(2), 180)) {
      const c = byKey.get(q.key);
      expect(q.mode, q.key).toBe('decode');
      expect(q.prompt, q.key).toBe(c.say);
      expect(q.answer, q.key).toBe(c.text);
      expect(q.answer, q.key).toMatch(/^[㐀-鿿]{3}，[㐀-鿿]{3}$/);
      expect(q.raw, q.key).toContain(q.answer);
    }
  });
  it('認不得的玩法當成接龍', () => {
    for (const mode of ['xyz', undefined, null]) {
      const quiz = buildQuiz(chapters, mode, null, seededRng(1));
      expect(quiz.every((q) => q.mode === 'chain'), String(mode)).toBe(true);
      expect(quiz).toEqual(buildQuiz(chapters, 'chain', null, seededRng(1)));
    }
  });
  it('每一題四個選項，彼此不重複，答案正好出現一次', () => {
    for (const mode of ['chain', 'decode']) {
      for (const seed of SEEDS) {
        for (const q of buildQuiz(chapters, mode, null, seededRng(seed), 180)) {
          expect(q.options, `${mode}｜${q.key}`).toHaveLength(4);
          expect(new Set(q.options).size, `${mode}｜${q.key}`).toBe(4);
          expect(q.options.filter((o) => o === q.answer), `${mode}｜${q.key}`).toHaveLength(1);
        }
      }
    }
  });
  it('另外三個選項是書裡別的組：接龍是別組的後三字，解碼是別組的原文', () => {
    const pool = { chain: new Set(all.map((c) => c.b)), decode: new Set(all.map((c) => c.text)) };
    for (const mode of ['chain', 'decode']) {
      for (const q of buildQuiz(chapters, mode, null, seededRng(4), 180)) {
        for (const o of q.options) expect(pool[mode].has(o), `${mode}｜${q.key}｜${o}`).toBe(true);
      }
    }
  });
  it('選項裡答案的位置不固定', () => {
    const at = new Set(buildQuiz(chapters, 'chain', null, seededRng(6), 180).map((q) => q.options.indexOf(q.answer)));
    expect([...at].sort()).toEqual([0, 1, 2, 3]);
  });
  it('要一整輪（size 180）：全書每一組各出一題', () => {
    const quiz = buildQuiz(chapters, 'decode', null, seededRng(9), 180);
    expect(quiz).toHaveLength(180);
    expect(quiz.map((q) => q.key).sort()).toEqual(all.map((c) => c.key).sort());
    expect(buildQuiz(chapters, 'decode', null, seededRng(9), 999)).toHaveLength(180); // 要得再多，也只有 180 組
    expect(buildQuiz(chapters, 'decode', null, seededRng(9), 0)).toEqual([]);
  });
  it('parts 指定要考的篇：題目只從那幾篇出；空的或 null 是全部', () => {
    for (const seed of SEEDS) {
      expect(buildQuiz(chapters, 'chain', [2], seededRng(seed)).every((q) => q.part === 2), `種子 ${seed}`).toBe(true);
      const two = buildQuiz(chapters, 'decode', [3, 7], seededRng(seed), 180);
      expect(two).toHaveLength(22 + 8);
      expect([...new Set(two.map((q) => q.part))].sort()).toEqual([3, 7]);
    }
    expect(buildQuiz(chapters, 'chain', [], seededRng(1), 180)).toHaveLength(180);
    expect(buildQuiz(chapters, 'chain', null, seededRng(1), 180)).toHaveLength(180);
    expect(buildQuiz(chapters, 'chain', undefined, seededRng(1), 180)).toHaveLength(180);
    expect(buildQuiz(chapters, 'chain', [99], seededRng(1))).toEqual([]); // 沒有這一篇
  });
  it('一篇不滿五組時，有幾組出幾題：〈總敘〉只有 4 組，就出 4 題', () => {
    for (const mode of ['chain', 'decode']) {
      const quiz = buildQuiz(chapters, mode, [1], seededRng(1));
      expect(quiz, mode).toHaveLength(4);
      expect(quiz.map((q) => q.text).sort(), mode).toEqual(['弟子規，聖人訓', '首孝弟，次謹信', '汎愛眾，而親仁', '有餘力，則學文'].sort());
      for (const q of quiz) expect(q.options, mode).toHaveLength(4); // 選項還是四個：另外三個從全書抽
    }
    expect(buildQuiz(chapters, 'chain', [7], seededRng(1))).toHaveLength(5); // 〈親仁〉有 8 組
  });
  it('只考一篇時，另外三個選項也會從別篇抽', () => {
    const inPart1 = new Set(all.filter((c) => c.part === 1).map((c) => c.b));
    const others = SEEDS.flatMap((seed) => buildQuiz(chapters, 'chain', [1], seededRng(seed)).flatMap((q) => q.options.filter((o) => o !== q.answer)));
    expect(others.some((o) => !inPart1.has(o))).toBe(true);
  });
  it('接龍：上一句一樣的另一組不會拿來當選項（兩句「不如人」不會同時出現，免得看起來兩個都對）', () => {
    for (const seed of SEEDS) {
      const quiz = buildQuiz(chapters, 'chain', null, seededRng(seed), 180);
      const li = quiz.find((q) => q.key === 'ch11-4-1');
      const qi = quiz.find((q) => q.key === 'ch11-5-1');
      expect([li.answer, qi.answer]).toEqual(['當自礪', '勿生戚']);
      expect(li.options, `種子 ${seed}`).not.toContain('勿生戚');
      expect(qi.options, `種子 ${seed}`).not.toContain('當自礪');
      expect(li.prompt).not.toBe(qi.prompt); // 題幹帶著同一列的第一組，兩題分得出來
      // 一般的說法：每一題的錯誤選項，都不是「前三字和這一題相同」的組
      for (const q of quiz) {
        const a = byKey.get(q.key).a;
        const twins = all.filter((c) => c.a === a && c.key !== q.key).map((c) => c.b);
        for (const o of q.options) if (o !== q.answer) expect(twins, `${q.key}｜${o}`).not.toContain(o);
      }
    }
  });
  it('用只有兩列的小書看得最清楚：接龍時另一句「不如人」被排除（選項少一個），解碼時原文不同、不必排除', () => {
    const tiny = [{
      id: 't', part: 1,
      blocks: [{
        type: 'list', role: 'lamps',
        items: [
          { raw: '唯德學，唯才藝；不如人，當自礪。', says: ['甲', '乙'] },
          { raw: '若衣服，若飲食；不如人，勿生戚。', says: ['丙', '丁'] },
        ],
      }],
    }];
    const chain = buildQuiz(tiny, 'chain', null, seededRng(1)).find((q) => q.answer === '當自礪');
    expect([...chain.options].sort()).toEqual(['唯才藝', '當自礪', '若飲食'].sort()); // 全書只剩兩組可以當錯的選項
    const decode = buildQuiz(tiny, 'decode', null, seededRng(1)).find((q) => q.answer === '不如人，當自礪');
    expect([...decode.options].sort()).toEqual(['不如人，勿生戚', '不如人，當自礪', '唯德學，唯才藝', '若衣服，若飲食'].sort());
    expect(decode.prompt).toBe('乙');
  });
  it('亂數可以注入：同一個種子出的題目和選項完全一樣，不同的種子不一樣', () => {
    for (const mode of ['chain', 'decode']) {
      expect(buildQuiz(chapters, mode, [4, 5], seededRng(42)), mode).toEqual(buildQuiz(chapters, mode, [4, 5], seededRng(42)));
      expect(buildQuiz(chapters, mode, null, seededRng(42)).map((q) => q.key), mode)
        .not.toEqual(buildQuiz(chapters, mode, null, seededRng(43)).map((q) => q.key));
    }
  });
  it('沒給亂數時用 Math.random，一樣出得了題', () => {
    const quiz = buildQuiz(chapters, 'chain', [8]);
    expect(quiz).toHaveLength(5);
    for (const q of quiz) expect(q.options).toContain(q.answer);
  });
});
