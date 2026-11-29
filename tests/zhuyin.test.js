import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk, loadZhuyinFromDisk, fetchJsonFromDisk } from './helpers/loadBook.js';
import { annotate, defaultReading, isHan, isSyllable, splitReadings, splitSyllable, loadZhuyin } from '../js/zhuyin.js';

const { chapters, glossary } = loadBookFromDisk();
const zhuyin = loadZhuyinFromDisk();

// 全書的原文：清單的每一列各是一筆（注音是一筆一筆標的，詞句不會跨筆）
const blocks = chapters.flatMap((ch) => ch.blocks.flatMap((b) => (b.type === 'list' ? b.items : [b])).map((t) => ({ id: ch.id, raw: t.raw, terms: t.terms || [] })));
const fullText = blocks.map((b) => b.raw).join('');
const hanOf = (s) => [...s].filter(isHan);

describe('isSyllable：合法的注音音節寫法', () => {
  it('一聲不標調；二三四聲的調號寫在後面；輕聲的「˙」寫在前面', () => {
    for (const ok of ['ㄊㄞˋ', 'ㄕㄤˋ', 'ㄩㄝ', 'ㄓ', 'ㄦˊ', 'ㄧ', 'ㄨˋ', 'ㄩˇ', 'ㄓㄨㄤ', 'ㄒㄩㄥ', 'ㄋㄩˇ', 'ㄜˋ', 'ㄧㄡˋ', '˙ㄉㄜ', '˙ㄗ']) {
      expect(isSyllable(ok), ok).toBe(true);
    }
  });
  it('不合規定的寫法都不收', () => {
    const bad = [
      '', ' ', 'ㄊㄞ4', 'tai', '太',
      'ˋㄊㄞ',       // 調號寫在前面
      'ㄉㄜ˙',       // 輕聲的點寫在後面
      '˙ㄉㄜˋ',      // 輕聲又標調
      'ㄊㄞˉ',       // 一聲不標
      'ㄊㄞˋˋ', 'ˊ', '˙',
      'ㄊㄞˋ ㄕㄤˋ', // 兩個音節
      'ㄅㄆ', 'ㄚㄧ', 'ㄧㄨ', 'ㄅ', // 聲母、介音、韻母的順序或組合不對
      'ㄊㄞ`', 'ㄊㄞˋ ',
    ];
    for (const s of bad) expect(isSyllable(s), JSON.stringify(s)).toBe(false);
  });
});

describe('splitSyllable：把一個音拆成直式注音要排的三部分', () => {
  it('符號（聲母、介音、韻母）、調號、輕聲的點各自分開', () => {
    expect(splitSyllable('ㄋㄧˇ')).toEqual({ dot: false, symbols: ['ㄋ', 'ㄧ'], tone: 'ˇ' });
    expect(splitSyllable('ㄓㄨㄤˋ')).toEqual({ dot: false, symbols: ['ㄓ', 'ㄨ', 'ㄤ'], tone: 'ˋ' });
    expect(splitSyllable('ㄖㄣˊ')).toEqual({ dot: false, symbols: ['ㄖ', 'ㄣ'], tone: 'ˊ' });
    expect(splitSyllable('ㄓ')).toEqual({ dot: false, symbols: ['ㄓ'], tone: '' });   // 一聲不標
    expect(splitSyllable('˙ㄉㄜ')).toEqual({ dot: true, symbols: ['ㄉ', 'ㄜ'], tone: '' }); // 輕聲
  });
});

