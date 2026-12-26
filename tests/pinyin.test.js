// @vitest-environment happy-dom
// 漢語拼音：由注音轉寫，讀音一律以注音為準；「標音」三選一的「拼音」
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadBookFromDisk, loadZhuyinFromDisk, memoryStorage } from './helpers/loadBook.js';
import { toPinyin, annotatePinyin, noteWithPinyin } from '../js/pinyin.js';
import { isHan } from '../js/zhuyin.js';
import { lampList } from '../js/book.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { createPrefs } from '../js/prefs.js';
import { PREFS_KEY } from '../js/config.js';

const book = loadBookFromDisk();
const zhuyin = loadZhuyinFromDisk();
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

describe('讀音以注音為準', () => {
  const readingOf = (sentence, ch) => {
    const raw = raws.find((r) => r.includes(sentence));
    return annotatePinyin(raw, zhuyin)[raw.indexOf(sentence) + sentence.indexOf(ch)];
  };
  const cases = [
    // 書的主人 2026-12-26 定案；大陸讀 qìng、chèn、xī、xùn、cóng、xíng
    ['夏則凊', '凊', 'jìng'], ['下稱家', '稱', 'chèng'], ['惜此時', '惜', 'xí'], ['可馴致', '馴', 'xún'], ['步從容', '從', 'cōng'], ['行高者', '行', 'xìng'],
    // 同一個字在別處照原來的讀音
    ['稱尊長', '稱', 'chēng'], ['行勿懶', '行', 'xíng'],
    // 大陸的字典沒有列這個音，照注音
    ['首孝弟', '弟', 'tì'], ['勿跛倚', '跛', 'bì'],
  ];
  for (const [sentence, ch, want] of cases) it(`${sentence}：${ch} ${want}`, () => expect(readingOf(sentence, ch)).toBe(want));
});

describe('全書標拼音', () => {
  it('1,080 個字都標得到，標點不標；「一」「不」標本調', () => {
    let total = 0;
    for (const raw of raws) {
      const marks = annotatePinyin(raw, zhuyin);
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
    expect(noteWithPinyin('「弟」讀作ㄊㄧˋ，同「悌」。')).toBe('「弟」讀作ㄊㄧˋ（tì），同「悌」。');
    expect(noteWithPinyin('讀作ㄐㄧㄥˋ，涼。')).toBe('讀作ㄐㄧㄥˋ（jìng），涼。');
    expect(noteWithPinyin('讀作ㄐㄧ ㄐㄩˋ。坐的時候')).toBe('讀作ㄐㄧ ㄐㄩˋ（jī jù）。坐的時候');
  });
  it('書裡每一條寫了注音的註解都補得到', () => {
    for (const g of Object.values(book.glossary)) {
      const n = (g.note.match(/讀作/g) || []).length;
      expect((noteWithPinyin(g.note).match(/讀作[^（，。]+（[^）]+）/g) || []).length, g.note).toBe(n);
    }
  });
});

describe('「標音」三選一', () => {
  let root; let app; let storage;
  function boot({ saved } = {}) {
    app?.destroy();
    window.location.hash = '';
    document.body.textContent = '';
    root = document.body.appendChild(document.createElement('div'));
    storage = memoryStorage(saved ? { [PREFS_KEY]: JSON.stringify(saved) } : {});
    app = createApp({
      root, book, zhuyin, store: createStore(memoryStorage()), daily: createDaily(memoryStorage()),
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
  it('「僅供參考」的說明：開著標音才有一行小字，換頁也一樣；「關於本書」有完整的說明', () => {
    const note = () => root.querySelector('.marks-note');
    expect(note().hidden).toBe(true);
    for (const m of ['zhuyin', 'pinyin']) {
      btn(m).click();
      expect(note().hidden).toBe(false);
      expect(note().textContent).toBe('注音、拼音僅供參考。');
    }
    app.go('ch/2');
    expect(note().hidden).toBe(false);
    btn('off').click();
    expect(note().hidden).toBe(true);
    app.go('about');
    expect(root.textContent).toContain('注音和拼音僅供參考');
    expect(root.textContent).toContain('請以他們的讀法為準');
  });
  it('以前開著注音的人，進來還是注音', () => {
    boot({ saved: { v: 1, zhuyin: true } });
    expect(pressed()).toEqual(['zhuyin']);
  });
  it('點難詞，註解裡有拼音', () => {
    const term = [...root.querySelectorAll('.term')].find((t) => t.textContent === '孝弟');
    term.click();
    expect(root.querySelector('.gloss-note:not([hidden])').textContent).toContain('「弟」讀作ㄊㄧˋ（tì）');
  });
});
