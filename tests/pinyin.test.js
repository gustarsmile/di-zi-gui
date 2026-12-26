// @vitest-environment happy-dom
// 漢語拼音：由注音轉寫，聲母或韻母兩岸不同的字另外標；「標音」三選一的「拼音」
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadBookFromDisk, loadZhuyinFromDisk, loadPinyinFromDisk, fetchJsonFromDisk, memoryStorage } from './helpers/loadBook.js';
import { toPinyin, annotatePinyin, noteWithPinyin, loadPinyin } from '../js/pinyin.js';
import { annotate, isHan } from '../js/zhuyin.js';
import { lampList } from '../js/book.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { createPrefs } from '../js/prefs.js';
import { PREFS_KEY } from '../js/config.js';

const book = loadBookFromDisk();
const zhuyin = loadZhuyinFromDisk();
const pinyin = loadPinyinFromDisk();
const raws = book.chapters.flatMap((c) => lampList(c).items.map((t) => t.raw));

describe('toPinyin：注音音節轉成拼音', () => {
  const cases = {
    ㄓ: 'zhī', ㄖˋ: 'rì', ㄙ: 'sī', ㄦˊ: 'ér', ㄧ: 'yī', ㄧㄡˇ: 'yǒu', ㄧㄝˋ: 'yè', ㄧㄥˋ: 'yìng', ㄨˋ: 'wù', ㄨㄟˊ: 'wéi', ㄨㄣˊ: 'wén', ㄨㄥ: 'wēng',
    ㄩˊ: 'yú', ㄩㄢˋ: 'yuàn', ㄩㄥˋ: 'yòng', ㄩㄝ: 'yuē', ㄐㄩ: 'jū', ㄑㄩㄝ: 'quē', ㄒㄩㄝˊ: 'xué', ㄒㄩㄣˋ: 'xùn', ㄒㄩㄥ: 'xiōng', ㄋㄩˇ: 'nǚ', ㄌㄩˇ: 'lǚ', ㄌㄩㄝˋ: 'lüè',
    ㄌㄧㄡˊ: 'liú', ㄍㄨㄟ: 'guī', ㄕㄨㄣˋ: 'shùn', ㄓㄨㄥ: 'zhōng', ㄓㄨㄤˋ: 'zhuàng', ㄉㄧㄢˇ: 'diǎn', ㄏㄠˇ: 'hǎo', ㄓㄡˋ: 'zhòu', ㄍㄨㄛˋ: 'guò', ㄅㄛˊ: 'bó', '˙ㄉㄜ': 'de',
  };
  for (const [z, p] of Object.entries(cases)) it(`${z} → ${p}`, () => expect(toPinyin(z)).toBe(p));
  it('不是合法的音節回 null', () => {
    for (const bad of ['', 'ㄅㄆ', 'ˋ', 'tai', null]) expect(toPinyin(bad), String(bad)).toBeNull();
  });
});

describe('兩岸讀音不同的字', () => {
  const readingOf = (sentence, ch) => {
    const raw = raws.find((r) => r.includes(sentence));
    return annotatePinyin(raw, zhuyin, pinyin)[raw.indexOf(sentence) + sentence.indexOf(ch)];
  };
  const cases = [
    // 聲母或韻母不同：用大陸的讀音（《通用規範漢字字典》2013、《現代漢語詞典》1983）
    ['夏則凊', '凊', 'qìng'], ['下稱家', '稱', 'chèn'],
    // 只差聲調：以注音為準（書的主人 2026-12-26 定案；大陸讀 xī、xùn、cóng、xíng）
    ['惜此時', '惜', 'xí'], ['可馴致', '馴', 'xún'], ['步從容', '從', 'cōng'], ['行高者', '行', 'xìng'],
    // 同一個字在別處照原來的讀音
    ['稱尊長', '稱', 'chēng'], ['行勿懶', '行', 'xíng'],
    // 大陸的字典沒有列這個音，照注音
    ['首孝弟', '弟', 'tì'], ['勿跛倚', '跛', 'bì'],
  ];
  for (const [sentence, ch, want] of cases) it(`${sentence}：${ch} ${want}`, () => expect(readingOf(sentence, ch)).toBe(want));

  it('表裡的每一條都用得到，而且真的和轉寫的結果不只差在聲調', () => {
    const used = new Set(raws.flatMap((raw) => annotate(raw, zhuyin).map((r, i) => `${raw[i]}${r}`)));
    for (const [ch, map] of Object.entries(pinyin.mainland)) {
      for (const [reading, value] of Object.entries(map)) {
        expect(used.has(`${ch}${reading}`), `${ch}${reading}`).toBe(true);
        // 只差聲調的不該列在這裡（以注音為準）
        const bare = (p) => p.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '');
        expect(bare(value), `${ch}${reading}`).not.toBe(bare(toPinyin(reading)));
        expect(value).toBe(value.normalize('NFC'));
      }
    }
  });
});

describe('全書標拼音', () => {
  it('1,080 個字都標得到，標點不標；「一」「不」標本調', () => {
    let total = 0;
    for (const raw of raws) {
      const marks = annotatePinyin(raw, zhuyin, pinyin);
      expect(marks).toHaveLength(raw.length);
      [...raw].forEach((ch, i) => {
        if (isHan(ch)) { expect(marks[i], raw).toMatch(/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]{1,6}$/); total += 1; } else expect(marks[i]).toBeNull();
        if (ch === '不') expect(marks[i]).toBe('bù');
        if (ch === '一') expect(marks[i]).toBe('yī');
      });
    }
    expect(total).toBe(1080);
  });
});