describe('annotate：把一段原文的每個字標上讀音', () => {
  const sample = {
    chars: { 好: 'ㄏㄠˇ', 親: 'ㄑㄧㄣ', 所: 'ㄙㄨㄛˇ', 易: 'ㄧˋ', 以: 'ㄧˇ', 惡: 'ㄜˋ' },
    phrases: { 親所好: 'ㄑㄧㄣ ㄙㄨㄛˇ ㄏㄠˋ', 所惡: 'ㄙㄨㄛˇ ㄨˋ', 親所惡: 'ㄑㄧㄣ ㄙㄨㄛˇ ㄨˋ' },
  };
  it('回傳和原文一樣長的陣列：漢字是讀音，標點是 null', () => {
    expect(annotate('以惡易好，', sample)).toEqual(['ㄧˇ', 'ㄜˋ', 'ㄧˋ', 'ㄏㄠˇ', null]);
  });
  it('詞句裡的讀法優先於單字的預設讀音', () => {
    expect(annotate('親所好；', sample)).toEqual(['ㄑㄧㄣ', 'ㄙㄨㄛˇ', 'ㄏㄠˋ', null]);
  });
  it('兩個詞句都對得上時，長的優先', () => {
    expect(annotate('親所惡，', sample)).toEqual(['ㄑㄧㄣ', 'ㄙㄨㄛˇ', 'ㄨˋ', null]);
    expect(annotate('所惡', sample)).toEqual(['ㄙㄨㄛˇ', 'ㄨˋ']);
  });
  it('詞句不會跨過標點去湊（鍵是原文裡連續的幾個字）', () => {
    expect(annotate('親所，好', sample)).toEqual(['ㄑㄧㄣ', 'ㄙㄨㄛˇ', null, 'ㄏㄠˇ']);
  });
  it('查不到讀音的漢字是 null（不會亂標）', () => {
    expect(annotate('好人', sample)).toEqual(['ㄏㄠˇ', null]);
  });
  it('讀音數目和字數對不上的詞句不採用', () => {
    expect(annotate('所好', { chars: sample.chars, phrases: { 所好: 'ㄏㄠˋ' } })).toEqual(['ㄙㄨㄛˇ', 'ㄏㄠˇ']);
  });
  it('沒有 phrases 也能用；空字串回空陣列', () => {
    expect(annotate('好', { chars: sample.chars })).toEqual(['ㄏㄠˇ']);
    expect(annotate('', sample)).toEqual([]);
  });
  it('單音字放在 chars、破音字的預設讀音放在 poly，兩邊都查得到', () => {
    const split = { chars: { 以: 'ㄧˇ', 易: 'ㄧˋ' }, poly: { 惡: 'ㄜˋ', 好: 'ㄏㄠˇ' }, phrases: { 易好: 'ㄧˋ ㄏㄠˋ' } };
    expect(annotate('以惡，', split)).toEqual(['ㄧˇ', 'ㄜˋ', null]);
    expect(annotate('以惡易好，', split)).toEqual(['ㄧˇ', 'ㄜˋ', 'ㄧˋ', 'ㄏㄠˋ', null]);
    expect(defaultReading(split, '惡')).toBe('ㄜˋ');
    expect(defaultReading(split, '好')).toBe('ㄏㄠˇ'); // 預設讀音不看詞句
    expect(defaultReading(split, '以')).toBe('ㄧˇ');
    expect(defaultReading(split, '人')).toBeNull();
  });
});

describe('loadZhuyin', () => {
  it('讀 js/data/zhuyin.json', async () => {
    const asked = [];
    const data = await loadZhuyin(async (p) => { asked.push(p); return fetchJsonFromDisk(p); });
    expect(asked).toEqual(['js/data/zhuyin.json']);
    expect(data).toEqual(zhuyin);
  });
  it('讀不到、或內容不是預期的形狀：回 null（書照樣能讀，只是沒有注音開關）', async () => {
    expect(await loadZhuyin(async () => { throw new Error('404'); })).toBeNull();
    for (const junk of [null, 'x', [], {}, { chars: 'x' }, { chars: [] }]) {
      expect(await loadZhuyin(async () => junk), JSON.stringify(junk)).toBeNull();
    }
  });
});

