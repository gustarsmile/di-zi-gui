import { describe, it, expect } from 'vitest';
import { loadBookFromDisk } from './helpers/loadBook.js';
import { LAMP_COUNTS, TOTAL_LAMPS, PARTS, SOURCE } from '../js/config.js';
import { allCouplets } from '../js/book.js';

const { chapters, glossary, daily, match } = loadBookFromDisk();
// 腳印清單。程式和資料裡沿用《太上感應篇》那本的名字（role: 'lamps'），畫面上一律稱「腳印」「步」
const lampsOf = (ch) => ch.blocks.find((b) => b.type === 'list' && b.role === 'lamps');
const rowsOf = (ch) => ch.blocks.flatMap((b) => (b.type === 'list' ? b.items : [b]));
const rawOf = (ch) => rowsOf(ch).map((t) => t.raw).join('');
const allRows = chapters.flatMap((c) => rowsOf(c).map((row) => ({ id: c.id, row })));
const bare = (s) => s.replace(/[，。；：、！？「」『』…\s]/g, '');
const HAN = '[㐀-鿿]';
// 一列的樣子：三字，三字；三字，三字。（中間可以是分號、問號、冒號，句尾可以是句號、問號）
const ROW_SHAPE = new RegExp(`^${HAN}{3}，${HAN}{3}[；？：]${HAN}{3}，${HAN}{3}[。？]$`);
const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
// 8–99 的中文數字（清單的名目「二十四句」用）
const cn = (n) => (n < 10 ? CN[n] : `${n >= 20 ? CN[Math.floor(n / 10)] : ''}十${CN[n % 10]}`);

describe('章節結構', () => {
  it('18 頁，編號與 id 連續', () => {
    expect(chapters).toHaveLength(18);
    chapters.forEach((ch, i) => {
      expect(ch.no).toBe(i + 1);
      expect(ch.id).toBe(`ch${String(i + 1).padStart(2, '0')}`);
      expect(ch.title, ch.id).toBeTruthy();
      expect(ch.subtitle, ch.id).toBeTruthy();
      expect(ch.art, ch.id).toMatch(/\.webp$/);
      expect(ch.alt, ch.id).toBeTruthy();
    });
  });

  it('頁的類型：第一頁是 intro，最後一頁是 end，中間十六頁都是 deeds', () => {
    expect(chapters.map((c) => c.kind)).toEqual(['intro', ...Array(16).fill('deeds'), 'end']);
  });

  it('八篇分成 18 頁：總敘 1、入則孝 3、出則弟 2、謹 3、信 3、汎愛眾 3、親仁 1、餘力學文 2；頁名就是篇名', () => {
    expect(PARTS).toEqual(['總敘', '入則孝', '出則弟', '謹', '信', '汎愛眾', '親仁', '餘力學文']);
    expect(new Set(PARTS).size).toBe(8);
    expect(chapters.map((c) => c.part)).toEqual([1, 2, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 8, 8]);
    for (const ch of chapters) expect(ch.title, ch.id).toBe(PARTS[ch.part - 1]);
    expect(PARTS.map((_, i) => chapters.filter((c) => c.part === i + 1).length)).toEqual([1, 3, 2, 3, 3, 3, 1, 2]);
  });

  it('同一篇的頁排在一起，篇次只增不減', () => {
    for (let i = 1; i < chapters.length; i += 1) {
      const step = chapters[i].part - chapters[i - 1].part;
      expect(step === 0 || step === 1, chapters[i].id).toBe(true);
    }
  });

  it('分成幾頁的篇，各頁依序標著 seq（一、二、三）；只有一頁的篇（總敘、親仁）沒有 seq', () => {
    PARTS.forEach((name, i) => {
      const list = chapters.filter((c) => c.part === i + 1);
      if (list.length === 1) expect(list[0].seq, name).toBeUndefined();
      else expect(list.map((c) => c.seq), name).toEqual(['一', '二', '三'].slice(0, list.length));
    });
    expect(chapters.filter((c) => !c.seq).map((c) => c.title)).toEqual(['總敘', '親仁']);
    for (const ch of chapters) expect(ch.partName, ch.id).toBeUndefined();
  });

  it('每一頁正好一個區塊：腳印清單（list／lamps）；資料裡沒有段落（passage），也沒有 virtue 欄位', () => {
    for (const ch of chapters) {
      expect(ch.blocks, ch.id).toHaveLength(1);
      expect(ch.blocks[0].type, ch.id).toBe('list');
      expect(ch.blocks[0].role, ch.id).toBe('lamps');
      expect(ch.blocks[0].items.length, ch.id).toBeGreaterThan(0);
      expect(ch.virtue, ch.id).toBeUndefined();
    }
  });
});