describe('註解裡的讀音補上拼音', () => {
  it('三種寫法', () => {
    expect(noteWithPinyin('「弟」讀作ㄊㄧˋ，同「悌」。', pinyin, '孝弟')).toBe('「弟」讀作ㄊㄧˋ（tì），同「悌」。');
    expect(noteWithPinyin('讀作ㄐㄧㄥˋ，涼。', pinyin, '凊')).toBe('讀作ㄐㄧㄥˋ（qìng），涼。');
    expect(noteWithPinyin('讀作ㄐㄧ ㄐㄩˋ。坐的時候', pinyin, '箕踞')).toBe('讀作ㄐㄧ ㄐㄩˋ（jī jù）。坐的時候');
  });
  it('沒有拼音資料就原樣還回去', () => expect(noteWithPinyin('讀作ㄧㄥˋ，回答。', null, '應')).toBe('讀作ㄧㄥˋ，回答。'));
  it('書裡每一條寫了注音的註解都補得到', () => {
    for (const g of Object.values(book.glossary)) {
      const n = (g.note.match(/讀作/g) || []).length;
      expect((noteWithPinyin(g.note, pinyin, g.term).match(/讀作[^（，。]+（[^）]+）/g) || []).length, g.note).toBe(n);
    }
  });
});

describe('loadPinyin', () => {
  it('讀得到就回資料；讀不到、形狀不對回 null', async () => {
    expect(await loadPinyin(fetchJsonFromDisk)).toEqual(pinyin);
    expect(await loadPinyin(async () => { throw new Error('404'); })).toBeNull();
    for (const junk of [null, [], {}, { mainland: 'x' }]) expect(await loadPinyin(async () => junk)).toBeNull();
  });
});

describe('「標音」三選一', () => {
  let root; let app; let storage;
  function boot({ data = pinyin, saved } = {}) {
    app?.destroy();
    window.location.hash = '';
    document.body.textContent = '';
    root = document.body.appendChild(document.createElement('div'));
    storage = memoryStorage(saved ? { [PREFS_KEY]: JSON.stringify(saved) } : {});
    app = createApp({
      root, book, zhuyin, pinyin: data, store: createStore(memoryStorage()), daily: createDaily(memoryStorage()),
      speech: createSpeech({ synth: undefined, Utterance: undefined }), prefs: createPrefs(storage), win: window,
    });
    app.render();
    app.go('ch/1');
  }
  const btn = (m) => root.querySelector(`[data-action="marks-${m}"]`);
  const pressed = () => ['off', 'zhuyin', 'pinyin'].filter((m) => btn(m)?.getAttribute('aria-pressed') === 'true');
  const firstRow = () => [...root.querySelector('.lamp-row .raw').querySelectorAll('rt')].slice(0, 7).map((n) => n.textContent);
  const PY = ['dì', 'zǐ', 'guī', 'shèng', 'rén', 'xùn', 'shǒu'];
  beforeEach(() => boot());
  afterEach(() => { app.destroy(); app = null; });

  it('關、注音、拼音，永遠只有一個是選著的，預設是關', () => {
    expect([...root.querySelectorAll('.marks-btn')].map((b) => b.textContent)).toEqual(['關', '注音', '拼音']);
    expect(pressed()).toEqual(['off']);
    btn('pinyin').click();
    expect(pressed()).toEqual(['pinyin']);
    expect(firstRow()).toEqual(PY);
    btn('zhuyin').click();
    expect(pressed()).toEqual(['zhuyin']);
    expect(firstRow()[0]).toBe('ㄉㄧˋ');
    btn('off').click();
    expect(pressed()).toEqual(['off']);
    expect(root.querySelectorAll('ruby')).toHaveLength(0);
  });
  it('十八頁都標得到，拿掉拼音原文一字不差；換頁記得', () => {
    btn('pinyin').click();
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect(pressed()).toEqual(['pinyin']);
      const items = lampList(ch).items;
      root.querySelectorAll('.sutra .raw').forEach((n, i) => {
        expect(n.querySelectorAll('ruby.py')).toHaveLength(12);
        const copy = n.cloneNode(true);
        copy.querySelectorAll('rt').forEach((rt) => rt.remove());
        expect(copy.textContent).toBe(items[i].raw);
      });
    }
    expect(JSON.parse(storage.getItem(PREFS_KEY))).toEqual({ v: 1, marks: 'pinyin' });
  });
  it('以前開著注音的人，進來還是注音', () => {
    boot({ saved: { v: 1, zhuyin: true } });
    expect(pressed()).toEqual(['zhuyin']);
  });
  it('拼音資料讀不到：只剩關和注音；存著拼音的人看到的是關', () => {
    boot({ data: null, saved: { v: 1, marks: 'pinyin' } });
    expect(btn('pinyin')).toBeNull();
    expect(pressed()).toEqual(['off']);
  });
  it('點難詞，註解裡有拼音', () => {
    const term = [...root.querySelectorAll('.term')].find((t) => t.textContent === '孝弟');
    term.click();
    expect(root.querySelector('.gloss-note:not([hidden])').textContent).toContain('「弟」讀作ㄊㄧˋ（tì）');
  });
});