describe('zhuyin.json 的形狀', () => {
  it('三個部分：chars（單音字）、poly（破音字的預設讀音）、phrases（破音字在特定詞句裡的讀法）', () => {
    expect(Object.keys(zhuyin).sort()).toEqual(['chars', 'phrases', 'poly']);
  });
  it('chars、poly：鍵是一個漢字，值是一個合法的注音音節', () => {
    for (const [ch, reading] of [...Object.entries(zhuyin.chars), ...Object.entries(zhuyin.poly)]) {
      expect([...ch], ch).toHaveLength(1);
      expect(isHan(ch), ch).toBe(true);
      expect(isSyllable(reading), `${ch} ${reading}`).toBe(true);
    }
  });
  it('一個字只放一邊：不會同時出現在 chars 和 poly', () => {
    expect(Object.keys(zhuyin.poly).filter((ch) => ch in zhuyin.chars)).toEqual([]);
  });
  it('chars 加 poly 正好是全文用到的 481 個字：不缺、也不多', () => {
    const used = [...new Set(hanOf(fullText))];
    const listed = [...Object.keys(zhuyin.chars), ...Object.keys(zhuyin.poly)];
    expect(used).toHaveLength(481);
    expect(listed).toHaveLength(481);
    expect([Object.keys(zhuyin.chars).length, Object.keys(zhuyin.poly).length]).toEqual([323, 158]);
    expect(used.filter((ch) => !listed.includes(ch)), '沒有讀音的字').toEqual([]);
    expect(listed.filter((ch) => !used.includes(ch)), '全文沒有用到的字').toEqual([]);
  });
  it('phrases 改的都是破音字：詞句裡和預設讀音不同的字，一定列在 poly', () => {
    for (const [phrase, value] of Object.entries(zhuyin.phrases)) {
      const readings = splitReadings(value);
      [...phrase].forEach((ch, i) => {
        if (defaultReading(zhuyin, ch) !== readings[i]) expect(ch in zhuyin.poly, `「${phrase}」的「${ch}」`).toBe(true);
      });
    }
  });
  it('phrases：鍵全是漢字（至少兩個字），讀音用空白分開、一字一音，每個都是合法的音節', () => {
    for (const [phrase, value] of Object.entries(zhuyin.phrases)) {
      const chars = [...phrase];
      expect(chars.length, phrase).toBeGreaterThanOrEqual(2);
      expect(chars.every(isHan), phrase).toBe(true);
      const readings = splitReadings(value);
      expect(readings, phrase).toHaveLength(chars.length);
      for (const r of readings) expect(isSyllable(r), `${phrase} ${r}`).toBe(true);
    }
  });
  it('phrases 的鍵最多三個字：這篇文字三個字一句，詞句不會跨過標點', () => {
    for (const phrase of Object.keys(zhuyin.phrases)) expect([...phrase].length, phrase).toBeLessThanOrEqual(3);
  });
  it('phrases 的每個鍵都真的出現在原文裡（在同一列之內）', () => {
    for (const phrase of Object.keys(zhuyin.phrases)) {
      expect(blocks.some((b) => b.raw.includes(phrase)), `原文裡找不到「${phrase}」`).toBe(true);
    }
  });
  it('phrases 的每一條都是真的在改讀音：正好有一個字和預設讀音不同', () => {
    for (const [phrase, value] of Object.entries(zhuyin.phrases)) {
      const readings = splitReadings(value);
      const changed = [...phrase].filter((ch, i) => defaultReading(zhuyin, ch) !== readings[i]);
      expect(changed.length, `「${phrase}」和預設讀音完全一樣，不必列`).toBeGreaterThan(0);
      expect(changed, phrase).toHaveLength(1);
    }
  });
  it('phrases 的每一條都有用到（沒有被更長的詞句整個蓋掉）', () => {
    const hit = new Set();
    for (const b of blocks) {
      const marks = annotate(b.raw, zhuyin);
      for (const [phrase, value] of Object.entries(zhuyin.phrases)) {
        const readings = splitReadings(value);
        for (let at = b.raw.indexOf(phrase); at !== -1; at = b.raw.indexOf(phrase, at + 1)) {
          if (readings.every((r, k) => marks[at + k] === r)) hit.add(phrase);
        }
      }
    }
    expect(Object.keys(zhuyin.phrases).filter((p) => !hit.has(p)), '沒有用到的詞句').toEqual([]);
  });
});

