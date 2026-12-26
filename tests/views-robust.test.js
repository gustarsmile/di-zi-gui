// @vitest-environment happy-dom
// 實際使用時才會遇到的狀況：手機觸控、放著過夜、開兩個分頁、嵌在別的網頁裡、鍵盤操作。
// （同系列前幾本獨立程式審查找到的問題，一條一組測試。）
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadBookFromDisk, loadSampleBook, SAMPLE, memoryStorage } from './helpers/loadBook.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { createPrefs } from '../js/prefs.js';
import { lampList, rowBreak } from '../js/book.js';
import { rawWithTerms } from '../js/ui/gloss.js';
import { resetLayers } from '../js/ui/layer.js';
import { BOOK_URL, SAVE_KEY, DAILY_KEY, PREFS_KEY } from '../js/config.js';

const book = loadBookFromDisk();
// 難詞、補充說明的互動用樣本書測（第 3 頁是測試自己準備的固定內容，見 helpers/loadBook.js）
const sample = loadSampleBook();
const flush = () => new Promise((r) => setTimeout(r, 0));

let root; let store; let daily; let prefs; let app; let now; let bookStorage; let dailyStorage;
function boot({ embedded = false, hash = '', book: which = book } = {}) {
  app?.destroy();
  window.location.hash = hash;
  document.body.textContent = '';
  root = document.createElement('div');
  root.id = 'app';
  document.body.appendChild(root);
  bookStorage = memoryStorage();
  dailyStorage = memoryStorage();
  now = new Date(2026, 10, 18, 22, 0);
  store = createStore(bookStorage);
  daily = createDaily(dailyStorage, () => new Date(now));
  prefs = createPrefs(memoryStorage());
  app = createApp({ root, book: which, store, daily, prefs, speech: createSpeech({ synth: undefined, Utterance: undefined }), win: window, embedded });
  app.render();
}
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const lb = () => document.querySelector('#lightbox');
const isOpen = () => !!lb()?.classList.contains('open');

// 觸控事件：happy-dom 沒有 TouchEvent，用一般事件掛上 touches／changedTouches
function touch(type, target, points, changed = points) {
  const e = new window.Event(type, { bubbles: true });
  Object.defineProperty(e, 'touches', { value: points });
  Object.defineProperty(e, 'changedTouches', { value: changed });
  target.dispatchEvent(e);
}
const pt = (x, y, id = 1) => ({ identifier: id, clientX: x, clientY: y });
function swipe(fromX, toX, { y = 300, toY = y, target = $('.view') } = {}) {
  touch('touchstart', target, [pt(fromX, y)]);
  touch('touchend', target, [], [pt(toX, toY)]);
}
function key(k, init = {}) {
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, ...init }));
}

beforeEach(() => {
  resetLayers();
  vi.spyOn(window.history, 'back').mockImplementation(() => {
    setTimeout(() => window.dispatchEvent(new window.PopStateEvent('popstate', { state: null })), 0);
  });
  Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
  boot();
});
afterEach(async () => {
  if (isOpen()) lb().click();
  resetLayers();
  await flush();
  vi.restoreAllMocks();
});