describe('腳印清單', () => {
  it('每一頁都有腳印：各頁的步數和 config 的 LAMP_COUNTS 一致，合計 90 步', () => {
    const counts = chapters.map((c) => lampsOf(c)?.items.length ?? 0);
    expect(counts).toEqual([2, 4, 5, 5, 5, 6, 5, 6, 6, 5, 6, 4, 5, 5, 5, 4, 6, 6]);
    expect(counts).toEqual(LAMP_COUNTS);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(TOTAL_LAMPS);
    expect(TOTAL_LAMPS).toBe(90);
    expect(chapters.every((c) => lampsOf(c))).toBe(true);
  });

  it('清單的性質（tone）都是 good；名目寫的句數等於列數乘以四，每一頁的說明都一樣（四句走一步）', () => {
    for (const c of chapters) {
      const list = lampsOf(c);
      expect(list.tone, c.id).toBe('good');
      expect(list.name, c.id).toBe(`${cn(list.items.length * 4)}句`);
      expect(typeof list.nameNote === 'string' && list.nameNote.trim().length > 0, c.id).toBe(true);
      expect(list.nameNote, c.id).toBe(lampsOf(chapters[0]).nameNote);
      expect(Object.keys(list).sort(), c.id).toEqual(['items', 'name', 'nameNote', 'role', 'tone', 'type']);
    }
    expect(lampsOf(chapters[0]).name).toBe('八句');
    expect(lampsOf(chapters[5]).name).toBe('二十四句');
    // 沒有《太上感應篇》《陰騭文》那兩本的 evil、story、guard
    expect([...new Set(chapters.map((c) => lampsOf(c).tone))]).toEqual(['good']);
  });

  it('一列是四句十二個字：三字，三字；三字，三字。', () => {
    expect(allRows).toHaveLength(90);
    const bad = allRows.filter(({ row }) => !ROW_SHAPE.test(row.raw)).map(({ id, row }) => `${id}｜${row.raw}`);
    expect(bad, '樣子不對的列').toEqual([]);
    for (const { row } of allRows) expect([...bare(row.raw)], row.raw).toHaveLength(12);
  });

  it('全書 90 列、360 句、1080 個字（和 config 的 SOURCE.chars 一致）', () => {
    const text = chapters.map(rawOf).join('');
    expect([...bare(text)]).toHaveLength(1080);
    expect(SOURCE.chars).toBe(1080);
    expect(text.split(/[，；。？：]/).filter(Boolean)).toHaveLength(360);
    expect(allCouplets(chapters)).toHaveLength(180); // 「考考你」從這 180 組出題
  });

  it('同一列不會出現兩次', () => {
    expect(new Set(allRows.map(({ row }) => row.raw)).size).toBe(90);
  });

  it('每一列的白話分成前後兩句（says），各對著前兩句、後兩句原文；沒有 plain 欄位', () => {
    const bad = [];
    for (const { id, row } of allRows) {
      const ok = Array.isArray(row.says) && row.says.length === 2 && row.says.every((s) => typeof s === 'string' && s.trim().length > 0 && s === s.trim());
      if (!ok) bad.push(`${id}｜${row.raw}`);
      expect(row.plain, `${id}｜${row.raw}`).toBeUndefined();
    }
    expect(bad, '白話不完整的列').toEqual([]);
  });

  it('兩句白話接起來是完整的句子：後一句以句號、問號、驚嘆號或下引號收尾', () => {
    const bad = allRows.filter(({ row }) => !/[。？！」]$/.test(row.says[1])).map(({ id, row }) => `${id}｜${row.says[1]}`);
    expect(bad).toEqual([]);
    const loose = allRows.filter(({ row }) => !/[。？！」，；：]$/.test(row.says[0])).map(({ id, row }) => `${id}｜${row.says[0]}`);
    expect(loose, '前一句沒有標點收尾，接起來會黏在一起').toEqual([]);
  });

  it('列的欄位只有 raw、says，以及選配的 terms、note：沒有分組（group）、故事（story）', () => {
    for (const { id, row } of allRows) {
      const extra = Object.keys(row).filter((k) => !['raw', 'says', 'terms', 'note'].includes(k));
      expect(extra, `${id}｜${row.raw}`).toEqual([]);
      if ('terms' in row) expect(Array.isArray(row.terms) && row.terms.length > 0, `${id}｜${row.raw}`).toBe(true);
      if ('note' in row) expect(typeof row.note === 'string' && row.note.trim().length > 0, `${id}｜${row.raw}`).toBe(true);
    }
    // 一頁最多六列，不必分組（同系列的規矩是超過 12 列才分）
    expect(Math.max(...LAMP_COUNTS)).toBeLessThanOrEqual(12);
  });

  it('帶著古代生活和禮制的句子都附有說明（「關於本書」說：照原文翻譯，並在旁邊用一句話說明背景，或是換成今天的例子）', () => {
    // 「關於本書」舉的五個例子：作揖跪拜、下馬下車、嘗湯藥、守喪三年、家裡的僕人
    const sensitive = ['揖深圓，拜恭敬', '騎下馬，乘下車', '藥先嘗', '喪三年', '待婢僕'];
    const rows = allRows.map(({ row }) => row);
    for (const s of sensitive) expect(rows.some((r) => r.raw.includes(s)), `原文裡找不到「${s}」`).toBe(true);
    expect(sensitive.filter((s) => !rows.find((r) => r.raw.includes(s)).note), '沒有說明的句子').toEqual([]);
    // 「號泣隨，撻無怨」（挨打）也要有說明；說明怎麼寫由稿子決定，這裡只守「有寫」
    expect(rows.find((r) => r.raw.includes('撻無怨')).note, '「撻無怨」沒有說明').toBeTruthy();
  });

  it('說明裡提到「有的本子作『某某』」的地方：引的那幾個字是別的本子的寫法，書裡的原文沒有（沒有寫反）', () => {
    const text = chapters.map(rawOf).join('');
    for (const { id, row } of allRows) {
      for (const m of (row.note || '').matchAll(/有的本子作「([^」]+)」/g)) {
        expect(text, `${id}｜${row.raw}｜說別的本子作「${m[1]}」，可是書裡的原文就是這樣寫`).not.toContain(m[1]);
      }
      // 「甲」有的本子作「乙」：甲要是這一列原文裡真的有的字
      for (const m of (row.note || '').matchAll(/「([^」]+)」有的本子作「/g)) {
        expect(row.raw, `${id}｜說明引的「${m[1]}」不在這一列的原文裡`).toContain(m[1]);
      }
    }
  });
});