describe('全書標音', () => {
  it('每一列的每個漢字都標得到音，標點不標；一字一音，數量相符', () => {
    let total = 0;
    for (const b of blocks) {
      const chars = [...b.raw];
      const marks = annotate(b.raw, zhuyin);
      expect(marks, b.raw).toHaveLength(chars.length);
      chars.forEach((ch, i) => {
        if (isHan(ch)) expect(isSyllable(marks[i] ?? ''), `${b.id}｜${b.raw}｜${ch}`).toBe(true);
        else expect(marks[i], `${b.id}｜${b.raw}｜${ch}`).toBeNull();
      });
      total += marks.filter(Boolean).length;
    }
    expect(total).toBe(1080);
  });

  it('原文都在基本的漢字區（一個字就是一個 UTF-16 單位，畫面上才能照位置對上）', () => {
    expect([...fullText]).toHaveLength(fullText.length);
  });

  it('文言不標輕聲：全書沒有一個字讀輕聲', () => {
    const light = blocks.flatMap((b) => annotate(b.raw, zhuyin).filter((r) => r && r.startsWith('˙')));
    expect(light).toEqual([]);
  });

  // 註解裡已經寫了注音的字，同一處的注音必須一樣。註解的三種寫法：
  //   「弟」讀作ㄊㄧˋ          指名詞條裡的某一個字
  //   讀作ㄐㄧㄥˋ，涼。        詞條是單字，說的就是那個字
  //   讀作ㄐㄧ ㄐㄩˋ。坐的時候…  詞條是幾個字，讀音用空白分開、一字一音
  it('和 glossary.json 註解裡寫的注音一致', () => {
    const ZY = '[ㄅ-ㄩ˙ˊˇˋ]+';
    const checked = [];
    const kinds = { named: 0, single: 0, multi: 0 }; // 三種寫法各比到幾處
    for (const b of blocks) {
      for (const key of b.terms) {
        const { term, note } = glossary[key];
        const at = b.raw.indexOf(term);
        const marks = annotate(b.raw, zhuyin);
        const named = [...note.matchAll(new RegExp(`「([㐀-鿿])」讀作(${ZY})`, 'g'))].map((m) => [m[1], m[2]]);
        const whole = note.match(new RegExp(`(?:^|[。，；])讀作(${ZY}(?: ${ZY})*)`));
        const readings = whole ? whole[1].split(' ') : [];
        const perChar = readings.length === [...term].length ? [...term].map((ch, i) => [ch, readings[i]]) : [];
        if (whole) expect(perChar.length, `${key}：「讀作」後面的讀音數目和詞條的字數不符`).toBeGreaterThan(0);
        kinds.named += named.length;
        if (perChar.length === 1) kinds.single += 1;
        if (perChar.length > 1) kinds.multi += 1;
        for (const [ch, reading] of [...named, ...perChar]) {
          const offset = term.indexOf(ch);
          expect(offset, `${key}：註解寫了「${ch}」的注音，但詞條裡沒有這個字`).toBeGreaterThanOrEqual(0);
          expect(isSyllable(reading), `${key}：${reading}`).toBe(true);
          expect(marks[at + offset], `${b.id}｜${b.raw}｜${key}：${ch}`).toBe(reading);
          checked.push(`${ch}${reading}`);
        }
      }
    }
    // 確定真的比到了：三種寫法都有比到（哪幾條註解要寫注音由稿子決定，這裡不釘是哪幾個字）
    expect(kinds.named, '「某」讀作…').toBeGreaterThan(5);
    expect(kinds.single, '單字詞條的「讀作…」').toBeGreaterThan(5);
    expect(kinds.multi, '幾個字的詞條、一字一音的「讀作… …」').toBeGreaterThan(0);
    expect(checked.length).toBeGreaterThan(30);
    // 沒有漏掉的：註解裡每一個「讀作」都被上面三種寫法認到了
    const written = Object.values(glossary).reduce((n, g) => n + (g.note.match(/讀作/g) || []).length, 0);
    const recognised = Object.values(glossary).reduce((n, g) => n
      + [...g.note.matchAll(new RegExp(`「[㐀-鿿]」讀作${ZY}`, 'g'))].length
      + (new RegExp(`(?:^|[。，；])讀作${ZY}`).test(g.note) ? 1 : 0), 0);
    expect(recognised).toBe(written);
    expect(written).toBeGreaterThan(30);
  });

  // 「關於本書」說「有些字在這篇文字裡讀的不是最常見的那個音……註解裡都有說明」，所以每一個改讀的字，
  // 全書至少要有一條註解寫著它的那個讀音（例如「長」寫在〈長者〉〈尊長〉兩條）。
  // 2026-11-28 補了「為-替」（力為具、謹為去）和「樂」（聞譽樂）兩條之後，29 條都有交代。
  it('不讀預設讀音的那 29 個詞句，改讀的那個字在註解裡都有交代讀音（「關於本書」說：註解裡都有說明）', () => {
    const ZY = '[ㄅ-ㄩ˙ˊˇˋ]+';
    const missing = [];
    for (const [phrase, value] of Object.entries(zhuyin.phrases)) {
      const readings = splitReadings(value);
      const at = [...phrase].findIndex((ch, i) => defaultReading(zhuyin, ch) !== readings[i]);
      const ch = [...phrase][at];
      const reading = readings[at];
      // 全書的詞條裡，要有一條的註解寫著這個字的這個讀音：「某」讀作…，或是單字詞條的「讀作…」
      const told = Object.values(glossary).some((g) => g.term.includes(ch)
        && (new RegExp(`「${ch}」讀作${reading}(?!${ZY})`).test(g.note) || (g.term === ch && new RegExp(`(?:^|[。，；])讀作${reading}(?!${ZY})`).test(g.note))));
      if (!told) missing.push(`${phrase}：${ch} 讀 ${reading}`);
    }
    expect(missing, '註解裡沒有交代讀音的字').toEqual([]);
  });

  it('註解裡的注音符號只出現在「讀作」後面（沒有別種寫法漏掉沒比）', () => {
    for (const [key, g] of Object.entries(glossary)) {
      const rest = g.note.replace(/讀作[ㄅ-ㄩ˙ˊˇˋ]+(?: [ㄅ-ㄩ˙ˊˇˋ]+)*/g, '');
      expect(/[ㄅ-ㄩ˙ˊˇˋ]/.test(rest), `${key}｜${g.note}`).toBe(false);
    }
  });

  // 例如第 5 頁的導讀說〈出則弟〉的「弟」讀作ㄊㄧˋ，就是「孝弟」的那個讀法
  it('導讀、白話、補充說明、情境題裡寫的注音也一致：寫「某」讀作某音的，書裡真的有一處把那個字標成那個音', () => {
    const ZY = '[ㄅ-ㄩ˙ˊˇˋ]+';
    // 全書每個字標過的所有讀音
    const seen = new Map();
    for (const b of blocks) {
      const marks = annotate(b.raw, zhuyin);
      [...b.raw].forEach((ch, i) => { if (marks[i]) seen.set(ch, (seen.get(ch) || new Set()).add(marks[i])); });
    }
    for (const c of chapters) {
      const where = JSON.stringify(c);
      const named = [...where.matchAll(new RegExp(`「([㐀-鿿])」讀作(${ZY})`, 'g'))];
      for (const [, ch, reading] of named) {
        expect(isSyllable(reading), `${c.id}｜${ch} ${reading}`).toBe(true);
        expect([...(seen.get(ch) || [])], `${c.id}｜說「${ch}」讀作${reading}`).toContain(reading);
      }
      // 沒有別種寫法漏掉沒比：注音符號只出現在「某」讀作… 後面
      const rest = where.replace(new RegExp(`「[㐀-鿿]」讀作${ZY}`, 'g'), '');
      expect(/[ㄅ-ㄩ˙ˊˇˋ]/.test(rest), `${c.id} 有別種寫法的注音`).toBe(false);
    }
  });
});

