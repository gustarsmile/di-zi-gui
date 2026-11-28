// @vitest-environment happy-dom
// 換頁時送 GA 的 page_view：每一頁有自己的標題和網址，GA 報表才看得出各頁有多少人讀。
// 這個檔測的是 app.js 的行為，和 config.js 的 GA_MEASUREMENT_ID 有沒有填無關（這裡不會用到那個 ID）：
// GA 還沒裝的時候 index.html 沒有 Google 代碼、window.gtag 不存在，這段程式什麼都不做；
// 這裡用假的 window.gtag 測「裝了之後」的行為，最後兩條測「沒有 gtag」的情況。
// index.html 和「關於本書」在有裝／沒裝兩種情況下各該長什麼樣子，分別在 html.test.js 和 views.test.js。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { loadBookFromDisk, memoryStorage } from './helpers/loadBook.js';
import { createApp, pageViewUrl, routeTitle } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { chapterTitle } from '../js/book.js';
import { BOOK_TITLE, BOOK_URL } from '../js/config.js';

const book = loadBookFromDisk();
let app; let gtag;

function boot({ hash = '', embedded = false } = {}) {
  app?.destroy();
  window.location.hash = hash;
  document.body.textContent = '';
  const root = document.createElement('div');
  document.body.appendChild(root);
  app = createApp({
    root, book, embedded,
    store: createStore(memoryStorage()),
    daily: createDaily(memoryStorage(), () => new Date(2026, 10, 19, 12)),
    speech: createSpeech({ synth: undefined, Utterance: undefined }),
    win: window,
  });
  app.render();
}
const pageViews = () => gtag.mock.calls.filter((c) => c[0] === 'event' && c[1] === 'page_view').map((c) => c[2]);
const $ = (sel) => document.querySelector(sel);

beforeEach(() => {
  gtag = vi.fn();
  window.gtag = gtag; // index.html 的 Google 代碼會定義這個全域函式
});
afterEach(() => {
  app?.destroy();
  app = null;
  delete window.gtag;
});

describe('pageViewUrl', () => {
  it('用書頁的路由當成網址路徑（不放 #），GA 的「網頁路徑」才分得開各頁', () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    expect(pageViewUrl(window.location, 'ch/3')).toBe(`${base}ch/3`);
    expect(pageViewUrl(window.location, '')).toBe(base);
    expect(pageViewUrl({ origin: 'https://edu.omilkyway.org', pathname: '/di-zi-gui/' }, 'land'))
      .toBe('https://edu.omilkyway.org/di-zi-gui/land');
  });
  it('書實際放的網址（config.js 的 BOOK_URL）底下，路徑接在書的目錄後面', () => {
    const at = new URL(BOOK_URL);
    expect(BOOK_URL).toBe('https://edu.omilkyway.org/di-zi-gui/');
    expect(pageViewUrl({ origin: at.origin, pathname: at.pathname }, 'ch/18')).toBe(`${BOOK_URL}ch/18`);
    expect(pageViewUrl({ origin: at.origin, pathname: at.pathname }, 'quiz')).toBe(`${BOOK_URL}quiz`);
    expect(pageViewUrl({ origin: at.origin, pathname: at.pathname }, '')).toBe(BOOK_URL);
  });
  it('pathname 不是斜線結尾（例如 /index.html）也接得對', () => {
    expect(pageViewUrl({ origin: 'https://x.org', pathname: '/book/index.html' }, 'ch/1')).toBe('https://x.org/book/ch/1');
  });
});

describe('routeTitle：各頁的名字', () => {
  it('書頁是頁名（分成幾頁的篇帶著序號），其他頁是固定的名字，認不得的當成封面', () => {
    expect(routeTitle(book, 'ch/1')).toBe('總敘');
    expect(routeTitle(book, 'ch/3')).toBe('入則孝（二）');
    expect(routeTitle(book, 'ch/18')).toBe('餘力學文（二）');
    expect(['toc', 'match', 'land', 'quiz', 'daily', 'about'].map((r) => routeTitle(book, r)))
      .toEqual(['目錄', '古今對照', '一步一腳印', '考考你', '每日三問', '關於本書']);
    for (const r of ['', null, undefined, 'ch/19', 'ch/0', 'xyz']) expect(routeTitle(book, r), String(r)).toBe('封面');
  });
});