describe('左右滑翻頁', () => {
  it('有觸控螢幕的電腦：關掉瀏覽器自己的「滑回上一頁」，不然往右滑會被帶回剛剛看的那一頁。沒有觸控螢幕的不動它', () => {
    const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/@media \(any-pointer: coarse\) \{\s*html \{ overscroll-behavior-x: none; \}\s*\}/);
    expect(css.match(/overscroll-behavior/g)).toHaveLength(1);
  });
  it('單指快速左滑到下一頁、右滑回上一頁', () => {
    app.go('ch/3');
    swipe(300, 120);
    expect(window.location.hash).toBe('#/ch/4');
    swipe(120, 300);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('兩指（捏合縮放、兩指點一下）不翻頁', () => {
    app.go('ch/3');
    const view = $('.view');
    touch('touchstart', view, [pt(300, 300, 1)]);
    touch('touchstart', view, [pt(300, 300, 1), pt(320, 300, 2)], [pt(320, 300, 2)]);
    touch('touchend', view, [pt(120, 300, 1)], [pt(140, 300, 2)]); // 一指先放開
    touch('touchend', view, [], [pt(120, 300, 1)]);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('放開的不是當初按下的那根手指，不翻頁', () => {
    app.go('ch/3');
    touch('touchstart', $('.view'), [pt(300, 300, 1)]);
    touch('touchend', $('.view'), [], [pt(100, 300, 7)]);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('慢慢拖（長按選字、慢慢移）不翻頁', () => {
    app.go('ch/3');
    const t0 = 1_800_000_000_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(t0);
    touch('touchstart', $('.view'), [pt(300, 300)]);
    clock.mockReturnValue(t0 + 900);
    touch('touchend', $('.view'), [], [pt(100, 300)]);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('主要是上下捲動時不翻頁；位移太短也不翻', () => {
    app.go('ch/3');
    swipe(300, 180, { toY: 420 }); // 斜著滑
    swipe(300, 240);               // 只滑了 60px
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('從螢幕邊緣開始的滑動留給系統（iPhone 的返回手勢）', () => {
    app.go('ch/3');
    swipe(8, 250);
    swipe(385, 150);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('頁面被兩指放大時，左右滑是在平移畫面，不翻頁', () => {
    app.go('ch/3');
    Object.defineProperty(window, 'visualViewport', { value: { scale: 2 }, configurable: true });
    swipe(300, 100);
    expect(window.location.hash).toBe('#/ch/3');
    Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true });
  });
  it('正在選字時不翻頁', () => {
    app.go('ch/3');
    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => '事雖小' });
    swipe(300, 100);
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('在配對盤面上拖曳不翻頁', () => {
    app.go('match');
    swipe(300, 100, { target: $('.match-board button') });
    expect(window.location.hash).toBe('#/match');
    swipe(300, 100, { target: $('.match h1') }); // 盤面以外的地方照常翻頁：古今對照的下一頁是一步一腳印
    expect(window.location.hash).toBe('#/land');
  });
  it('滑過「古今對照」：第 18 頁左滑到古今對照，再右滑回第 18 頁', () => {
    app.go('ch/18');
    swipe(300, 120);
    expect(window.location.hash).toBe('#/match');
    swipe(120, 300, { target: $('.match h1') });
    expect(window.location.hash).toBe('#/ch/18');
  });
  it('第一頁右滑回封面；封面左滑到第一頁；最後的「一步一腳印」再左滑就不動', () => {
    app.go('ch/1');
    swipe(120, 300);
    expect(window.location.hash).toBe('#/');
    swipe(300, 120);
    expect(window.location.hash).toBe('#/ch/1');
    app.go('land');
    swipe(300, 120);
    expect(window.location.hash).toBe('#/land');
  });
  it('不在翻頁順序裡的頁面（目錄、考考你、每日三問、關於本書）怎麼滑都不翻頁', () => {
    for (const route of ['toc', 'quiz', 'daily', 'about']) {
      app.go(route);
      swipe(300, 100, { target: $('.view h1') });
      swipe(100, 300, { target: $('.view h1') });
      expect(window.location.hash, route).toBe(`#/${route}`);
    }
  });
  it('「考考你」作答時在選項上滑動，不會翻頁，也不會換題', () => {
    app.go('quiz');
    $('[data-action="quiz-chain"]').click();
    const before = $('.quiz-lead').textContent;
    swipe(300, 100, { target: $('.quiz-option') });
    swipe(100, 300, { target: $('.quiz-option') });
    expect(window.location.hash).toBe('#/quiz');
    expect($('.quiz-lead').textContent).toBe(before);
    expect($('.quiz-feedback').hidden).toBe(true); // 滑過不算作答
  });
  it('讀到一半去「一步一腳印」看進度，右滑回到原來那一頁，不是最後一頁', () => {
    app.go('ch/3'); app.go('land');
    swipe(120, 300, { target: $('.land h1') });
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('touchcancel 之後的 touchend 不算數', () => {
    app.go('ch/3');
    touch('touchstart', $('.view'), [pt(300, 300)]);
    touch('touchcancel', $('.view'), [], [pt(300, 300)]);
    touch('touchend', $('.view'), [], [pt(100, 300)]);
    expect(window.location.hash).toBe('#/ch/3');
  });
});

describe('鍵盤翻頁', () => {
  it('Shift＋方向鍵是在延伸選取，不翻頁', () => {
    app.go('ch/3');
    key('ArrowRight', { shiftKey: true });
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('Alt、Ctrl、Cmd＋方向鍵是瀏覽器自己的快速鍵，不翻頁', () => {
    app.go('ch/3');
    for (const mod of ['altKey', 'ctrlKey', 'metaKey']) key('ArrowRight', { [mod]: true });
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('按住不放的連發不會一路翻到最後一頁', () => {
    app.go('ch/3');
    key('ArrowRight');
    for (let i = 0; i < 20; i += 1) key('ArrowRight', { repeat: true });
    expect(window.location.hash).toBe('#/ch/4');
    expect(store.isSeen('ch05')).toBe(false);
  });
  it('左右鍵照頁序走：第 17 頁 → 第 18 頁 → 古今對照 → 一步一腳印，到底就不動', () => {
    app.go('ch/17');
    const seen = [];
    for (let i = 0; i < 4; i += 1) { key('ArrowRight'); seen.push(window.location.hash); }
    expect(seen).toEqual(['#/ch/18', '#/match', '#/land', '#/land']);
    key('ArrowLeft');
    expect(window.location.hash).toBe('#/match');
    key('ArrowLeft');
    expect(window.location.hash).toBe('#/ch/18');
    app.go('ch/3'); app.go('land'); // 讀到一半過來看進度的，左鍵回到原來那一頁
    key('ArrowLeft');
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('從封面按右鍵到第一頁；第一頁按左鍵回封面，再按就不動', () => {
    key('ArrowRight');
    expect(window.location.hash).toBe('#/ch/1');
    key('ArrowLeft');
    expect(window.location.hash).toBe('#/');
    key('ArrowLeft');
    expect(window.location.hash).toBe('#/');
  });
  it('焦點在輸入框、下拉選單上時，方向鍵是在操作表單，不翻頁', () => {
    app.go('ch/3');
    // 書頁上目前沒有輸入框；放一個進去，確定這條規則還在（日後若加搜尋框之類的才不會誤翻）
    for (const tag of ['input', 'textarea', 'select']) {
      const field = document.createElement(tag);
      $('.chapter').appendChild(field);
      field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect(window.location.hash, tag).toBe('#/ch/3');
    }
    $('.chapter h1').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); // 別的地方照常翻頁
    expect(window.location.hash).toBe('#/ch/4');
  });
  it('翻頁後焦點移到新頁的標題（螢幕閱讀器會唸出新的一頁，鍵盤也不會迷路）', () => {
    app.go('ch/3');
    expect(document.activeElement).toBe($('.chapter h1'));
    expect($('.chapter h1').getAttribute('tabindex')).toBe('-1');
    app.go('toc');
    expect(document.activeElement).toBe($('.toc h1'));
    app.go('quiz');
    expect(document.activeElement).toBe($('.quiz h1'));
  });
  it('一開始載入時不搶焦點', () => {
    boot({ hash: '#/ch/5' });
    expect(document.activeElement).not.toBe($('.chapter h1'));
  });
});

describe('每日三問放著過夜', () => {
  it('跨過午夜後打勾：畫面換成新的一天，只有剛勾的那一項，昨天的紀錄還在', () => {
    app.go('daily');
    $$('.daily-item input')[0].click();
    $$('.daily-item input')[1].click();
    expect($('.daily-count').textContent).toContain('2／3');

    now = new Date(2026, 10, 19, 7, 30); // 隔天早上，分頁沒關
    $$('.daily-item input')[2].click(); // 畫面上還沒勾的那一項

    expect(root.textContent).toContain('2026 年 11 月 19 日');
    expect($('.daily-count').textContent).toContain('1／3');
    expect($$('.daily-item input').map((b) => b.checked)).toEqual([false, false, true]);
    expect(daily.history(2)).toEqual([{ key: '2026-11-18', count: 2 }, { key: '2026-11-19', count: 1 }]);
    expect($('.daily-total').textContent).toBe('累積 3 件'); // 昨天的兩件還算在累積裡
  });
  it('跨過午夜後想取消昨天勾的那一項：不會變成在今天打勾', () => {
    app.go('daily');
    $$('.daily-item input')[0].click();
    now = new Date(2026, 10, 19, 7, 30);
    $$('.daily-item input')[0].click(); // 畫面上還是昨天的勾，使用者點它想取消
    expect($$('.daily-item input')[0].checked).toBe(false);
    expect(daily.countToday()).toBe(0);
    expect(daily.history(2)[0]).toEqual({ key: '2026-11-18', count: 1 });
  });
  it('分頁切回來時（visibilitychange），每日三問會換成今天', () => {
    app.go('daily');
    $$('.daily-item input')[0].click();
    now = new Date(2026, 10, 19, 7, 30);
    document.dispatchEvent(new window.Event('visibilitychange'));
    expect(root.textContent).toContain('2026 年 11 月 19 日');
    expect($$('.daily-item input').some((b) => b.checked)).toBe(false);
  });
  it('切回來時如果在別的頁面，不會把人捲回最上面（不重畫）', () => {
    app.go('ch/3');
    const before = $('.chapter');
    document.dispatchEvent(new window.Event('visibilitychange'));
    expect($('.chapter')).toBe(before);
  });
  it('切回來時如果正在玩「考考你」，題目不會被重畫掉', () => {
    app.go('quiz');
    $('[data-action="quiz-decode"]').click();
    const before = $('.quiz-say');
    document.dispatchEvent(new window.Event('visibilitychange'));
    expect($('.quiz-say')).toBe(before);
  });
});

describe('同時開兩個分頁', () => {
  it('另一個分頁走了幾步之後，這邊收到 storage 事件會更新頂列的數字', () => {
    app.go('ch/5');
    const other = createStore(bookStorage);
    for (let i = 0; i < 6; i += 1) other.lightLamp('ch08', i);
    window.dispatchEvent(new window.StorageEvent('storage', { key: SAVE_KEY }));
    expect($('.tb-lamps').textContent).toBe('腳印 6／90');
  });
  it('這邊再走一步，不會把另一個分頁的進度蓋掉', () => {
    app.go('ch/5');
    const other = createStore(bookStorage);
    for (let i = 0; i < 6; i += 1) other.lightLamp('ch08', i);
    $$('.lamp')[0].click();
    expect($('.tb-lamps').textContent).toBe('腳印 7／90');
    expect(createStore(bookStorage).totalLit()).toBe(7);
  });
  it('這一步已經在另一個分頁走過了：這邊點它，畫面也會留下腳印（只是不再播動畫）', () => {
    app.go('ch/5');
    createStore(bookStorage).lightLamp('ch05', 0);
    $$('.lamp')[0].click();
    expect($$('.lamp')[0].classList.contains('lit')).toBe(true);
    expect($$('.lamp')[0].classList.contains('pop')).toBe(false);
    expect($$('.lamp-row .plain')[0].hidden).toBe(false);
    expect($('.lamp-count').textContent).toBe('已走 1／5 步');
  });
  it('另一個分頁玩了「考考你」：這邊玩完一回合，兩邊的累計加在一起', () => {
    createStore(bookStorage).addQuizRound(5, 2);
    app.go('quiz');
    $('[data-action="quiz-chain"]').click();
    while ($('.quiz-option')) { $('.quiz-option').click(); $('[data-action="quiz-next"]').click(); }
    expect(store.quizStats().rounds).toBe(2);
    expect(store.quizStats().asked).toBe(10);
    expect(createStore(bookStorage).quizStats().rounds).toBe(2);
  });
  it('這本書的三個存檔（進度、每日三問、偏好）有變動，或整個儲存空間被清空（key 是 null），都會重新讀', () => {
    app.go('ch/5');
    const spies = [vi.spyOn(store, 'refresh'), vi.spyOn(daily, 'refresh'), vi.spyOn(prefs, 'refresh')];
    for (const k of [SAVE_KEY, DAILY_KEY, PREFS_KEY, null]) {
      window.dispatchEvent(new window.StorageEvent('storage', { key: k }));
    }
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(4);
  });
  it('和這本書無關的 storage 事件不理會（包括同一個網域底下同系列別本書的存檔）', () => {
    app.go('ch/5');
    const spy = vi.spyOn(store, 'refresh');
    for (const k of ['someone-else', 'ganyingBook.v1', 'yinzhiBook.v1', 'yinzhiDaily.v1', 'yinzhiPrefs.v1']) {
      window.dispatchEvent(new window.StorageEvent('storage', { key: k }));
    }
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('嵌在別的網頁裡（iframe）', () => {
  it('有觸控螢幕的電腦：在文章裡的書上往右滑是翻書，不能把整篇文章帶走', () => {
    boot({ embedded: true });
    expect(document.documentElement.classList.contains('embedded')).toBe(true);
    boot();
    expect(document.documentElement.classList.contains('embedded')).toBe(false); // 直接開書的人不受影響
    // 只給有滑鼠或觸控板的電腦：手機加了這條，兩指放大之後就不能一指左右移動畫面
    const css = readFileSync('css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/@media \(any-pointer: coarse\) and \(any-pointer: fine\) \{\s*html\.embedded \{ touch-action: pan-y pinch-zoom; \}\s*\}/);
    expect(css.match(/touch-action/g)).toHaveLength(1);
  });
  it('翻頁用 replace，不替外面的網頁多塞「上一頁」', () => {
    boot({ embedded: true });
    const replace = vi.spyOn(window.location, 'replace').mockImplementation((h) => { window.location.hash = h; });
    app.go('ch/1'); app.go('ch/2'); app.go('ch/3');
    expect(replace.mock.calls.map((c) => c[0])).toEqual(['#/ch/1', '#/ch/2', '#/ch/3']);
    expect($('.chapter h1').textContent).toBe('入則孝（二）');
  });
  it('不是嵌入時照常留下瀏覽歷程（返回鍵可以回上一頁）', () => {
    const replace = vi.spyOn(window.location, 'replace');
    app.go('ch/1'); app.go('ch/2');
    expect(replace).not.toHaveBeenCalled();
  });
  it('封面提醒：在新分頁開啟，進度保存得比較久', () => {
    boot({ embedded: true });
    const link = $('.embed-note a');
    expect(link.getAttribute('href')).toBe(BOOK_URL);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect($('.embed-note').textContent).toBe('你正在文章裡閱讀。在新分頁開啟整本書，畫面比較大，進度也保存得比較久。');
  });
  it('不是嵌入時沒有這段提醒', () => {
    expect($('.embed-note')).toBeNull();
  });
  it('關於本書說明：隔一段時間沒回來、或嵌在別的網頁裡，紀錄可能被瀏覽器清掉', () => {
    app.go('about');
    expect(root.textContent).toContain('Safari');
    expect(root.textContent).toContain('不會上傳');
  });
});

describe('點一列時，不要誤觸', () => {
  it('點原文那一行就能走那一步（手機上那顆腳印很小，不必點得那麼準）', () => {
    app.go('ch/5');
    const row = $$('.lamp-row')[1];
    row.querySelector('.raw-line').click();
    expect(store.isLit('ch05', 1)).toBe(true);
    expect(row.querySelector('.lamp').classList.contains('lit')).toBe(true);
    expect(row.querySelector('.plain').hidden).toBe(false);
  });
  it('點已經展開的白話或補充說明（人家在讀），不算點這一列', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const row = $$('.lamp-row')[SAMPLE.noteRow];
    row.querySelector('.lamp').click();
    const light = vi.spyOn(store, 'lightLamp');
    row.querySelector('.plain p').click();
    row.querySelector('.collation').click();
    row.querySelector('.plain').click();
    expect(light).not.toHaveBeenCalled();
    expect(row.querySelector('.plain').hidden).toBe(false);
  });
  it('點難詞、點打開的註解，都不會順便走那一步', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const row = $$('.lamp-row')[0];
    row.querySelector('.term').click();
    expect(row.querySelector('.gloss-note').hidden).toBe(false);
    row.querySelector('.gloss-note').click();
    expect(store.totalLit()).toBe(0);
    expect(row.querySelector('.plain').hidden).toBe(true);
    row.querySelector('.raw-line').click(); // 點原文其他地方才是點這一列
    expect(store.isLit(SAMPLE.id, 0)).toBe(true);
  });
  it('拖曳選取原文時不會走那一步', () => {
    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => '兄道友，弟道恭' });
    app.go('ch/5');
    $$('.lamp-row .raw-line')[0].click();
    expect(store.totalLit()).toBe(0);
    expect($$('.lamp-row .plain')[0].hidden).toBe(true);
  });
  it('直接點腳印那顆按鈕，就算有選取也照樣走那一步（那是明確的操作）', () => {
    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => '兄道友，弟道恭' });
    app.go('ch/5');
    $$('.lamp')[0].click();
    expect(store.totalLit()).toBe(1);
  });
  it('點腳印那顆按鈕只算一次（不會按鈕算一次、整列又算一次）', () => {
    app.go('ch/5');
    const light = vi.spyOn(store, 'lightLamp');
    $$('.lamp')[2].click();
    expect(light).toHaveBeenCalledTimes(1);
    expect(light).toHaveBeenCalledWith('ch05', 2);
  });
});

describe('大圖開著的時候，後面的頁面不能操作', () => {
  it('頁面設成 inert，關掉後恢復', () => {
    app.go('ch/3');
    $('.chapter .zoom-btn').click();
    expect(root.inert).toBe(true);
    lb().click();
    expect(root.inert).toBe(false);
  });
  it('就算有人按到後面的「下一頁」，也不會翻頁', () => {
    app.go('ch/3');
    $('.chapter .zoom-btn').click();
    $('[data-action="next"]').click();
    app.go('toc');
    expect(window.location.hash).toBe('#/ch/3');
    expect(isOpen()).toBe(true);
  });
});

describe('難詞', () => {
  it('不是用 <button>（按鈕裡的字不能斷行，長詞會把一行撐壞），但鍵盤一樣能操作', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const term = $$('.term').find((t) => t.textContent === SAMPLE.rowTerm);
    expect(term.tagName).toBe('SPAN');
    expect(term.getAttribute('role')).toBe('button');
    expect(term.getAttribute('tabindex')).toBe('0');
    term.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(term.getAttribute('aria-expanded')).toBe('true');
    expect($('.gloss-note:not([hidden])').textContent).toContain('偷偷收起來');
    term.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(term.getAttribute('aria-expanded')).toBe('false');
    expect(store.totalLit()).toBe(0); // 用鍵盤開關註解，也不會順便走那一步
  });
  it('在難詞上按方向鍵不會被當成開關', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const term = $$('.term')[0];
    term.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(term.getAttribute('aria-expanded')).toBe('false');
  });
  it('資料裡引用的每一個詞條，都真的畫成了可以點的字（沒有因為位置重疊被吃掉）', () => {
    let total = 0;
    for (const ch of book.chapters) {
      for (const b of ch.blocks) {
        for (const t of b.type === 'list' ? b.items : [b]) {
          const want = (t.terms || []).length;
          const { node } = rawWithTerms(t.raw, t.terms, book.glossary);
          expect(node.querySelectorAll('.term').length, `${ch.id}｜${t.raw.slice(0, 12)}`).toBe(want);
          expect(node.textContent, ch.id).toBe(t.raw);
          // 畫出來的每一個難詞，字就是那個詞條的字
          expect([...node.querySelectorAll('.term')].map((n) => n.textContent).sort(), t.raw)
            .toEqual((t.terms || []).map((key) => book.glossary[key].term).sort());
          total += want;
        }
      }
    }
    expect(total).toBeGreaterThan(100);
  });
  it('排成兩行之後也一樣：每一個詞條都還在，只多一個換行，而且換行不會把一個詞拆開', () => {
    for (const ch of book.chapters) {
      for (const item of ch.blocks[0].items) {
        const { node } = rawWithTerms(item.raw, item.terms, book.glossary, { breakAt: rowBreak(item.raw) });
        expect(node.textContent, item.raw).toBe(item.raw);
        expect(node.querySelectorAll('.term').length, item.raw).toBe((item.terms || []).length);
        const breaks = [...node.querySelectorAll('br.row-break')];
        expect(breaks, item.raw).toHaveLength(1);
        expect(breaks[0].parentElement, item.raw).toBe(node);
        expect(node.querySelectorAll('br'), item.raw).toHaveLength(1);
      }
    }
  });
  it('每一頁畫出來的難詞數，和資料裡引用的一樣多', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      const want = ch.blocks.flatMap((b) => (b.type === 'list' ? b.items : [b])).reduce((n, t) => n + (t.terms || []).length, 0);
      expect($$('.sutra .term'), ch.id).toHaveLength(want);
    }
  });
});

describe('一句三個字是一組：放不下時整句換行，不會只掉一個字', () => {
  it('書裡每一列都分成四句，每句三個字加一個標點；標音開、關都一樣，原文一字不差', () => {
    for (const ch of book.chapters) {
      for (const item of lampList(ch).items) {
        const { node, setReadings } = rawWithTerms(item.raw, item.terms, book.glossary, { breakAt: rowBreak(item.raw), phrases: true });
        const text = (n) => { const c = n.cloneNode(true); c.querySelectorAll('rt').forEach((rt) => rt.remove()); return c.textContent; };
        for (const readings of [null, [...item.raw].map((c) => (/[，；：。？！]/.test(c) ? null : 'ㄧ')), null]) {
          setReadings(readings);
          expect([...node.children].map((n) => n.className), item.raw).toEqual(['phrase', 'phrase', 'row-break', 'phrase', 'phrase']);
          expect([...node.querySelectorAll('.phrase')].map(text), item.raw).toEqual(item.raw.match(/.{4}/g));
          expect(text(node)).toBe(item.raw);
        }
      }
    }
  });
});

describe('rawWithTerms 的換行（breakAt）', () => {
  const raw = '父母呼，應勿緩；父母命，行勿懶。';
  const glossary = { 應: { term: '應', note: '回應。' }, 命: { term: '命', note: '吩咐。' }, 跨行: { term: '緩；父', note: '測試用：跨過換行位置的詞。' } };
  const html = (node) => node.innerHTML;

  it('沒給 breakAt、-1、0、超出範圍：不換行', () => {
    for (const opts of [undefined, {}, { breakAt: -1 }, { breakAt: 0 }, { breakAt: 16 }, { breakAt: 99 }]) {
      const { node } = rawWithTerms(raw, [], {}, opts);
      expect(node.querySelectorAll('br'), JSON.stringify(opts)).toHaveLength(0);
      expect(html(node), JSON.stringify(opts)).toBe(raw);
    }
  });
  it('換行落在普通文字中間：那段文字切成兩片，中間放一個 <br class="row-break">', () => {
    const { node } = rawWithTerms(raw, [], {}, { breakAt: 8 });
    expect(html(node)).toBe('父母呼，應勿緩；<br class="row-break">父母命，行勿懶。');
    expect(node.textContent).toBe(raw);
  });
  it('有難詞的列：難詞照樣標，換行在兩行之間', () => {
    const { node } = rawWithTerms(raw, ['應', '命'], glossary, { breakAt: rowBreak(raw) });
    expect(node.textContent).toBe(raw);
    expect([...node.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.tagName === 'BR' ? '<br>' : `[${n.textContent}]`)))
      .toEqual(['父母呼，', '[應]', '勿緩；', '<br>', '父母', '[命]', '，行勿懶。']);
  });
  it('換行的位置正好是難詞的開頭：換行放在難詞前面', () => {
    const g = { 父母命: { term: '父母命', note: '測試用。' } };
    const { node } = rawWithTerms('甲乙丙，丁戊己；父母命，行勿懶。', ['父母命'], g, { breakAt: 8 });
    expect([...node.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.tagName === 'BR' ? '<br>' : `[${n.textContent}]`)))
      .toEqual(['甲乙丙，丁戊己；', '<br>', '[父母命]', '，行勿懶。']);
  });
  it('萬一難詞跨過換行的位置：寧可不換行，也不把一個詞拆開', () => {
    const { node } = rawWithTerms(raw, ['跨行'], glossary, { breakAt: 8 });
    expect(node.querySelectorAll('br')).toHaveLength(0);
    expect(node.querySelector('.term').textContent).toBe('緩；父');
    expect(node.textContent).toBe(raw);
  });
  it('加上注音、再拿掉：換行一直都在，原文一個字都不動', () => {
    const { node, setReadings } = rawWithTerms(raw, ['應'], glossary, { breakAt: 8 });
    const plain = html(node);
    setReadings([...raw].map((c) => (/[㐀-鿿]/.test(c) ? 'ㄚ' : null)));
    expect(node.querySelectorAll('br.row-break')).toHaveLength(1);
    expect(node.querySelectorAll('ruby')).toHaveLength(12);
    const copy = node.cloneNode(true);
    copy.querySelectorAll('rt').forEach((rt) => rt.remove());
    expect(copy.textContent).toBe(raw);
    setReadings(null);
    expect(html(node)).toBe(plain);
  });
});

describe('一步一腳印：圖載不到', () => {
  it('九格的格子還在、還能點去各篇（只是底下沒有圖）', () => {
    app.go('land');
    $('.land-frame img').dispatchEvent(new window.Event('error'));
    expect($('.land-frame').classList.contains('art-missing')).toBe(true);
    expect($$('.land-tile')).toHaveLength(9);
    $$('.land-tile')[2].click();
    expect(window.location.hash).toBe('#/ch/5'); // 第三格是〈出則弟〉，第一頁是第 5 頁
  });
});

describe('各頁的插圖載不到', () => {
  it('只收起那一張圖的框，這一頁的原文和腳印照樣能用', () => {
    app.go('ch/2');
    $('.ch-side img').dispatchEvent(new window.Event('error'));
    expect($('.ch-side .art-frame').classList.contains('art-missing')).toBe(true);
    $$('.lamp')[0].click();
    expect(store.isLit('ch02', 0)).toBe(true);
    expect($$('.lamp-row .plain')[0].hidden).toBe(false);
    app.go('ch/3'); // 別頁的圖不受影響
    expect($('.ch-side .art-frame').classList.contains('art-missing')).toBe(false);
  });
});