// 讀音以臺灣教育部的標準為準。這幾個字拿大陸的拼音資料或拼音工具來轉就會錯（兩岸讀音不同）
describe('用的是臺灣的讀音', () => {
  const expected = { 惜: 'ㄒㄧˊ', 馴: 'ㄒㄩㄣˊ', 凊: 'ㄐㄧㄥˋ' };
  for (const [ch, reading] of Object.entries(expected)) {
    it(`${ch} 讀 ${reading}`, () => {
      expect(defaultReading(zhuyin, ch)).toBe(reading);
    });
  }
  it('「污」在辭典裡沒有自己的條目（是「汙」的異體），照「汙」讀 ㄨ', () => {
    expect(defaultReading(zhuyin, '污')).toBe('ㄨ');
    expect(fullText).toContain('致污穢');
    expect(fullText).toContain('穢污詞');
    expect(fullText).not.toContain('汙');
  });
});

// 破音字的人工判斷：一處一處釘住，之後改資料時不會不小心改掉。
// 顯示時（含變調）的讀音另外釘在 tests/zhuyin-sandhi.test.js。
describe('破音字在句子裡的讀法', () => {
  // 這一句裡的每一個 ch 各讀什麼
  const readingsOf = (sentence, ch) => {
    const b = blocks.find((x) => x.raw.includes(sentence));
    expect(b, `原文裡找不到「${sentence}」`).toBeTruthy();
    const start = b.raw.indexOf(sentence);
    const marks = annotate(b.raw, zhuyin);
    const out = [...sentence].map((c, i) => (c === ch ? marks[start + i] : null)).filter(Boolean);
    expect(out.length, `「${sentence}」裡找不到「${ch}」`).toBeGreaterThan(0);
    return out;
  };

  // 不讀預設讀音的地方，照原文的順序：zhuyin.json 的 phrases 有 29 條，
  // 其中「長者」「尊長」各出現三次，所以全書一共 33 處
  const judged = [
    ['首孝弟', '弟', 'ㄊㄧˋ'],   // 同「悌」
    ['應勿緩', '應', 'ㄧㄥˋ'],   // 回應
    ['晨則省', '省', 'ㄒㄧㄥˇ'], // 問候
    ['親所好', '好', 'ㄏㄠˋ'],   // 喜歡
    ['力為具', '為', 'ㄨㄟˋ'],   // 替
    ['親所惡', '惡', 'ㄨˋ'],     // 討厭
    ['謹為去', '為', 'ㄨㄟˋ'],
    ['號泣隨', '號', 'ㄏㄠˊ'],   // 大聲哭
    ['常悲咽', '咽', 'ㄧㄝˋ'],   // 哽咽
    ['居處變', '處', 'ㄔㄨˇ'],   // 起居
    ['長者先', '長', 'ㄓㄤˇ'],
    ['長呼人', '長', 'ㄓㄤˇ'],
    ['稱尊長', '長', 'ㄓㄤˇ'],
    ['對尊長', '長', 'ㄓㄤˇ'],
    ['勿見能', '見', 'ㄒㄧㄢˋ'], // 同「現」
    ['路遇長', '長', 'ㄓㄤˇ'],
    ['長無言', '長', 'ㄓㄤˇ'],
    ['長者立', '長', 'ㄓㄤˇ'],
    ['長者坐', '長', 'ㄓㄤˇ'],
    ['尊長前', '長', 'ㄓㄤˇ'],
    ['便溺回', '溺', 'ㄋㄧㄠˋ'], // 同「尿」
    ['上循分', '分', 'ㄈㄣˋ'],   // 本分
    ['下稱家', '稱', 'ㄔㄥˋ'],   // 相稱
    ['年方少', '少', 'ㄕㄠˋ'],   // 年紀小
    ['步從容', '從', 'ㄘㄨㄥ'],
    ['勿跛倚', '跛', 'ㄅㄧˋ'],
    ['知未的', '的', 'ㄉㄧˊ'],   // 確實
    ['即內省', '省', 'ㄒㄧㄥˇ'], // 反省
    ['聞譽樂', '樂', 'ㄌㄜˋ'],   // 高興
    ['行高者', '行', 'ㄒㄧㄥˋ'], // 品行
    ['長浮華', '長', 'ㄓㄤˇ'],   // 增長
    ['卷束齊', '卷', 'ㄐㄩㄢˇ'], // 捲起來
    ['屏勿視', '屏', 'ㄅㄧㄥˇ'], // 排除
  ];
  for (const [sentence, ch, reading] of judged) {
    it(`${sentence}：${ch} 讀 ${reading}`, () => {
      expect(readingsOf(sentence, ch)).toEqual([reading]);
      expect(defaultReading(zhuyin, ch), '這是人工判斷的讀法，和預設讀音不同').not.toBe(reading);
    });
  }

  it('人工判斷的詞句共 29 條，上面每一條都釘到了', () => {
    const keys = Object.keys(zhuyin.phrases);
    expect(keys).toHaveLength(29);
    expect(keys.filter((key) => !judged.some(([sentence]) => sentence.includes(key))), '沒有釘到的詞句').toEqual([]);
  });

  // 照預設讀音、但容易想成別的音的幾處
  const plain = [
    ['弟子規', '弟', 'ㄉㄧˋ'],   // 學生，不是「悌」
    ['兄弟睦', '弟', 'ㄉㄧˋ'],   // 文言不標輕聲
    ['弟道恭', '弟', 'ㄉㄧˋ'],
    ['行勿懶', '行', 'ㄒㄧㄥˊ'], // 去做
    ['不力行', '行', 'ㄒㄧㄥˊ'],
    ['但力行', '行', 'ㄒㄧㄥˊ'],
    ['彼說長', '長', 'ㄔㄤˊ'],   // 長短的長
    ['報恩長', '長', 'ㄔㄤˊ'],
    ['無限好', '好', 'ㄏㄠˇ'],
    ['見人惡', '惡', 'ㄜˋ'],     // 不好的地方
    ['名為惡', '惡', 'ㄜˋ'],
    ['揚人惡', '惡', 'ㄜˋ'],
    ['即是惡', '惡', 'ㄜˋ'],
    ['有定處', '處', 'ㄔㄨˋ'],   // 地方
    ['還原處', '處', 'ㄔㄨˋ'],
    ['還原處', '還', 'ㄏㄨㄢˊ'],
    ['不如少', '少', 'ㄕㄠˇ'],   // 多少的少
    ['取宜少', '少', 'ㄕㄠˇ'],
    ['過日少', '少', 'ㄕㄠˇ'],
    ['喪三年', '喪', 'ㄙㄤ'],     // 喪事，不是喪失的ㄙㄤˋ
    ['喪盡禮', '喪', 'ㄙㄤ'],
    ['朝起早', '朝', 'ㄓㄠ'],     // 早晨
    ['稱尊長', '稱', 'ㄔㄥ'],     // 稱呼
    ['見未真', '見', 'ㄐㄧㄢˋ'],
    ['任己見', '見', 'ㄐㄧㄢˋ'],
    ['勿擅為', '為', 'ㄨㄟˊ'],   // 做
    ['信為先', '為', 'ㄨㄟˊ'],
    ['即為偷', '為', 'ㄨㄟˊ'],
    ['不分明', '分', 'ㄈㄣ'],
    ['貴分曉', '分', 'ㄈㄣ'],
    ['諫使更', '更', 'ㄍㄥ'],     // 改正
    ['乘下車', '乘', 'ㄔㄥˊ'],
    ['冠必正', '冠', 'ㄍㄨㄢ'],   // 帽子
    ['滯塞通', '塞', 'ㄙㄜˋ'],
    ['几案潔', '几', 'ㄐㄧ'],
    ['地同載', '載', 'ㄗㄞˋ'],
    ['重且舒', '重', 'ㄓㄨㄥˋ'],
    ['漸相親', '相', 'ㄒㄧㄤ'],
    ['孝何難', '難', 'ㄋㄢˊ'],
  ];
  for (const [sentence, ch, reading] of plain) {
    it(`${sentence}：${ch} 讀 ${reading}（預設讀音）`, () => {
      expect(readingsOf(sentence, ch)).toEqual([reading]);
      expect(defaultReading(zhuyin, ch)).toBe(reading);
    });
  }

  it('全書 12 個「長」：十個讀 ㄓㄤˇ，只有「彼說長」「報恩長」讀 ㄔㄤˊ', () => {
    const all = blocks.flatMap((b) => {
      const marks = annotate(b.raw, zhuyin);
      return [...b.raw].map((c, i) => (c === '長' ? marks[i] : null)).filter(Boolean);
    });
    expect(all).toHaveLength(12);
    expect(all.filter((r) => r === 'ㄓㄤˇ')).toHaveLength(10);
    expect(all.filter((r) => r === 'ㄔㄤˊ')).toHaveLength(2);
  });

  it('全書 10 個「為」：只有「力為具」「謹為去」讀 ㄨㄟˋ', () => {
    const all = blocks.flatMap((b) => {
      const marks = annotate(b.raw, zhuyin);
      return [...b.raw].map((c, i) => (c === '為' ? marks[i] : null)).filter(Boolean);
    });
    expect(all).toHaveLength(10);
    expect(all.filter((r) => r === 'ㄨㄟˋ')).toHaveLength(2);
    expect(all.filter((r) => r === 'ㄨㄟˊ')).toHaveLength(8);
  });
});

