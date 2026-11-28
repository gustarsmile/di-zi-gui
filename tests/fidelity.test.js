import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk } from './helpers/loadBook.js';
import { chapterRaw } from '../js/book.js';
import { SOURCE } from '../js/config.js';

const squeeze = (s) => s.replace(/\s+/g, '');
// 底本一：本書的全文，含本書加的新式標點與分頁；一行是一頁
const fixture = readFileSync('tests/fixtures/dizigui.txt', 'utf8');
const punctuated = squeeze(fixture);
const fixturePages = fixture.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
// 底本二：維基文庫《弟子規》的正文，只有字、沒有標點
const wikisource = squeeze(readFileSync('tests/fixtures/dizigui-wikisource-bare.txt', 'utf8'));

const PUNCTUATION = /[，。；：、！？「」『』…\s]/g;

// 本書和維基文庫的本子不同的地方，只有這兩個字的寫法（「關於本書」有說明）。
// 位置是去掉標點之後的第幾個字（從 1 算起）
const VARIANTS = [
  { at: 51, wikisource: '温', ours: '溫', where: '冬則溫' },   // 維基文庫用的是異體字
  { at: 704, wikisource: '揜', ours: '掩', where: '倘掩飾' },  // 維基文庫作「揜」，並註明又作「掩」
];

function rawOf(chapters) {
  let out = '';
  for (const ch of chapters) {
    for (const b of ch.blocks) {
      if (b.type === 'passage') out += b.raw;
      else if (b.type === 'list') for (const it of b.items) out += it.raw;
    }
  }
  return out.replace(/\s+/g, '');
}

// 兩段文字不一樣時，指出第幾個字開始不同（比一整串上千字的 diff 好讀）
function expectSameText(mine, base) {
  if (mine !== base) {
    let i = 0;
    while (i < mine.length && i < base.length && mine[i] === base[i]) i += 1;
    const ctx = (s) => `${s.slice(Math.max(0, i - 20), i)}【${s.slice(i, i + 1)}】${s.slice(i + 1, i + 20)}`;
    throw new Error(`第 ${i} 個字開始不同\n  底本：${ctx(base)}\n  本書：${ctx(mine)}\n  長度 底本 ${base.length}／本書 ${mine.length}`);
  }
  expect(mine).toBe(base);
}

describe('原文逐字比對', () => {
  const { chapters } = loadBookFromDisk();
  const mine = rawOf(chapters);
  const bare = mine.replace(PUNCTUATION, '');

  it('所有頁的原文串起來，和底本一字不差（含標點）', () => {
    expectSameText(mine, punctuated);
  });

  it('分頁也和底本一樣：底本一行一頁，共 18 行，每一頁的原文就是那一行', () => {
    expect(fixturePages).toHaveLength(18);
    expect(chapters).toHaveLength(fixturePages.length);
    chapters.forEach((ch, i) => {
      if (chapterRaw(ch) !== fixturePages[i]) throw new Error(`第 ${ch.no} 頁和底本的第 ${i + 1} 行不同\n  底本：${fixturePages[i]}\n  本書：${chapterRaw(ch)}`);
    });
  });

  it('去掉標點後正好 1080 個漢字（封面和「關於本書」寫的字數）', () => {
    expect(bare).toMatch(/^[㐀-鿿]+$/); // 只剩漢字：沒有清單以外的標點混在裡面
    expect([...bare]).toHaveLength(1080);
    expect(SOURCE.chars).toBe(1080);
  });

  it('三個字一句，共 360 句；標點只用逗號、分號、句號、問號和冒號', () => {
    const phrases = mine.split(/[，；。？：]/).filter(Boolean);
    expect(phrases).toHaveLength(360);
    for (const p of phrases) expect(p, p).toMatch(/^[㐀-鿿]{3}$/);
    expect([...new Set([...mine].filter((c) => !/[㐀-鿿]/.test(c)))].sort()).toEqual(['，', '；', '。', '？', '：'].sort());
  });

  it('維基文庫的正文也是 1080 個漢字，沒有夾雜標點', () => {
    expect(wikisource).toMatch(/^[㐀-鿿]+$/);
    expect([...wikisource]).toHaveLength(1080);
  });

  it('去掉標點後，和維基文庫的正文逐字比對：只有兩個字的寫法不同（第 51、704 個字），其餘一字不差', () => {
    const ours = [...bare];
    const theirs = [...wikisource];
    const diffs = [];
    for (let i = 0; i < Math.max(ours.length, theirs.length); i += 1) {
      if (ours[i] !== theirs[i]) diffs.push({ at: i + 1, wikisource: theirs[i], ours: ours[i] });
    }
    expect(diffs).toEqual(VARIANTS.map(({ at, wikisource: w, ours: o }) => ({ at, wikisource: w, ours: o })));
    expect(diffs.map((d) => d.at)).toEqual([51, 704]);
    // 把這兩個字換回維基文庫的寫法，兩邊就完全一樣
    const restored = [...ours];
    for (const v of VARIANTS) restored[v.at - 1] = v.wikisource;
    expectSameText(restored.join(''), wikisource);
  });

  it('這兩個字落在「冬則溫」「倘掩飾」兩句裡', () => {
    const ours = [...bare];
    for (const v of VARIANTS) {
      const at = bare.indexOf(v.where);
      expect(at, v.where).toBeGreaterThanOrEqual(0);
      expect(v.at - 1 >= at && v.at - 1 < at + v.where.length, `第 ${v.at} 個字不在「${v.where}」裡`).toBe(true);
      expect(ours[v.at - 1], v.where).toBe(v.ours);
    }
    expect(new Set(VARIANTS.map((v) => v.where)).size).toBe(2);
  });

  it('第 553–554 個字是「奸巧」，和維基文庫一樣（2026-11-28 審稿後從「刻薄語」改回「奸巧語」）', () => {
    expect([...bare].slice(552, 554).join('')).toBe('奸巧');
    expect([...wikisource].slice(552, 554).join('')).toBe('奸巧');
  });

  // 本書用的是另一種通行寫法的兩個字（和維基文庫不同），釘住，不要照維基文庫改回去
  it.each([
    ['冬則溫', '冬則温'],
    ['倘掩飾', '倘揜飾'],
  ])('和維基文庫不同的兩處：書裡是「%s」，不是「%s」', (ours, other) => {
    expect(mine).toContain(ours);
    expect(mine).not.toContain(other);
    expect(wikisource).toContain(other);
    expect(wikisource).not.toContain(ours);
  });

  // 這篇文字流傳的本子用字略有出入（「關於本書」有說明）；這幾處本書和維基文庫一樣，釘住，不要照別的本子改
  it.each([
    ['孝弟', '孝悌'],
    ['汎愛眾', '泛愛眾'],
    ['便溺回', '便尿回'],
    ['當自礪', '當自勵'],
    ['仁者希', '仁者稀'],
    ['有缺壞', '有缺損'],
    ['奸巧語', '刻薄語'],
    ['後有急，借不難', '人借物，有勿慳'],
  ])('從維基文庫的本子：是「%s」，不是「%s」', (ours, other) => {
    expect(mine).toContain(ours);
    expect(mine).not.toContain(other);
    expect(wikisource).toContain(ours.replace(PUNCTUATION, ''));
    expect(wikisource).not.toContain(other.replace(PUNCTUATION, ''));
  });
});