describe('導讀、情境題、帶走的一句話', () => {
  it('每一頁都有副題、導讀、插圖說明和一句帶走的話', () => {
    const missing = [];
    for (const c of chapters) {
      for (const field of ['subtitle', 'lead', 'alt', 'takeaway']) {
        if (typeof c[field] !== 'string' || !c[field].trim()) missing.push(`${c.id}.${field}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('副題各不相同（同一篇的幾頁靠副題分辨）', () => {
    expect(new Set(chapters.map((c) => c.subtitle)).size).toBe(18);
  });

  it('每一頁一題情境題：三個選項，各有選項文字與回饋', () => {
    const bad = [];
    for (const c of chapters) {
      const s = c.scenario;
      const ok = s && s.prompt && Array.isArray(s.options) && s.options.length === 3 && s.options.every((o) => o.text && o.reply);
      if (!ok) bad.push(c.id);
    }
    expect(bad, '情境題不完整的頁').toEqual([]);
  });

  it('導讀、情境題的回饋裡用「」引的三字句（〈篇名〉以外），都是書裡真的有的句子', () => {
    const text = chapters.map(rawOf).join('');
    const quoted = [];
    for (const c of chapters) {
      const where = [c.lead, c.takeaway, c.scenario.prompt, ...c.scenario.options.flatMap((o) => [o.text, o.reply])].join('\n');
      // 只看「三字，三字」這種樣子的引文（連標點一起比）
      for (const m of where.matchAll(new RegExp(`「(${HAN}{3}(?:[，；。？：]${HAN}{3})+)[，；。？：]?」`, 'g'))) quoted.push([c.id, m[1]]);
    }
    expect(quoted.length, '至少引到幾句（不然這條檢查等於沒檢查）').toBeGreaterThan(3);
    expect(quoted.filter(([, q]) => !text.includes(q)).map(([id, q]) => `${id}｜${q}`), '引的句子和原文不一樣').toEqual([]);
  });

  it('各列的補充說明、難詞註解裡用「」引的三字句也一樣（說「別的本子作某某」的那種除外）', () => {
    const text = chapters.map(rawOf).join('');
    const notes = [
      ...allRows.filter(({ row }) => row.note).map(({ id, row }) => [`${id}｜${row.raw}`, row.note]),
      ...Object.entries(glossary).map(([key, entry]) => [`註解「${key}」`, entry.note]),
    ];
    const wrong = [];
    for (const [where, note] of notes) {
      // 前面緊接著「作」的是別的本子的寫法（有的本子作「…」、又作「…」），不是這本書的原文
      for (const m of note.matchAll(new RegExp(`(.?)「(${HAN}{3}(?:[，；。？：]${HAN}{3})+)[，；。？：]?」`, 'g'))) {
        if (m[1] !== '作' && !text.includes(m[2])) wrong.push(`${where}｜${m[2]}`);
      }
    }
    expect(wrong, '引的句子和原文不一樣').toEqual([]);
  });
});

describe('註解', () => {
  it('每個詞條都有 term 與 note', () => {
    expect(Object.keys(glossary).length).toBeGreaterThan(0);
    for (const [key, entry] of Object.entries(glossary)) {
      expect(entry.term, key).toBeTruthy();
      expect(entry.note, key).toBeTruthy();
      expect(Object.keys(entry).sort(), key).toEqual(['note', 'term']);
    }
  });

  it('詞條的鍵是那個詞，或「詞-意思」（同一個字在不同句子裡有不同的意思）', () => {
    for (const [key, entry] of Object.entries(glossary)) {
      expect(key === entry.term || key.startsWith(`${entry.term}-`), key).toBe(true);
      expect(entry.term, key).toMatch(new RegExp(`^${HAN}+$`));
    }
  });

  it('各列引用的詞條都存在，而且那個詞真的出現在該列原文裡；同一列不會重複引用同一條', () => {
    for (const { id, row } of allRows) {
      for (const key of row.terms || []) {
        expect(glossary[key], `${id} 引用了不存在的詞條「${key}」`).toBeTruthy();
        expect(row.raw, `${id}｜詞條「${key}」不在這列原文裡`).toContain(glossary[key].term);
      }
      expect(new Set(row.terms || []).size, `${id}｜${row.raw}`).toBe((row.terms || []).length);
    }
  });

  it('每個詞條至少被引用一次（沒有孤兒詞條）', () => {
    const used = new Set(allRows.flatMap(({ row }) => row.terms || []));
    for (const key of Object.keys(glossary)) expect(used.has(key), `詞條「${key}」沒有被用到`).toBe(true);
  });
});

describe('每日三問', () => {
  it('三項，各有名稱與一句提問：對家人、對自己、對別人', () => {
    expect(daily.items).toHaveLength(3);
    expect(daily.items.map((it) => it.name)).toEqual(['對家人', '對自己', '對別人']);
    daily.items.forEach((it, i) => {
      expect(typeof it.ask === 'string' && it.ask.trim().length > 0, `第 ${i + 1} 項`).toBe(true);
      expect(Object.keys(it).sort(), `第 ${i + 1} 項`).toEqual(['ask', 'name']);
    });
    expect(new Set(daily.items.map((it) => it.ask)).size).toBe(3);
  });

  it('有引文、導言、三種結語和「累積」的說明', () => {
    for (const text of [daily.quote, daily.intro, daily.closing.none, daily.closing.some, daily.closing.all, daily.totalNote]) {
      expect(typeof text === 'string' && text.trim().length > 0).toBe(true);
    }
  });

  it('引文是原文裡連著的幾句：字和斷句都和原文一樣，每一句三個字', () => {
    const text = chapters.map(rawOf).join('');
    expect(bare(daily.quote).length).toBeGreaterThanOrEqual(6);
    expect(bare(text)).toContain(bare(daily.quote));
    const phrases = daily.quote.split(/[，；。？：]/).filter(Boolean);
    for (const p of phrases) expect(p, p).toMatch(new RegExp(`^${HAN}{3}$`));
    const mine = text.split(/[，；。？：]/).filter(Boolean);
    const at = mine.indexOf(phrases[0]);
    expect(mine.slice(at, at + phrases.length)).toEqual(phrases);
  });

  it('引文連標點都和原文一樣（只有句尾那一個標點可以不同：單獨引出來時收成句號）', () => {
    const core = daily.quote.replace(/[，。；：、！？]$/, '');
    expect(core.length).toBeGreaterThan(10);
    expect(chapters.map(rawOf).join('')).toContain(core);
  });

  it('導言、結語、「累積」的說明裡用「」引的三字句，都是書裡真的有的句子', () => {
    const text = chapters.map(rawOf).join('');
    const where = [daily.intro, daily.closing.none, daily.closing.some, daily.closing.all, daily.totalNote, ...daily.items.map((it) => it.ask)].join('\n');
    for (const m of where.matchAll(new RegExp(`「(${HAN}{3}(?:[，；。？：]${HAN}{3})+)[，；。？：]?」`, 'g'))) {
      expect(text, m[1]).toContain(m[1]);
    }
  });
});

describe('古今對照', () => {
  it('八組，id 不重複；每組有原文、白話和今天的例子，另有開頭與完成時的說明', () => {
    expect(match.pairs).toHaveLength(8);
    expect(new Set(match.pairs.map((p) => p.id)).size).toBe(8);
    for (const p of match.pairs) {
      expect(p.id, JSON.stringify(p)).toBeTruthy();
      for (const field of ['raw', 'plain', 'now']) expect(p[field], `${p.id}.${field}`).toBeTruthy();
    }
    // 同一句不能出現在兩組裡（不然配對的時候有兩個「對」的答案）
    expect(new Set(match.pairs.map((p) => p.raw)).size).toBe(8);
    expect(new Set(match.pairs.map((p) => p.now)).size).toBe(8);
    expect(match.lead).toBeTruthy();
    expect(match.done).toBeTruthy();
  });

  it('每一組的原文（raw）都是書裡的一組（兩句六個字，連中間的逗號都一樣）', () => {
    const couplets = allCouplets(chapters).map((c) => c.text);
    for (const p of match.pairs) {
      expect(p.raw, p.id).toMatch(new RegExp(`^${HAN}{3}，${HAN}{3}$`));
      expect(couplets, `${p.id}｜${p.raw}`).toContain(p.raw);
    }
  });
});

describe('稿子寫完了沒', () => {
  it('全書的白話、導讀、註解都不可以出現「（撰寫中）」', () => {
    const todo = chapters.filter((c) => JSON.stringify(c).includes('撰寫中')).map((c) => c.id);
    expect(todo, '還有「撰寫中」的頁').toEqual([]);
    for (const [name, data] of Object.entries({ glossary, daily, match })) {
      expect(JSON.stringify(data), `${name}.json`).not.toContain('撰寫中');
    }
  });

  it('資料裡沒有留下同系列別本書的字眼（福田、種子、陰騭、感應篇）', () => {
    const all = JSON.stringify({ chapters, glossary, daily, match });
    for (const word of ['福田', '種子', '陰騭', '感應篇', '文昌', '帝君']) expect(all, word).not.toContain(word);
  });
});