describe('不載入外部資源', () => {
  it('style.css 沒有 @import，也沒有任何完整網址（字型、圖片都不從外面載）', () => {
    const css = readFileSync('css/style.css', 'utf8');
    expect(css).not.toMatch(/@import/);
    expect(css).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//);
  });
});

// Safari（iPhone 上的瀏覽器全都是 WebKit 核心）一律把 <rt> 當成 position: static：絕對定位寫在 rt 上會被忽略，
// 每個字的注音全疊到同一個地方（2026-11-29 手機上發現，桌機的 Chrome 看不出來）。所以定位放在 rt 裡面的 .zy
describe('注音的定位不寫在 <rt> 上', () => {
  const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sels: sel.split(',').map((x) => x.trim()), body }));
  it('選到 rt 本身的規則，都不設 position、top、right、bottom、left、transform', () => {
    const onRt = rules.filter((r) => r.sels.some((x) => /(^|[\s>+~])rt$/.test(x)));
    expect(onRt.length).toBeGreaterThan(0);
    for (const r of onRt) expect(r.body, r.sels.join(', ')).not.toMatch(/(^|[;\s])(position|top|right|bottom|left|transform)\s*:/);
  });
  it('絕對定位的是 rt 裡面的 .zy', () => {
    const zy = rules.filter((r) => r.sels.includes('.raw .zy'));
    expect(zy).toHaveLength(1);
    expect(zy[0].body).toMatch(/position:\s*absolute/);
  });
});