describe('換頁時送 page_view', () => {
  it('第一次載入不送（Google 代碼自己會送第一筆）', () => {
    boot();
    expect(pageViews()).toEqual([]);
  });
  it('每翻到新的一頁送一筆，標題是那一頁的頁名', () => {
    boot();
    app.go('ch/3');
    app.go('ch/4');
    app.go('match');
    const titles = pageViews().map((p) => p.page_title);
    expect(titles).toEqual(['入則孝（二）｜弟子規', '入則孝（三）｜弟子規', '古今對照｜弟子規']);
    expect(pageViews()[0].page_location).toBe(pageViewUrl(window.location, 'ch/3'));
  });
  it('十八頁各有各的標題和網址（報表裡才分得開；同一篇的幾頁靠序號分辨）', () => {
    boot();
    const nos = book.chapters.map((c) => c.no);
    for (const no of nos) app.go(`ch/${no}`);
    const titles = pageViews().map((p) => p.page_title);
    expect(titles).toEqual(book.chapters.map((c) => `${chapterTitle(c)}｜${BOOK_TITLE}`));
    expect(new Set(titles).size).toBe(18);
    expect(pageViews().map((p) => p.page_location)).toEqual(nos.map((no) => pageViewUrl(window.location, `ch/${no}`)));
    expect(new Set(pageViews().map((p) => p.page_location)).size).toBe(18);
  });
  it('不是書頁的頁面也各有標題：目錄、古今對照、一步一腳印、考考你、每日三問、關於本書', () => {
    boot();
    const routes = ['toc', 'match', 'land', 'quiz', 'daily', 'about'];
    for (const route of routes) app.go(route);
    expect(pageViews().map((p) => p.page_title)).toEqual(
      ['目錄', '古今對照', '一步一腳印', '考考你', '每日三問', '關於本書'].map((name) => `${name}｜弟子規`),
    );
    expect(pageViews().map((p) => p.page_location)).toEqual(routes.map((route) => pageViewUrl(window.location, route)));
  });
  it('同一頁重畫（例如每日三問跨日時整頁換成今天）不重複送', () => {
    boot();
    app.go('daily');
    app.go('daily');
    app.render();
    expect(pageViews()).toHaveLength(1);
    expect(pageViews()[0].page_title).toBe('每日三問｜弟子規');
  });
  it('「考考你」的三個階段（選單、作答、結果）是同一頁：只在進來的時候送一筆', () => {
    boot();
    app.go('quiz');
    $('[data-action="quiz-chain"]').click();
    while ($('.quiz-option')) {
      $('.quiz-option').click();
      $('[data-action="quiz-next"]').click();
    }
    expect($('.quiz-score')).toBeTruthy();
    $('[data-action="quiz-again"]').click();
    $('.quiz-option').click();
    expect(pageViews().map((p) => p.page_title)).toEqual(['考考你｜弟子規']);
    expect(pageViews()[0].page_location).toBe(pageViewUrl(window.location, 'quiz'));
  });
  it('瀏覽器上一頁（hashchange）也算一次換頁', () => {
    boot({ hash: '#/ch/5' });
    window.location.hash = '#/ch/6';
    window.dispatchEvent(new Event('hashchange'));
    expect(pageViews().map((p) => p.page_title)).toEqual(['出則弟（二）｜弟子規']);
  });
  it('回到封面也送（標題是書名）', () => {
    boot({ hash: '#/ch/1' });
    app.go('');
    expect(pageViews().map((p) => p.page_title)).toEqual(['弟子規｜互動電子書']);
  });
  it('嵌在別的網頁裡一樣會送', () => {
    boot({ embedded: true });
    const replace = vi.spyOn(window.location, 'replace').mockImplementation((h) => { window.location.hash = h; });
    app.go('ch/2');
    expect(pageViews().map((p) => p.page_title)).toEqual(['入則孝（一）｜弟子規']);
    replace.mockRestore();
  });
  it('沒有 Google 代碼（還沒裝、被擋廣告的外掛擋掉、離線）時什麼都不做，也不會出錯', () => {
    delete window.gtag;
    boot();
    expect(() => app.go('ch/3')).not.toThrow();
    expect(gtag).not.toHaveBeenCalled();
    expect(document.querySelector('.chapter h1').textContent).toBe('入則孝（二）');
  });
  it('gtag 本身丟例外也不影響翻頁', () => {
    window.gtag = () => { throw new Error('blocked'); };
    boot();
    expect(() => app.go('ch/3')).not.toThrow();
    expect(document.querySelector('.chapter h1').textContent).toBe('入則孝（二）');
  });
});