// 字型裡的 ˊˇˋ，墨水在字框裡的位置每套字型都不一樣（微軟正黑體在正中間；Noto Sans TC、蘋方偏左、偏上），
// 用字型排，iPhone 和 Android 上調號會壓在注音符號上（2026-11-29 手機上發現）。所以調號用 CSS 畫，每支手機都一樣
describe('調號用 CSS 畫，不靠字型', () => {
  const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sels: sel.split(',').map((x) => x.trim()), body }));
  it('.zy-tone 的字不畫出來，改用遮罩畫', () => {
    const tone = rules.filter((r) => r.sels.includes('.zy-tone'));
    expect(tone).toHaveLength(1);
    expect(tone[0].body).toMatch(/color:\s*transparent/);
    expect(tone[0].body).toMatch(/-webkit-mask:/);
    expect(tone[0].body).toMatch(/(^|[;\s])mask:/);
  });
  it('二、三、四聲各有自己的圖', () => {
    for (const no of [2, 3, 4]) {
      const r = rules.filter((x) => x.sels.includes(`.zy-tone[data-tone="${no}"]`));
      expect(r, `第 ${no} 聲`).toHaveLength(1);
      expect(r[0].body).toMatch(/--zy-mark:\s*url\("data:image\/svg\+xml,/);
    }
  });
});
