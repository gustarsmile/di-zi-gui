// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { loadBookFromDisk, loadSampleBook, loadZhuyinFromDisk, SAMPLE, memoryStorage } from './helpers/loadBook.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { lampList, chapterTitle, chapterRaw, pages, plotCount, partChapters, rowPlain } from '../js/book.js';
import { annotate } from '../js/zhuyin.js';
import { noteWithPinyin } from '../js/pinyin.js';
import { OVERVIEW_GROUPS, partLabel } from '../js/ui/chapterView.js';
import { landPlots } from '../js/ui/landView.js';
import { PARTS, LAMP_COUNTS, LAND_ART, LAND_ALT, COVER_ALT, SOURCE, SAVE_KEY, DAILY_KEY, GA_MEASUREMENT_ID } from '../js/config.js';

const book = loadBookFromDisk();
// 情境題、難詞、補充說明、分組、段落的互動用樣本書測（第 3 頁是測試自己準備的固定內容，見 helpers/loadBook.js）
const sample = loadSampleBook();
const noSpeech = () => createSpeech({ synth: undefined, Utterance: undefined });

function fakeSpeech() {
  const spoken = [];
  class U { constructor(t) { this.text = t; } }
  const synth = { getVoices: () => [{ lang: 'zh-TW', name: 'v' }], speak: (u) => spoken.push(u), cancel() {} };
  return { speech: createSpeech({ synth, Utterance: U }), spoken };
}

let root; let store; let daily; let app;
function boot({ speech = noSpeech(), storage = memoryStorage(), dailyStorage = memoryStorage(), hash = '', book: which = book } = {}) {
  app?.destroy(); // 上一個測試的 app 不要留在頁面上繼續聽鍵盤
  window.location.hash = hash;
  root = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(root);
  store = createStore(storage);
  daily = createDaily(dailyStorage, () => new Date(2026, 10, 18, 12));
  app = createApp({ root, book: which, store, daily, speech, win: window });
  app.render();
  return app;
}
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const text = () => root.textContent;
const texts = (sel) => $$(sel).map((n) => n.textContent);

// 腳印在程式裡沿用《太上感應篇》那本的名字（lamp、lit、lightLamp），畫面上一律稱「腳印」「步」
const idOf = (no) => `ch${String(no).padStart(2, '0')}`;
const page = (no) => book.chapters[no - 1];
const lightPage = (no) => lampList(page(no)).items.forEach((_, i) => store.lightLamp(idOf(no), i));
// 把八篇都走完（每一頁的腳印全部走過）。skip 是要跳過的那一頁。「古今對照」另外算（store.setMatchDone）
function finishChapters(skip = null) {
  for (const ch of book.chapters) if (ch.no !== skip) lightPage(ch.no);
}
// 「一步一腳印」九格的名字，照翻頁的順序：八篇，然後是古今對照
const PLOT_NAMES = [...PARTS, '古今對照'];
// 各篇的第一頁、最後一頁、一共幾步
const FIRST_PAGE = [1, 2, 5, 7, 10, 13, 16, 17];
const LAST_PAGE = [1, 4, 6, 9, 12, 15, 16, 18];
const PART_STEPS = [2, 14, 11, 17, 15, 15, 4, 12];
// 「考考你」的範圍：亮著的是哪幾顆
const quizScope = () => texts('.quiz-chip.on');
// 一列原文排成幾行（一個 <br> 換一行；注音的 <rt> 不算字）
function linesOf(node) {
  const lines = [''];
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) lines[lines.length - 1] += c.textContent;
      else if (c.tagName === 'BR') lines.push('');
      else if (c.tagName !== 'RT') walk(c);
    }
  };
  walk(node);
  return lines;
}

beforeEach(() => { boot(); });

describe('測試用的對照表', () => {
  it('各篇的第一頁、最後一頁、步數，和資料算出來的一樣', () => {
    PARTS.forEach((name, i) => {
      const list = partChapters(book.chapters, i + 1);
      expect(list[0].no, name).toBe(FIRST_PAGE[i]);
      expect(list.at(-1).no, name).toBe(LAST_PAGE[i]);
      expect(list.reduce((n, c) => n + LAMP_COUNTS[c.no - 1], 0), name).toBe(PART_STEPS[i]);
    });
    expect(PART_STEPS.reduce((a, b) => a + b, 0)).toBe(90);
  });
});

describe('封面', () => {
  it('有書名、署名、簡介和「開始閱讀」', () => {
    expect($('.cover h1').textContent).toBe('弟子規');
    expect($('.cover-kicker').textContent).toBe('親子共讀・互動電子書');
    expect($('.cover-by').textContent).toBe(SOURCE.byline);
    expect($('.cover-by').textContent).toContain('李毓秀'); // 署名的措辭在 config.js 的 SOURCE.byline，這裡只守「有寫是誰」
    expect($('.cover-by').textContent).toContain('賈存仁');
    expect($('.cover-intro').textContent).toContain('「首孝弟，次謹信。」');
    expect($('.cover-intro').textContent).toContain('全文 1,080 個字');
    expect($('.cover-intro').textContent).toContain('走完 90 步');
    expect($('[data-action="start"]').textContent).toBe('開始閱讀');
    expect($('[data-action="continue"]')).toBeNull();
    expect($('.cover-art img').getAttribute('src')).toBe('assets/art/cover.webp');
    expect($('.cover-art img').getAttribute('alt')).toBe(COVER_ALT);
  });
  it('簡介引的「首孝弟，次謹信。」是書裡的原文，連標點都一樣', () => {
    expect(chapterRaw(page(1))).toContain('首孝弟，次謹信。');
  });
  it('按「開始閱讀」到第一頁', () => {
    $('[data-action="start"]').click();
    expect(window.location.hash).toBe('#/ch/1');
    expect($('.chapter h1').textContent).toBe('總敘');
  });
  it('讀過之後回封面，會出現「繼續閱讀」並帶回上次的那一頁', () => {
    app.go('ch/5');
    app.go('');
    const btn = $('[data-action="continue"]');
    expect(btn.textContent).toContain('第二篇 出則弟（一）');
    btn.click();
    expect(window.location.hash).toBe('#/ch/5');
  });
  it('「繼續閱讀」寫的是第幾篇和頁名（總敘是「開篇」）；這時另有「從頭開始」', () => {
    const label = (route) => { app.go(route); app.go(''); return $('[data-action="continue"]').textContent; };
    expect(label('ch/1')).toBe('繼續閱讀：開篇 總敘');
    expect(label('ch/3')).toBe('繼續閱讀：第一篇 入則孝（二）');
    expect(label('ch/9')).toBe('繼續閱讀：第三篇 謹（三）');
    expect(label('ch/16')).toBe('繼續閱讀：第六篇 親仁');
    expect(label('ch/18')).toBe('繼續閱讀：第七篇 餘力學文（二）');
    expect($('[data-action="start"]').textContent).toBe('從頭開始');
    $('[data-action="start"]').click();
    expect(window.location.hash).toBe('#/ch/1');
  });
  it('存檔裡的「上次位置」不是真的書頁（舊版、被改過、別本書的頁次、不算書頁的頁面）→ 不顯示「繼續閱讀」', () => {
    for (const last of ['ch/99', 'ch/19', 'ch/20', 'ch/0', 'toc', 'quiz', 'daily', 'about', 'xyz']) {
      const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify({ v: 1, lamps: {}, seen: [], scenario: {}, match: false, last }) });
      boot({ storage });
      expect($('[data-action="continue"]'), last).toBeNull();
      expect($('[data-action="start"]'), last).toBeTruthy();
    }
  });
  it('上次停在古今對照，也能繼續', () => {
    app.go('match'); app.go('');
    expect($('[data-action="continue"]').textContent).toBe('繼續閱讀：古今對照');
  });
  it('舊的紀錄停在「一步一腳印」（以前會把它也記成讀到的地方）：接最後翻到的新頁；一頁都沒翻過就是還沒開始', () => {
    const at = (seen) => {
      boot({ storage: memoryStorage({ [SAVE_KEY]: JSON.stringify({ v: 1, lamps: {}, seen, scenario: {}, match: false, last: 'land' }) }) });
      return $('[data-action="continue"]')?.textContent ?? null;
    };
    expect(at(['ch01', 'ch02', 'ch03'])).toBe('繼續閱讀：第一篇 入則孝（二）');
    expect(at(book.chapters.map((c) => c.id))).toBe('繼續閱讀：第七篇 餘力學文（二）');
    expect(at([])).toBeNull();
  });
  it('目錄、一步一腳印、考考你、每日三問、關於本書不算「讀到哪」：去過這些頁，「繼續閱讀」還是原來那一頁', () => {
    app.go('ch/7');
    for (const route of ['toc', 'land', 'quiz', 'daily', 'about']) app.go(route);
    expect(store.getLast()).toBe('ch/7');
    app.go('');
    expect($('[data-action="continue"]').textContent).toBe('繼續閱讀：第三篇 謹（一）');
  });
  it('封面不顯示頂列，其他頁有', () => {
    expect($('.topbar').hidden).toBe(true);
    app.go('toc');
    expect($('.topbar').hidden).toBe(false);
    app.go('');
    expect($('.topbar').hidden).toBe(true);
  });
  it('還沒開始讀不顯示進度；光是翻過也不顯示；走過一步之後才顯示', () => {
    expect($('.cover-progress')).toBeNull();
    app.go('ch/1'); // 每一頁都有腳印，翻過不算
    app.go('');
    expect($('.cover-progress')).toBeNull();
    store.lightLamp('ch01', 0);
    app.go('');
    expect($('.cover-progress').textContent).toBe('腳印 1／90　已開 0／9 格');
    store.lightLamp('ch01', 1); // 〈總敘〉兩步走完，開一格
    app.go('');
    expect($('.cover-progress').textContent).toBe('腳印 2／90　已開 1／9 格');
  });
  it('一步都還沒走、只完成了「古今對照」，也顯示進度（配對完成算一格）', () => {
    store.setMatchDone();
    app.go('');
    expect($('.cover-progress').textContent).toContain('腳印 0／90');
    expect($('.cover-progress').textContent).toContain('已開 1／9 格');
  });
  it('有「考考你」的按鈕，直接到小遊戲，範圍是全部', () => {
    const btn = $('.cover-actions [data-action="quiz"]');
    expect(btn.textContent).toBe('考考你：接龍・解碼');
    expect(texts('.cover-actions button')).toEqual(['開始閱讀', '考考你：接龍・解碼']);
    btn.click();
    expect(window.location.hash).toBe('#/quiz');
    expect($('.quiz h1').textContent).toBe('考考你');
    expect(quizScope()).toEqual(['全部']);
  });
  it('先前在某一篇的最後一頁選過範圍，再從封面進「考考你」，範圍回到全部', () => {
    app.go('ch/16');
    $('.quiz-cta [data-action="quiz"]').click();
    expect(quizScope()).toEqual(['親仁']);
    app.go('');
    expect(texts('.cover-actions button')).toEqual(['繼續閱讀：第六篇 親仁', '從頭開始', '考考你：接龍・解碼']);
    $('.cover-actions [data-action="quiz"]').click();
    expect(quizScope()).toEqual(['全部']);
  });
  it('下面有目錄、每日三問、關於本書三個連結', () => {
    expect(texts('.cover-links button')).toEqual(['目錄', '每日三問', '關於本書']);
    $$('.cover-links button')[1].click();
    expect(window.location.hash).toBe('#/daily');
    app.go('');
    $$('.cover-links button')[0].click();
    expect(window.location.hash).toBe('#/toc');
    app.go('');
    $$('.cover-links button')[2].click();
    expect(window.location.hash).toBe('#/about');
  });
});

describe('頂列', () => {
  it('中間是書名，按了回封面；完整的說明寫在 aria-label', () => {
    app.go('ch/3');
    const title = $('.tb-title');
    expect(title.textContent).toBe('弟子規');
    expect(title.getAttribute('aria-label')).toBe('弟子規：回封面');
    title.click();
    expect(window.location.hash).toBe('#/');
    expect($('.cover')).toBeTruthy();
  });
  it('右邊是腳印數「腳印 n／90」，按了到「一步一腳印」', () => {
    app.go('ch/5');
    expect($('.tb-lamps').textContent).toBe('腳印 0／90');
    $$('.lamp')[0].click();
    expect($('.tb-lamps').textContent).toBe('腳印 1／90');
    expect($('.tb-lamps').getAttribute('aria-label')).toBe('已經走了 1 步，全書 90 步。前往「一步一腳印」');
    $('.tb-lamps').click();
    expect(window.location.hash).toBe('#/land');
  });
  it('左邊是目錄', () => {
    app.go('ch/3');
    expect($('.tb-btn').textContent).toBe('目錄');
    $('.tb-btn').click();
    expect(window.location.hash).toBe('#/toc');
  });
});

describe('章節頁', () => {
  it('十八頁都能畫出來，標題、副題、導讀、原文、白話、帶走的一句話都在', () => {
    expect(book.chapters).toHaveLength(18);
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($('.chapter h1').textContent, ch.id).toBe(chapterTitle(ch));
      expect($('.ch-sub').textContent, ch.id).toBe(ch.subtitle);
      expect($('.ch-side .lead').textContent, ch.id).toBe(noteWithPinyin(ch.lead));
      expect($('.sec-head h2').textContent, ch.id).toBe('原文');
      const first = lampList(ch).items[0];
      expect($('.sutra').textContent, ch.id).toContain(first.raw);
      expect($('.sutra').textContent, ch.id).toContain(rowPlain(first));
      expect($('.chapter img').getAttribute('src'), ch.id).toBe(`assets/art/${ch.art}`);
      expect($('.chapter img').getAttribute('alt'), ch.id).toBe(ch.alt);
      expect($('.takeaway').textContent, ch.id).toBe(ch.takeaway);
      expect($('.chapter').classList.contains(`kind-${ch.kind}`), ch.id).toBe(true);
    }
  });
  it('頁名：分成幾頁的篇帶著（一）（二）（三），只有一頁的篇就是篇名', () => {
    const title = (no) => { app.go(`ch/${no}`); return $('.chapter h1').textContent; };
    expect(title(1)).toBe('總敘');
    expect([2, 3, 4].map(title)).toEqual(['入則孝（一）', '入則孝（二）', '入則孝（三）']);
    expect([5, 6].map(title)).toEqual(['出則弟（一）', '出則弟（二）']);
    expect(title(16)).toBe('親仁');
    expect([17, 18].map(title)).toEqual(['餘力學文（一）', '餘力學文（二）']);
  });
  it('原文一字不漏、照順序出現在畫面上（每一頁）', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect(texts('.sutra .raw').join(''), ch.id).toBe(chapterRaw(ch));
    }
  });
  it('頁首寫這一頁屬於第幾篇：總敘是「開篇」，其餘是第一篇到第七篇', () => {
    const kicker = (no) => { app.go(`ch/${no}`); return $('.ch-kicker').textContent; };
    expect(kicker(1)).toBe('開篇');
    expect([2, 3, 4].map(kicker)).toEqual(['第一篇', '第一篇', '第一篇']);
    expect(kicker(5)).toBe('第二篇');
    expect(kicker(9)).toBe('第三篇');
    expect(kicker(12)).toBe('第四篇');
    expect(kicker(13)).toBe('第五篇');
    expect(kicker(16)).toBe('第六篇');
    expect([17, 18].map(kicker)).toEqual(['第七篇', '第七篇']);
    expect(PARTS.map((_, i) => partLabel(i + 1))).toEqual(['開篇', '第一篇', '第二篇', '第三篇', '第四篇', '第五篇', '第六篇', '第七篇']);
  });
  it('看過的頁會記下來，並更新「上次讀到」', () => {
    app.go('ch/4');
    expect(store.isSeen('ch04')).toBe(true);
    expect(store.getLast()).toBe('ch/4');
  });
  it('上一頁、下一頁照頁序走；最後一頁（第 18 頁）之後是古今對照，再來是一步一腳印', () => {
    app.go('ch/18');
    expect($('[data-action="prev"]').textContent).toBe('‹ 餘力學文（一）');
    expect($('[data-action="next"]').textContent).toBe('古今對照 ›');
    $('[data-action="next"]').click();
    expect(window.location.hash).toBe('#/match');
    expect($('[data-action="prev"]').textContent).toBe('‹ 餘力學文（二）');
    expect($('[data-action="next"]').textContent).toBe('一步一腳印 ›');
    $('[data-action="next"]').click();
    expect(window.location.hash).toBe('#/land');
    $('[data-action="prev"]').click();
    expect(window.location.hash).toBe('#/match');
    $('[data-action="prev"]').click();
    expect(window.location.hash).toBe('#/ch/18');
    app.go('ch/1');
    expect($('[data-action="prev"]').textContent).toBe('‹ 封面');
    expect($('[data-action="next"]').textContent).toBe('入則孝（一） ›');
    $('[data-action="prev"]').click();
    expect(window.location.hash).toBe('#/');
  });
  it('翻頁鈕上寫的是上一頁、下一頁的頁名（同一篇的幾頁靠序號分辨）', () => {
    for (const ch of book.chapters.slice(1, 17)) {
      app.go(`ch/${ch.no}`);
      expect($('[data-action="prev"]').textContent, ch.id).toBe(`‹ ${chapterTitle(page(ch.no - 1))}`);
      expect($('[data-action="next"]').textContent, ch.id).toBe(`${chapterTitle(page(ch.no + 1))} ›`);
    }
    app.go('ch/3');
    $('[data-action="next"]').click();
    expect(window.location.hash).toBe('#/ch/4');
    $('[data-action="prev"]').click();
    $('[data-action="prev"]').click();
    expect(window.location.hash).toBe('#/ch/2');
  });
  it('第一頁有「全書八篇」一覽，點一下跳到那一篇的第一頁', () => {
    app.go('ch/1');
    expect($('.overview h2').textContent).toBe('全書八篇');
    expect(texts('.overview-chip .chip-name')).toEqual(PARTS);
    expect(texts('.overview-chip .chip-sub')).toHaveLength(8);
    expect(texts('.overview-chip .chip-sub').every((s) => s.trim().length > 0)).toBe(true); // 每一篇都有一句話的說明
    expect(new Set(texts('.overview-chip .chip-sub')).size).toBe(8);
    expect(texts('.overview-group')).toEqual(OVERVIEW_GROUPS.map(([title]) => title));
    const chip = (i) => { app.go('ch/1'); return $$('.overview-chip')[i]; };
    PARTS.forEach((name, i) => {
      expect(chip(i).textContent, name).toContain(name);
      chip(i).click();
      expect(window.location.hash, name).toBe(`#/ch/${FIRST_PAGE[i]}`);
    });
  });
  it('一覽的分組把八篇各放進一組，沒有漏掉也沒有重複', () => {
    expect(OVERVIEW_GROUPS.flatMap(([, parts]) => parts)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    app.go('ch/1');
    expect($$('.overview-chips').map((wrap) => wrap.querySelectorAll('.overview-chip').length)).toEqual(OVERVIEW_GROUPS.map(([, parts]) => parts.length));
  });
  it('一覽上的進度：每一篇走了幾步／共幾步（分成幾頁的篇，各頁加起來）；整篇走完才打勾', () => {
    const progress = () => { app.go('ch/1'); return $$('.overview-chip .chip-progress'); };
    let p = progress();
    expect(p.map((n) => n.textContent)).toEqual(['0／2', '0／14', '0／11', '0／17', '0／15', '0／15', '0／4', '0／12']);
    expect(p.map((n) => n.textContent)).toEqual(PART_STEPS.map((n) => `0／${n}`));
    expect(p.map((n) => n.classList.contains('done'))).toEqual(Array(8).fill(false));

    store.lightLamp('ch05', 0); store.lightLamp('ch06', 0); store.lightLamp('ch18', 5);
    p = progress();
    expect(p[2].textContent).toBe('2／11'); // 第 5、6 頁各一步
    expect(p[7].textContent).toBe('1／12');
    expect(p[2].classList.contains('done')).toBe(false);

    lightPage(1);
    p = progress();
    expect(p[0].textContent).toBe('2／2');
    expect(p[0].classList.contains('done')).toBe(true);

    lightPage(5); // 〈出則弟〉的第一頁走完，第二頁還沒
    p = progress();
    expect(p[2].textContent).toBe('6／11');
    expect(p[2].classList.contains('done')).toBe(false);
    lightPage(6);
    p = progress();
    expect(p[2].textContent).toBe('11／11');
    expect(p[2].classList.contains('done')).toBe(true);
  });
  it('只有第一頁有一覽', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('.overview'), ch.id).toHaveLength(ch.no === 1 ? 1 : 0);
    }
  });
  it('書裡每一頁都只有腳印清單：沒有段落，也沒有「白話：開／關」按鈕（白話是點了才出現）', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('.passage'), ch.id).toHaveLength(0);
      expect($$('[data-action="toggle-plain"]'), ch.id).toHaveLength(0);
      expect($$('.sutra .lamps'), ch.id).toHaveLength(1);
      expect($$('.lamp-row .plain').every((p) => p.hidden), ch.id).toBe(true);
    }
  });
  it('有段落的頁（樣本）才有「白話：開／關」：可以收起來再打開', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const toggle = $('[data-action="toggle-plain"]');
    expect(toggle.textContent).toBe('白話：開');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect($('.passage .plain').hidden).toBe(false);
    toggle.click();
    expect($$('.passage .plain').every((p) => p.hidden)).toBe(true);
    expect(toggle.textContent).toBe('白話：關');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    toggle.click();
    expect($('.passage .plain').hidden).toBe(false);
    expect(toggle.textContent).toBe('白話：開');
  });
  it('有段落也有清單的頁（樣本）：白話開關只管段落，清單裡還沒走的白話不會跟著跑出來', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    const toggle = $('[data-action="toggle-plain"]');
    toggle.click();
    expect($$('.passage .plain').every((p) => p.hidden)).toBe(true);
    toggle.click();
    expect($$('.passage .plain').every((p) => !p.hidden)).toBe(true);
    expect($$('.lamp-row .plain').every((p) => p.hidden)).toBe(true);
    // 清單裡已經走過的那一步，白話也不受開關影響
    $$('.lamp')[0].click();
    toggle.click();
    expect($$('.lamp-row .plain')[0].hidden).toBe(false);
  });
  it('每一篇的最後一頁請讀者去「考考你」，並且先替他選好這一篇；其他頁沒有', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('.quiz-cta'), ch.id).toHaveLength(LAST_PAGE.includes(ch.no) ? 1 : 0);
      expect($$('.chapter [data-action="quiz"]'), ch.id).toHaveLength(LAST_PAGE.includes(ch.no) ? 1 : 0);
    }
    LAST_PAGE.forEach((no, i) => {
      app.go(`ch/${no}`);
      expect($('.quiz-cta p').textContent, PARTS[i]).toBe(`〈${PARTS[i]}〉讀到這裡。記得多少？來玩接龍和解碼。`);
      const btn = $('.quiz-cta [data-action="quiz"]');
      expect(btn.textContent, PARTS[i]).toBe(`考考你：${PARTS[i]}`);
      btn.click();
      expect(window.location.hash, PARTS[i]).toBe('#/quiz');
      expect(quizScope(), PARTS[i]).toEqual([PARTS[i]]); // 只選了這一篇，「全部」沒亮
    });
  });
  it('最後一頁有前往「一步一腳印」的按鈕；其他頁沒有', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('.cta:not(.quiz-cta)'), ch.id).toHaveLength(ch.no === 18 ? 1 : 0);
    }
    expect($('.cta:not(.quiz-cta) p').textContent).toBe('全文到這裡結束。你走過的每一步，都留在「一步一腳印」裡。');
    expect($('.cta:not(.quiz-cta) button').textContent).toBe('去看「一步一腳印」');
    $('.cta:not(.quiz-cta) button').click();
    expect(window.location.hash).toBe('#/land');
  });
  it('右欄的順序：原文 →（第一頁的一覽）→ 情境題 →（考考你）→（全文結束）→ 帶走的一句話 → 翻頁', () => {
    const order = (no) => { app.go(`ch/${no}`); return [...$('.ch-main').children].map((n) => n.className); };
    expect(order(1)).toEqual(['sutra', 'overview', 'scenario', 'cta quiz-cta', 'takeaway', 'pager']);
    expect(order(2)).toEqual(['sutra', 'scenario', 'takeaway', 'pager']);
    expect(order(4)).toEqual(['sutra', 'scenario', 'cta quiz-cta', 'takeaway', 'pager']);
    expect(order(18)).toEqual(['sutra', 'scenario', 'cta quiz-cta', 'cta', 'takeaway', 'pager']);
  });
});

describe('腳印', () => {
  it('第 6 頁有 6 步，一開始都還沒走，白話藏著', () => {
    app.go('ch/6');
    expect($$('.lamp')).toHaveLength(6);
    expect($$('.lamp.lit')).toHaveLength(0);
    expect($$('.lamp').every((b) => b.getAttribute('aria-pressed') === 'false')).toBe(true);
    expect($$('.lamp').map((b) => b.getAttribute('aria-label'))).toEqual(['第 1 步', '第 2 步', '第 3 步', '第 4 步', '第 5 步', '第 6 步']);
    expect($$('.lamp-row .plain').every((p) => p.hidden)).toBe(true);
    expect($('.lamp-count').textContent).toBe('已走 0／6 步');
    expect($('.tb-lamps').textContent).toContain('0／90');
  });
  it('點一下：留下腳印、顯示白話、計數加一、存進進度', () => {
    app.go('ch/6');
    $$('.lamp')[0].click();
    expect($$('.lamp')[0].classList.contains('lit')).toBe(true);
    expect($$('.lamp')[0].classList.contains('pop')).toBe(true); // 新走的才播動畫
    expect($$('.lamp')[0].getAttribute('aria-pressed')).toBe('true');
    expect($$('.lamp-row')[0].classList.contains('lit')).toBe(true);
    expect($$('.lamp-row .plain')[0].hidden).toBe(false);
    expect($$('.lamp-row .plain')[1].hidden).toBe(true); // 別列的白話還藏著
    expect($('.tb-lamps').textContent).toContain('1／90');
    expect($('.lamp-count').textContent).toBe('已走 1／6 步');
    expect(store.isLit('ch06', 0)).toBe(true);
  });
  it('白話是那一列前後兩句的白話接起來（資料的 says）', () => {
    app.go('ch/6');
    const item = lampList(page(6)).items[0];
    $$('.lamp')[0].click();
    expect($$('.lamp-row .plain')[0].querySelector('p').textContent).toBe(item.says[0] + item.says[1]);
    expect($$('.lamp-row .plain')[0].querySelectorAll('p:not(.collation)')).toHaveLength(1); // 接成一段，不是兩段
  });
  it('每一頁、每一列點了都看得到自己的白話', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      lampList(ch).items.forEach((item, i) => {
        $$('.lamp')[i].click();
        const plain = $$('.lamp-row')[i].querySelector('.plain');
        expect(plain.hidden, item.raw).toBe(false);
        expect(plain.querySelector('p').textContent, item.raw).toBe(rowPlain(item));
      });
    }
    expect(store.totalLit()).toBe(90);
  });
  it('重複點同一步不會重複計數', () => {
    app.go('ch/6');
    $$('.lamp')[0].click(); $$('.lamp')[0].click();
    expect(store.totalLit()).toBe(1);
    expect($('.tb-lamps').textContent).toContain('1／90');
    expect($$('.lamp-row .plain')[0].hidden).toBe(false); // 再點一次不會把白話收回去
  });
  it('離開再回來，走過的還在', () => {
    app.go('ch/6');
    $$('.lamp')[2].click();
    app.go('ch/7'); app.go('ch/6');
    expect($$('.lamp')[2].classList.contains('lit')).toBe(true);
    expect($$('.lamp')[2].classList.contains('pop')).toBe(false); // 回來時不再播一次動畫
    expect($$('.lamp-row .plain')[2].hidden).toBe(false);
    expect($$('.lamp.lit')).toHaveLength(1);
    expect($('.lamp-count').textContent).toBe('已走 1／6 步');
  });
  it('一頁走完就出現訊息，人留在這一頁：沒有連結把讀到一半的人帶走，格子照樣開一格', () => {
    app.go('ch/16');
    expect($('.lamps-done').hidden).toBe(true);
    $$('.lamp').slice(0, 3).forEach((p) => p.click());
    expect($('.lamps-done').hidden).toBe(true); // 還差一步
    $$('.lamp')[3].click();
    expect($('.lamps-done').hidden).toBe(false);
    expect($('.lamps-done').textContent).toBe('〈親仁〉走完了。往下還有「生活裡的這一頁」。');
    expect($$('.lamps-done button, .lamps-done a')).toHaveLength(0);
    expect(window.location.hash).toBe('#/ch/16');
    expect(store.isPartComplete(book.chapters, 7)).toBe(true);
    app.go('land');
    expect($$('.land-tile')[6].classList.contains('clear')).toBe(true);
  });
  it('分成幾頁的篇：每一頁說的都是自己這一頁；全部的頁都走完才開一格', () => {
    app.go('ch/5');
    $$('.lamp').forEach((p) => p.click());
    expect($('.lamps-done').hidden).toBe(false);
    expect($('.lamps-done').textContent).toBe('〈出則弟（一）〉走完了。往下還有「生活裡的這一頁」。');
    expect(store.isChapterComplete(page(5))).toBe(true);
    expect(store.isPartComplete(book.chapters, 3)).toBe(false);
    app.go('land');
    expect($$('.land-tile')[2].classList.contains('soil')).toBe(true);

    app.go('ch/6'); // 這一篇的另一頁也走完，才開一格
    $$('.lamp').slice(0, 5).forEach((p) => p.click());
    expect($('.lamps-done').hidden).toBe(true);
    $$('.lamp')[5].click();
    expect($('.lamps-done').textContent).toBe('〈出則弟（二）〉走完了。往下還有「生活裡的這一頁」。');
    app.go('land');
    expect($$('.land-tile')[2].classList.contains('clear')).toBe(true);
    app.go('ch/5'); // 回到第一頁，訊息還在
    expect($('.lamps-done').textContent).toBe('〈出則弟（一）〉走完了。往下還有「生活裡的這一頁」。');
  });
  it('不照順序走也一樣：最後才走完的是中間那一頁，那一篇照樣算走完', () => {
    lightPage(2); lightPage(4);
    app.go('ch/3');
    expect($('.lamps-done').hidden).toBe(true);
    $$('.lamp').forEach((p) => p.click());
    expect($('.lamps-done').hidden).toBe(false);
    expect(store.completedParts(book.chapters)).toEqual([2]);
  });
  it('十八頁一頁一頁走完：訊息寫的是這一頁的頁名，「往下還有什麼」和接下來真正的標題一樣', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($('.lamps-done').hidden, ch.id).toBe(true);
      $$('.lamp').forEach((p) => p.click());
      expect($('.lamps-done').hidden, ch.id).toBe(false);
      // 經文後面、一直到情境題為止，每一段的標題都要在訊息裡（第 1 頁中間多了「全書八篇」）
      const heads = [];
      for (let sec = $('.sutra').nextElementSibling; ; sec = sec.nextElementSibling) {
        heads.push(`「${sec.querySelector('h2').textContent}」`);
        if (sec.classList.contains('scenario')) break;
      }
      expect(heads.length, ch.id).toBe(ch.no === 1 ? 2 : 1);
      expect($('.lamps-done').textContent, ch.id).toBe(`〈${chapterTitle(ch)}〉走完了。往下還有${heads.join('和')}。`);
      expect($$('.lamps-done button, .lamps-done a'), ch.id).toHaveLength(0);
    }
    expect(store.totalLit()).toBe(90);
    expect($('.tb-lamps').textContent).toBe('腳印 90／90');
  });
  it('每一頁的步數等於該頁清單的列數，也等於 config 的 LAMP_COUNTS；清單的名目和說明照資料顯示', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($$('.lamp'), ch.id).toHaveLength(lampList(ch).items.length);
      expect($$('.lamp'), ch.id).toHaveLength(LAMP_COUNTS[ch.no - 1]);
      expect($('.lamp-count').textContent, ch.id).toBe(`已走 0／${LAMP_COUNTS[ch.no - 1]} 步`);
      expect($('.list-name').textContent, ch.id).toBe(lampList(ch).name);
      expect($('.list-note').textContent, ch.id).toBe(lampList(ch).nameNote);
      expect($$('.lamp').map((b) => b.getAttribute('aria-label')), ch.id).toEqual(lampList(ch).items.map((_, i) => `第 ${i + 1} 步`));
    }
  });
  it('每一頁的清單樣式和上面那句提示都一樣', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($('.lamps').classList.contains('tone-good'), ch.id).toBe(true);
      expect($('.lamps > .hint').textContent, ch.id).toBe('點一下，看白話，往前走一步。');
    }
  });
  it('一列排成兩行：前兩句一行、後兩句一行，中間只多一個換行，字一個都不動', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      const nodes = $$('.lamp-row .raw');
      lampList(ch).items.forEach((item, i) => {
        const node = nodes[i];
        expect(node.textContent, item.raw).toBe(item.raw);
        const breaks = [...node.querySelectorAll('br')];
        expect(breaks, item.raw).toHaveLength(1);
        expect(breaks[0].className, item.raw).toBe('row-break');
        expect(breaks[0].parentElement, item.raw).toBe(node); // 換行不會落在難詞裡面
        const lines = linesOf(node);
        expect(lines, item.raw).toEqual([[...item.raw].slice(0, 8).join(''), [...item.raw].slice(8).join('')]);
        for (const line of lines) expect(line, item.raw).toMatch(/^[㐀-鿿]{3}，[㐀-鿿]{3}[；？：。]$/);
      });
    }
    app.go('ch/2');
    expect(linesOf($$('.lamp-row .raw')[0])).toEqual(['父母呼，應勿緩；', '父母命，行勿懶。']);
  });
});

describe('清單分組', () => {
  it('每一組有小標，各自是一個清單；腳印的編號接著數下去', () => {
    boot({ book: sample });
    app.go(`ch/${SAMPLE.no}`);
    expect(texts('.lamp-group')).toEqual(SAMPLE.groups.map(([name]) => name));
    expect($$('.lamp-list').map((ol) => ol.querySelectorAll('.lamp-row').length)).toEqual(SAMPLE.groups.map(([, size]) => size));
    for (const h of $$('.lamp-group')) {
      expect(h.tagName).toBe('H3');
      expect(h.nextElementSibling.tagName).toBe('OL'); // 小標後面緊接著它那一組
      expect(h.nextElementSibling.classList.contains('lamp-list')).toBe(true);
    }
    expect($$('.lamp')).toHaveLength(4);
    expect($$('.lamp').map((b) => b.getAttribute('aria-label'))).toEqual(Array.from({ length: 4 }, (_, i) => `第 ${i + 1} 步`));
    expect($('.lamp-count').textContent).toBe('已走 0／4 步');
    // 分了組，點的還是原來那一列：第二組的第二步是全頁的第 3 步，第三組的第一步是全頁的第 4 步
    $$('.lamp-list')[1].querySelectorAll('.lamp')[1].click();
    expect(store.isLit(SAMPLE.id, 2)).toBe(true);
    expect(store.totalLit()).toBe(1);
    expect($$('.lamp-list')[1].querySelectorAll('.plain')[1].textContent).toBe(SAMPLE.rowPlain(2));
    $$('.lamp-list')[2].querySelector('.lamp').click();
    expect(store.isLit(SAMPLE.id, 3)).toBe(true);
    expect($$('.lamp-list')[2].querySelector('.plain').textContent).toBe(SAMPLE.rowPlain(3));
  });
  it('樣本那一頁的原文沒有被動到：段落加清單，還是書裡第 3 頁的原文', () => {
    expect(chapterRaw(sample.chapters[SAMPLE.no - 1])).toBe(chapterRaw(page(SAMPLE.no)));
    expect(sample.chapters[SAMPLE.no - 1].blocks[0].raw).toBe(SAMPLE.passageRaw);
    expect(lampList(sample.chapters[SAMPLE.no - 1]).items.map((it) => it.raw)).toEqual(SAMPLE.rowRaws);
  });
  it('書裡的清單都沒有分組：每一頁就是一整個清單，沒有小標', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect(lampList(ch).items.some((it) => it.group), ch.id).toBe(false);
      expect($$('.lamp-group'), ch.id).toHaveLength(0);
      expect($$('.lamp-list'), ch.id).toHaveLength(1);
      expect($$('.lamp-list .lamp-row'), ch.id).toHaveLength(LAMP_COUNTS[ch.no - 1]);
    }
  });
});

describe('情境題', () => {
  beforeEach(() => { boot({ book: sample }); app.go(`ch/${SAMPLE.no}`); });

  it('選一個選項就顯示那個選項的回饋，並記下來', () => {
    const opts = $$('.scenario .option');
    expect(opts).toHaveLength(3);
    expect($('.scenario h2').textContent).toBe('生活裡的這一頁');
    expect($('.scenario .prompt').textContent).toBe(SAMPLE.scenario.prompt);
    expect($('.scenario .reply').hidden).toBe(true);
    expect($('.scenario .hint').textContent).toBe('沒有標準答案，也不計分。大人和孩子可以各選一個，聊聊為什麼。');
    opts[1].click();
    expect($('.scenario .reply').hidden).toBe(false);
    expect($('.scenario .reply').textContent).toBe('樣本回饋乙');
    expect(opts[1].classList.contains('chosen')).toBe(true);
    expect(opts.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
    expect(store.getScenario(SAMPLE.id)).toBe(1);
  });
  it('可以改選', () => {
    $$('.scenario .option')[0].click();
    $$('.scenario .option')[2].click();
    expect($$('.scenario .option.chosen')).toHaveLength(1);
    expect($('.scenario .reply').textContent).toBe('樣本回饋丙');
    expect(store.getScenario(SAMPLE.id)).toBe(2);
  });
  it('回到這一頁時，上次的選擇還在', () => {
    $$('.scenario .option')[0].click();
    app.go('ch/5'); app.go(`ch/${SAMPLE.no}`);
    expect($$('.scenario .option')[0].classList.contains('chosen')).toBe(true);
    expect($('.scenario .reply').hidden).toBe(false);
    expect($('.scenario .reply').textContent).toBe('樣本回饋甲');
  });
  it('選情境題不算走一步', () => {
    $$('.scenario .option')[0].click();
    expect(store.totalLit()).toBe(0);
  });
  it('帶走的一句話照資料顯示', () => {
    expect($('.takeaway').textContent).toBe(SAMPLE.takeaway);
  });
  it('書裡每一頁的情境題都畫得出來：題目和三個選項與資料一致', () => {
    boot();
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect($('.scenario .prompt').textContent, ch.id).toBe(ch.scenario.prompt);
      expect(texts('.scenario .option'), ch.id).toEqual(ch.scenario.options.map((o) => o.text));
      $$('.scenario .option')[2].click();
      expect($('.scenario .reply').textContent, ch.id).toBe(ch.scenario.options[2].reply);
    }
  });
});

describe('難詞註解', () => {
  beforeEach(() => { boot({ book: sample }); app.go(`ch/${SAMPLE.no}`); });

  it('點難詞出現註解，再點一次收起來', () => {
    const term = $$('.lamp-row .term').find((b) => b.textContent === SAMPLE.rowTerm);
    expect(term).toBeTruthy();
    term.click();
    expect($('.gloss-note:not([hidden])').textContent).toContain('私藏');
    expect($('.gloss-note:not([hidden])').textContent).toContain('樣本註解：偷偷收起來。');
    expect($('.gloss-note:not([hidden])').getAttribute('role')).toBe('note');
    term.click();
    expect($('.gloss-note:not([hidden])')).toBeNull();
  });
  it('同一段點另一個詞，註解換成新的', () => {
    const first = $('.passage');
    const terms = [...first.querySelectorAll('.term')];
    expect(terms.map((t) => t.textContent)).toEqual(SAMPLE.passageTerms);
    expect(terms.map((t) => t.textContent)).toEqual(['擅為', '虧']);
    terms[0].click();
    terms[1].click();
    const open = [...first.querySelectorAll('.gloss-note:not([hidden])')];
    expect(open).toHaveLength(1);
    expect(open[0].textContent).toContain('樣本註解：有欠缺。');
    expect(open[0].textContent).not.toContain('沒有問過');
    expect(terms[0].getAttribute('aria-expanded')).toBe('false');
    expect(terms[1].getAttribute('aria-expanded')).toBe('true');
  });
  it('一個詞在原文裡出現兩次，只標第一次（「勿擅為；苟擅為」）', () => {
    const raw = $('.passage .raw');
    expect(raw.textContent.split('擅為')).toHaveLength(3);
    expect([...raw.querySelectorAll('.term')].filter((t) => t.textContent === '擅為')).toHaveLength(1);
    expect(raw.textContent.indexOf('擅為')).toBe(raw.textContent.indexOf(raw.querySelector('.term').textContent));
    expect(raw.firstChild.textContent).toBe('事雖小，勿'); // 難詞前面的字是普通文字
  });
  it('註解按鈕不會改動原文', () => {
    const [passage, list] = sample.chapters[SAMPLE.no - 1].blocks;
    expect($('.passage .raw').textContent).toBe(passage.raw);
    expect($('.passage .raw').textContent).toBe('事雖小，勿擅為；苟擅為，子道虧。');
    expect(texts('.lamp-row .raw')).toEqual(list.items.map((it) => it.raw));
    expect(texts('.lamp-row .raw')[0]).toBe('物雖小，勿私藏；苟私藏，親心傷。');
  });
  it('段落的白話照資料顯示；段落不分行（只有清單的列才排成兩行）', () => {
    expect($('.passage .plain').textContent).toBe(SAMPLE.passagePlain);
    expect($$('.passage .raw br')).toHaveLength(0);
    expect($$('.lamp-row .raw br')).toHaveLength(4);
  });
  it('書裡的資料：同一列有幾個難詞時，一次只開一條註解，寫的是那個詞條的註解', () => {
    boot();
    app.go('ch/1');
    const item = lampList(page(1)).items[0]; // 弟子規，聖人訓；首孝弟，次謹信。
    const entries = item.terms.map((key) => book.glossary[key]);
    expect(entries.length).toBeGreaterThan(1);
    const row = $$('.lamp-row')[0];
    const terms = [...row.querySelectorAll('.term')];
    expect(terms.map((t) => t.textContent).sort()).toEqual(entries.map((e) => e.term).sort());
    // 畫面上的難詞照原文的順序排
    const at = terms.map((t) => item.raw.indexOf(t.textContent));
    expect(at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1]))).toBe(true);
    for (const term of terms) {
      term.click();
      expect(row.querySelectorAll('.gloss-note:not([hidden])')).toHaveLength(1);
      expect(row.querySelector('.gloss-note strong').textContent).toBe(term.textContent);
      const entry = entries.find((e) => e.term === term.textContent);
      expect(row.querySelector('.gloss-note').textContent).toBe(`${entry.term}　${noteWithPinyin(entry.note)}`);
      expect(terms.filter((t) => t.getAttribute('aria-expanded') === 'true')).toEqual([term]);
    }
    expect(store.totalLit()).toBe(0); // 點難詞不算走一步
  });
});

describe('朗讀', () => {
  it('瀏覽器不支援時，沒有朗讀鈕', () => {
    app.go('ch/3');
    expect($('.btn-speak')).toBeNull();
  });
  it('支援時，按下去一句一句唸這一頁的原文；再按一次停止', () => {
    const { speech, spoken } = fakeSpeech();
    boot({ speech });
    app.go('ch/1');
    const btn = $('.btn-speak');
    expect(btn.textContent).toBe('朗讀');
    btn.click();
    expect(spoken.map((u) => u.text)).toEqual(['弟子規，聖人訓；', '首孝弟，次謹信。', '汎愛眾，而親仁；', '有餘力，則學文。']);
    expect(spoken.map((u) => u.text).join('')).toBe(chapterRaw(page(1)));
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(btn.textContent).toBe('停止朗讀');
    btn.click();
    expect(speech.isSpeaking()).toBe(false);
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(btn.textContent).toBe('朗讀');
  });
  it('每一頁都唸得出來，唸的就是那一頁的原文', () => {
    const { speech, spoken } = fakeSpeech();
    boot({ speech });
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      spoken.length = 0;
      $('.btn-speak').click();
      expect(spoken.map((u) => u.text).join(''), ch.id).toBe(chapterRaw(ch));
      expect(speech.isSpeaking(), ch.id).toBe(true);
    }
  });
  it('白話和補充說明不算原文：展開之後朗讀，唸的還是只有原文', () => {
    const { speech, spoken } = fakeSpeech();
    boot({ speech });
    const noted = book.chapters.find((c) => lampList(c).items.some((it) => it.note)); // 有補充說明的頁
    app.go(`ch/${noted.no}`);
    $$('.lamp').forEach((p) => p.click());
    expect($$('.lamp-row .collation').length).toBeGreaterThan(0);
    expect($$('.lamp-row .plain').every((p) => !p.hidden)).toBe(true);
    $('.btn-speak').click();
    expect(spoken.map((u) => u.text).join('')).toBe(chapterRaw(noted));
  });
  it('翻到別頁就停止朗讀', () => {
    const { speech } = fakeSpeech();
    boot({ speech });
    app.go('ch/3');
    $('.btn-speak').click();
    expect(speech.isSpeaking()).toBe(true);
    app.go('ch/4');
    expect(speech.isSpeaking()).toBe(false);
  });
});

describe('古今對照', () => {
  const { pairs } = book.match;
  const rightOf = (left) => $$('.match-right button').find((r) => r.dataset.key === left.dataset.key);
  const pairAll = () => {
    for (const left of $$('.match-left button')) {
      left.click();
      rightOf(left).click();
    }
  };
  it('左右各八個：左邊是原文和白話，右邊是今天做得到的事（順序打亂）', () => {
    app.go('match');
    expect($('.match .ch-kicker').textContent).toBe('小複習');
    expect($('.match h1').textContent).toBe('古今對照');
    expect($('.match .lead').textContent).toBe(book.match.lead);
    expect($$('.match-left button')).toHaveLength(8);
    expect($$('.match-right button')).toHaveLength(8);
    expect(texts('.match-left .match-name')).toEqual(pairs.map((p) => p.raw));
    expect(texts('.match-left .match-sub')).toEqual(pairs.map((p) => p.plain));
    expect(texts('.match-right .match-now').sort()).toEqual(pairs.map((p) => p.now).sort());
    // 右邊每一顆配的是資料裡同一組的例子，而且只寫例子：不能把原文也寫在上面（那就不用猜了）
    for (const b of $$('.match-right button')) {
      const pair = pairs.find((p) => p.id === b.dataset.key);
      expect(b.textContent).toBe(pair.now);
      expect(b.querySelector('.match-name')).toBeNull();
    }
  });
  it('點左邊的一句：問它換成今天是哪一件事', () => {
    app.go('match');
    const left = $$('.match-left button')[2];
    left.click();
    expect(left.classList.contains('selected')).toBe(true);
    expect($('.match-msg').textContent).toBe(`「${pairs[2].raw}」換成今天，是哪一件事？`);
    $$('.match-left button')[3].click(); // 改選另一句：只會有一個被選著
    expect($$('.match-left .selected')).toHaveLength(1);
    expect($('.match-msg').textContent).toBe(`「${pairs[3].raw}」換成今天，是哪一件事？`);
  });
  it('配對正確：兩邊都鎖住，訊息寫出這一組', () => {
    app.go('match');
    const left = $$('.match-left button')[0];
    left.click();
    const right = rightOf(left);
    right.click();
    expect(left.disabled).toBe(true);
    expect(right.disabled).toBe(true);
    expect(left.classList.contains('matched')).toBe(true);
    expect(right.classList.contains('matched')).toBe(true);
    expect($('.match-msg').textContent).toBe(`${pairs[0].raw} ↔ ${pairs[0].now}`);
    expect(store.isMatchDone()).toBe(false); // 才配了一組
  });
  it('配對錯誤：不鎖，可以再試', () => {
    app.go('match');
    const left = $$('.match-left button')[0];
    left.click();
    const wrong = $$('.match-right button').find((r) => r.dataset.key !== left.dataset.key);
    wrong.click();
    expect(left.disabled).toBe(false);
    expect(wrong.disabled).toBe(false);
    expect($('.match-msg').textContent).toBe('不是這一件，再想想。翻回前面看一眼也可以。');
    expect(wrong.classList.contains('shake')).toBe(true);
    expect($$('.matched')).toHaveLength(0);
    expect(store.isMatchDone()).toBe(false);
    rightOf(left).click(); // 左邊那一句還選著，直接再點對的就行
    expect(left.disabled).toBe(true);
  });
  it('八組全對：顯示完成並記錄，留在這一頁，格子照樣開一格', () => {
    app.go('match');
    expect($('.match-done').hidden).toBe(true);
    for (const left of $$('.match-left button').slice(0, 7)) { left.click(); rightOf(left).click(); }
    expect($('.match-done').hidden).toBe(true); // 還差一組
    expect(store.isMatchDone()).toBe(false);
    const last = $$('.match-left button')[7];
    last.click();
    rightOf(last).click();
    expect($('.match-done').hidden).toBe(false);
    expect($('.match-done').textContent).toContain(book.match.done);
    expect($('.match-msg').textContent).toBe('');
    expect(store.isMatchDone()).toBe(true);
    expect($$('.match-done button, .match-done a')).toHaveLength(0);
    expect(window.location.hash).toBe('#/match');
    app.go('land');
    expect($$('.land-tile')[8].classList.contains('clear')).toBe(true); // 「古今對照」那一格開了
  });
  it('完成過之後再進來：說明已經完成過，盤面重新開始，可以再玩一次', () => {
    app.go('match');
    expect(text()).not.toContain('你已經完成過這個配對');
    pairAll();
    app.go('ch/18'); app.go('match');
    expect(text()).toContain('你已經完成過這個配對，想再玩一次也可以。');
    expect($$('.matched')).toHaveLength(0);
    expect($('.match-done').hidden).toBe(true);
    expect(store.isMatchDone()).toBe(true);
  });
  it('沒先選左邊就點右邊，不會出錯', () => {
    app.go('match');
    expect(() => $$('.match-right button')[0].click()).not.toThrow();
    expect($$('.matched')).toHaveLength(0);
    expect($('.match-msg').textContent).toBe('先點左邊的一句原文，再點右邊。');
  });
  it('上一頁是全文的最後一頁，下一頁是一步一腳印', () => {
    app.go('match');
    expect($('[data-action="prev"]').textContent).toBe('‹ 餘力學文（二）');
    expect($('[data-action="next"]').textContent).toBe('一步一腳印 ›');
    $('[data-action="prev"]').click();
    expect(window.location.hash).toBe('#/ch/18');
  });
});

describe('一步一腳印', () => {
  const tiles = () => { app.go('land'); return $$('.land-tile'); };

  it('還沒有進度：九格都還沒開，寫著八篇的名字和「古今對照」，照翻頁的順序排', () => {
    app.go('land');
    expect($('.land .ch-kicker').textContent).toBe('你的進度');
    expect($('.land h1').textContent).toBe('一步一腳印');
    expect($$('.land-tile')).toHaveLength(9);
    expect($$('.land-tile.soil')).toHaveLength(9);
    expect($$('.land-tile.clear')).toHaveLength(0);
    expect(texts('.land-tile')).toEqual(PLOT_NAMES);
    expect(texts('.land-tile')).toEqual(['總敘', '入則孝', '出則弟', '謹', '信', '汎愛眾', '親仁', '餘力學文', '古今對照']);
    expect($$('.land-tile').map((t) => t.getAttribute('aria-label'))).toEqual(PLOT_NAMES.map((name) => `${name}：還沒開，前往這一篇`));
    expect($('.land-count').textContent).toBe('已開 0／9 格　腳印 0／90');
    expect($('.land-complete').hidden).toBe(true);
    expect($$('.land > .hint')).toHaveLength(1);
    expect($('.land > .hint').textContent).toBe('把一篇的腳印全部走完，那一格就會打開；「古今對照」配對完成也開一格。點還沒開的格子，可以前往那一篇。');
  });
  it('圖用的是 config 的 LAND_ART（不屬於任何一頁）；格子還沒全開時，圖的說明不透露畫的是什麼', () => {
    app.go('land');
    expect($('.land-frame img').getAttribute('src')).toBe(`assets/art/${LAND_ART}`);
    expect($('.land-frame img').getAttribute('alt')).toBe('被九格石板蓋住的一幅畫，走完一篇就開一格');
    expect(book.chapters.map((c) => c.art)).not.toContain(LAND_ART);
    expect($('.land-frame .land-grid')).toBeTruthy();
  });
  it('landPlots：九格＝八篇＋古今對照，照翻頁的順序；開了幾格和 state.js 的 plotsDone、book.js 的 plotCount 算的一致', () => {
    const ctx = { book, store };
    expect(landPlots(ctx).map((p) => p.name)).toEqual(PLOT_NAMES);
    expect(landPlots(ctx).map((p) => p.route)).toEqual([...FIRST_PAGE.map((no) => `ch/${no}`), 'match']);
    expect(landPlots(ctx)).toHaveLength(plotCount(book.chapters));
    // 每一格要去的頁在翻頁的順序裡越來越後面
    const order = pages(book.chapters);
    const at = landPlots(ctx).map((p) => order.indexOf(p.route));
    expect(at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1]))).toBe(true);

    const opened = () => landPlots(ctx).filter((p) => p.clear);
    expect(opened()).toEqual([]);
    lightPage(1); lightPage(16); store.setMatchDone();
    lightPage(5); store.markSeen('ch06'); store.lightLamp('ch06', 0); // 〈出則弟〉走完一頁，另一頁只翻過、只走了一步，不算
    expect(opened().map((p) => p.name)).toEqual(['總敘', '親仁', '古今對照']);
    expect(opened()).toHaveLength(store.plotsDone(book.chapters));
    finishChapters();
    expect(opened()).toHaveLength(9);
    expect(store.plotsDone(book.chapters)).toBe(9);
  });
  it('只有一頁的篇，那一頁走完就開那一格；光是翻到過不算', () => {
    app.go('ch/1');
    expect(tiles()[0].classList.contains('soil')).toBe(true);
    store.lightLamp('ch01', 0);
    expect(tiles()[0].classList.contains('soil')).toBe(true); // 還差一步
    store.lightLamp('ch01', 1);
    const t = tiles();
    expect(t[0].classList.contains('clear')).toBe(true);
    expect(t[0].classList.contains('soil')).toBe(false);
    expect(t[0].disabled).toBe(true);
    expect(t[0].textContent).toBe('');
    expect(t[0].getAttribute('aria-label')).toBe('總敘：已經打開');
    expect($$('.land-tile.soil')).toHaveLength(8);
    expect($('.land-count').textContent).toBe('已開 1／9 格　腳印 2／90');
  });
  it('分成幾頁的篇要每一頁都走完才開：只走完其中幾頁不算', () => {
    lightPage(7); lightPage(8);
    expect(tiles()[3].classList.contains('soil')).toBe(true);
    expect($('.land-count').textContent).toBe('已開 0／9 格　腳印 11／90');
    lampList(page(9)).items.slice(0, 5).forEach((_, i) => store.lightLamp('ch09', i));
    expect(tiles()[3].classList.contains('soil')).toBe(true); // 第 9 頁還差一步
    lightPage(9);
    expect(tiles()[3].classList.contains('clear')).toBe(true);
    expect(tiles()[3].getAttribute('aria-label')).toBe('謹：已經打開');
    expect($('.land-count').textContent).toBe('已開 1／9 格　腳印 17／90');
  });
  it('「古今對照」那一格要配對完成才開：光是翻到過不算', () => {
    app.go('match');
    expect(tiles()[8].classList.contains('soil')).toBe(true);
    expect(tiles()[8].textContent).toBe('古今對照');
    expect($('.land-count').textContent).toContain('已開 0／9 格');
    store.setMatchDone();
    expect(tiles()[8].classList.contains('clear')).toBe(true);
    expect(tiles()[8].getAttribute('aria-label')).toBe('古今對照：已經打開');
    expect($('.land-count').textContent).toBe('已開 1／9 格　腳印 0／90');
  });
  it('點還沒開的格子，前往那一篇的第一頁；「古今對照」那一格前往配對', () => {
    PARTS.forEach((name, i) => {
      tiles()[i].click();
      expect(window.location.hash, name).toBe(`#/ch/${FIRST_PAGE[i]}`);
    });
    tiles()[8].click();
    expect(window.location.hash).toBe('#/match');
  });
  it('這一篇有幾頁已經走完：點格子是去第一個還沒走完的頁', () => {
    lightPage(2);
    tiles()[1].click();
    expect(window.location.hash).toBe('#/ch/3');
    lightPage(3);
    tiles()[1].click();
    expect(window.location.hash).toBe('#/ch/4');
    // 跳著走：第 13、15 頁走完，還沒走的是第 14 頁
    lightPage(13); lightPage(15);
    tiles()[5].click();
    expect(window.location.hash).toBe('#/ch/14');
  });
  it('九格全開：格子拿掉，顯示全文的最後一列原文與白話', () => {
    finishChapters();
    store.setMatchDone();
    app.go('land');
    expect($$('.land-tile')).toHaveLength(0);
    expect($('.land-grid')).toBeNull();
    expect($('.land-frame img').getAttribute('alt')).toBe(LAND_ALT);
    expect($('.land-count').textContent).toBe('已開 9／9 格　腳印 90／90');
    expect($('.land-complete').hidden).toBe(false);
    const last = lampList(page(18)).items.at(-1);
    expect($('.land-complete .raw-line').textContent).toBe(last.raw);
    expect($('.land-complete .raw-line').textContent).toBe('勿自暴，勿自棄；聖與賢，可馴致。');
    expect($('.land-complete .plain').textContent).toBe(rowPlain(last));
    expect($('.land-thanks').textContent).toContain('九格都開了');
    expect($('.land-thanks').textContent).toContain('「馴致」');
    expect($$('.land > .hint')).toHaveLength(0); // 全開之後不再提示怎麼開格子
  });
  it('八篇都走完，只差「古今對照」，就還不算全開', () => {
    finishChapters();
    app.go('land');
    expect($$('.land-tile.soil')).toHaveLength(1);
    expect($$('.land-tile.soil')[0].textContent).toBe('古今對照');
    expect($('.land-count').textContent).toBe('已開 8／9 格　腳印 90／90');
    expect($('.land-complete').hidden).toBe(true);
  });
  it('只差一頁沒走完，就還不算全開：那一頁所在的那一篇還蓋著', () => {
    finishChapters(3); // 〈入則孝（二）〉還沒走
    store.setMatchDone();
    app.go('land');
    expect($$('.land-tile.soil')).toHaveLength(1);
    expect($$('.land-tile.soil')[0].textContent).toBe('入則孝');
    expect($('.land-complete').hidden).toBe(true);
    $$('.land-tile.soil')[0].click();
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('下面有前往「每日三問」「考考你」和目錄的按鈕；上一頁是古今對照，沒有下一頁', () => {
    app.go('land');
    expect(texts('.land-actions button')).toEqual(['每日三問', '考考你', '目錄']);
    expect($('[data-action="next"]')).toBeNull();
    expect($('[data-action="prev"]').textContent).toBe('‹ 古今對照');
    $('[data-action="prev"]').click();
    expect(window.location.hash).toBe('#/match');
    app.go('land');
    $$('.land-actions button')[0].click();
    expect(window.location.hash).toBe('#/daily');
    app.go('land');
    $$('.land-actions button')[2].click();
    expect(window.location.hash).toBe('#/toc');
  });
  it('讀到一半過來看進度：最上面就有「回到」那一頁的按鈕，頁尾的上一頁也是那一頁', () => {
    app.go('ch/3');
    $('.tb-lamps').click();
    expect(window.location.hash).toBe('#/land');
    expect($('[data-action="back"]').textContent).toBe('‹ 回到「入則孝（二）」');
    expect($('.land').firstElementChild).toBe($('[data-action="back"]')); // 不用往下找
    expect($('[data-action="prev"]').textContent).toBe('‹ 入則孝（二）');
    $('[data-action="back"]').click();
    expect(window.location.hash).toBe('#/ch/3');
    $('.tb-lamps').click();
    $('[data-action="prev"]').click();
    expect(window.location.hash).toBe('#/ch/3');
  });
  it('中間繞去目錄、每日三問、考考你，還是回得到原來讀的那一頁', () => {
    app.go('ch/8'); app.go('toc'); app.go('land');
    expect($('[data-action="back"]').textContent).toBe('‹ 回到「謹（二）」');
    app.go('daily'); app.go('quiz'); app.go('land');
    $('[data-action="back"]').click();
    expect(window.location.hash).toBe('#/ch/8');
  });
  it('照順序讀完過來的人不會看到「回到」；還沒讀過、直接從目錄過來的也沒有', () => {
    app.go('toc'); app.go('land');
    expect($('[data-action="back"]')).toBeNull();
    app.go('match');
    $('[data-action="next"]').click();
    expect(window.location.hash).toBe('#/land');
    expect($('[data-action="back"]')).toBeNull();
    expect($('[data-action="prev"]').textContent).toBe('‹ 古今對照');
  });
  it('最後一頁的按鈕跳過「古今對照」直接過來：可以回到最後一頁，不會漏掉中間那一頁', () => {
    app.go('ch/18');
    $('.cta:not(.quiz-cta) button').click();
    expect(window.location.hash).toBe('#/land');
    expect($('[data-action="back"]').textContent).toBe('‹ 回到「餘力學文（二）」');
    $('[data-action="back"]').click();
    expect(window.location.hash).toBe('#/ch/18');
  });
  it('從這裡進「考考你」，範圍是全部（先前選過的篇不留著）', () => {
    app.go('ch/4');
    $('.quiz-cta [data-action="quiz"]').click();
    expect(quizScope()).toEqual(['入則孝']);
    app.go('land');
    $$('.land-actions button')[1].click();
    expect(window.location.hash).toBe('#/quiz');
    expect(quizScope()).toEqual(['全部']);
  });
});

describe('每日三問', () => {
  it('三項，勾一項計數變 1／3', () => {
    app.go('daily');
    expect($('.daily .ch-kicker').textContent).toBe('把這本書帶回生活');
    expect($('.daily h1').textContent).toBe('每日三問');
    const boxes = $$('.daily-item input[type="checkbox"]');
    expect(boxes).toHaveLength(3);
    expect(texts('.daily-name')).toEqual(book.daily.items.map((it) => it.name));
    expect(texts('.daily-name')).toEqual(['對家人', '對自己', '對別人']);
    expect(texts('.daily-ask')).toEqual(book.daily.items.map((it) => it.ask));
    expect($('.daily-quote').textContent).toBe(book.daily.quote);
    expect($('.daily .lead').textContent).toBe(book.daily.intro);
    expect($('.daily-count').textContent).toBe('今天 0／3');
    boxes[0].click();
    expect($('.daily-count').textContent).toBe('今天 1／3');
    expect(daily.today()[0]).toBe(true);
  });
  it('顯示今天的日期與最近七天；每一天做到幾件寫在 aria-label', () => {
    app.go('daily');
    expect($('.daily-date').textContent).toBe('2026 年 11 月 18 日（三）');
    expect($$('.daily-day')).toHaveLength(7);
    expect($('.daily-day.today').getAttribute('aria-label')).toBe('11 月 18 日：沒有紀錄');
    $$('.daily-item input')[0].click();
    $$('.daily-item input')[1].click();
    expect($('.daily-day.today').getAttribute('aria-label')).toBe('11 月 18 日：2 件');
    expect($('.daily-day.today .daily-dot').textContent).toBe('2');
  });
  it('離開再回來，勾過的還在', () => {
    app.go('daily');
    $$('.daily-item input')[2].click();
    app.go('toc'); app.go('daily');
    expect($$('.daily-item input')[2].checked).toBe(true);
  });
  it('結語跟著今天勾了幾項換：還沒勾、勾了一些、三項全勾', () => {
    app.go('daily');
    const boxes = $$('.daily-item input');
    expect($('.daily-closing').textContent).toBe(book.daily.closing.none);
    boxes[0].click();
    expect($('.daily-closing').textContent).toBe(book.daily.closing.some);
    boxes[1].click(); boxes[2].click();
    expect($('.daily-count').textContent).toContain('3／3');
    expect($('.daily-closing').textContent).toBe(book.daily.closing.all);
  });
  it('累積幾件：勾了就加、取消就減，下面附一句說明', () => {
    app.go('daily');
    expect($('.daily-total').textContent).toBe('累積 0 件');
    expect($('.daily-sum-note').textContent).toBe(book.daily.totalNote);
    $$('.daily-item input')[0].click();
    $$('.daily-item input')[1].click();
    expect($('.daily-total').textContent).toBe('累積 2 件');
    $$('.daily-item input')[1].click();
    expect($('.daily-total').textContent).toBe('累積 1 件');
  });
  it('累積的數字包含以前的日子，和已經不留明細的舊紀錄（archived）', () => {
    const dailyStorage = memoryStorage({
      [DAILY_KEY]: JSON.stringify({ v: 1, days: { '2026-11-16': [true, true, false], '2026-11-17': [true, false, false] }, archived: 40 }),
    });
    boot({ dailyStorage });
    app.go('daily');
    expect($('.daily-total').textContent).toBe('累積 43 件');
    expect($('.daily-streak').textContent).toBe('已經連續 2 天');
    $$('.daily-item input')[2].click();
    expect($('.daily-total').textContent).toBe('累積 44 件');
    expect($('.daily-streak').textContent).toBe('已經連續 3 天');
  });
  it('勾「每日三問」不算走一步，也不影響閱讀進度', () => {
    app.go('daily');
    $$('.daily-item input').forEach((b) => b.click());
    expect(store.totalLit()).toBe(0);
    expect($('.tb-lamps').textContent).toBe('腳印 0／90');
  });
  it('下面有回目錄和「一步一腳印」的按鈕', () => {
    app.go('daily');
    expect(texts('.daily .land-actions button')).toEqual(['目錄', '一步一腳印']);
    $$('.daily .land-actions button')[1].click();
    expect(window.location.hash).toBe('#/land');
  });
});

describe('目錄', () => {
  const rowOf = (title) => $$('.toc-row').find((row) => row.querySelector('.toc-title').textContent === title);

  it('列出十八頁與其他頁，點了會過去', () => {
    app.go('toc');
    expect($('.toc h1').textContent).toBe('目錄');
    expect($$('.toc-chapter')).toHaveLength(18);
    expect(texts('.toc-row .toc-title')).toEqual([...book.chapters.map(chapterTitle), '古今對照', '一步一腳印', '考考你', '每日三問', '關於本書']);
    $$('.toc-chapter')[6].click();
    expect(window.location.hash).toBe('#/ch/7');
    for (const [title, route] of [['一步一腳印', 'land'], ['考考你', 'quiz'], ['每日三問', 'daily'], ['關於本書', 'about']]) {
      app.go('toc');
      rowOf(title).click();
      expect(window.location.hash, title).toBe(`#/${route}`);
    }
    for (const ch of book.chapters) {
      app.go('toc');
      $$('.toc-chapter')[ch.no - 1].click();
      expect(window.location.hash, ch.id).toBe(`#/ch/${ch.no}`);
    }
  });
  it('頁次是 1 到 18，頁名、副題照資料', () => {
    app.go('toc');
    expect(texts('.toc-chapter .toc-no')).toEqual(Array.from({ length: 18 }, (_, i) => String(i + 1)));
    expect(texts('.toc-chapter .toc-title')).toEqual(book.chapters.map(chapterTitle));
    expect(texts('.toc-chapter .toc-sub')).toEqual(book.chapters.map((c) => c.subtitle));
    expect(texts('.toc-extra .toc-no').every((s) => s === '◇')).toBe(true);
  });
  it('小標和第一頁「全書八篇」的分組一致，最後另有「其他」', () => {
    app.go('toc');
    expect(texts('.toc-section')).toEqual([...OVERVIEW_GROUPS.map(([title]) => title), '其他']);
    // 每個小標後面緊接著的，是那一組第一篇的第一頁
    OVERVIEW_GROUPS.forEach(([title, parts]) => {
      const h = $$('.toc-section').find((n) => n.textContent === title);
      expect(h.nextElementSibling.querySelector('.toc-title').textContent, title).toBe(chapterTitle(page(FIRST_PAGE[parts[0] - 1])));
    });
    // 一篇分成幾頁，小標只放一次，不會每一頁前面都放
    expect($$('.toc-section')).toHaveLength(OVERVIEW_GROUPS.length + 1);
    const other = $$('.toc-section').at(-1);
    expect(other.nextElementSibling.querySelector('.toc-title').textContent).toBe('一步一腳印');
  });
  it('「古今對照」排在最後一頁（第 18 頁）後面，點了會過去；完成之後標「完成」', () => {
    app.go('toc');
    expect(texts('.toc-row .toc-title').slice(17, 20)).toEqual(['餘力學文（二）', '古今對照', '一步一腳印']);
    expect($$('.toc-row')[18].querySelector('.toc-sub').textContent).toBe('帽子、門簾、馬和車，換成今天是什麼');
    expect($$('.toc-row')[18].querySelector('.toc-mark')).toBeNull(); // 還沒配對完成，不標
    $$('.toc-row')[18].click();
    expect(window.location.hash).toBe('#/match');
    store.setMatchDone();
    app.go('toc');
    expect($$('.toc-row')[18].querySelector('.toc-mark').textContent).toBe('完成');
    expect($$('.toc-row')[18].querySelector('.toc-mark').classList.contains('done')).toBe(true);
  });
  it('顯示各頁的進度：走了幾步／共幾步；整頁走完才打勾', () => {
    app.go('toc');
    expect(texts('.toc-chapter .toc-mark')).toEqual(LAMP_COUNTS.map((n) => `0／${n}`));
    expect($$('.toc-chapter .toc-mark.done')).toHaveLength(0);
    store.lightLamp('ch05', 0); store.lightLamp('ch05', 1);
    app.go('ch/3'); // 光是翻過，不會變成「已讀」
    app.go('toc');
    expect($$('.toc-chapter')[4].querySelector('.toc-mark').textContent).toBe('2／5');
    expect($$('.toc-chapter')[4].querySelector('.toc-mark').classList.contains('done')).toBe(false);
    expect($$('.toc-chapter')[2].querySelector('.toc-mark').textContent).toBe('0／5');
    lightPage(5);
    app.go('toc');
    expect($$('.toc-chapter')[4].querySelector('.toc-mark').textContent).toBe('5／5');
    expect($$('.toc-chapter')[4].querySelector('.toc-mark').classList.contains('done')).toBe(true);
    expect($$('.toc-chapter')[5].querySelector('.toc-mark').classList.contains('done')).toBe(false); // 同一篇的另一頁還沒走
  });
  it('「一步一腳印」那一列寫著已經開了幾格', () => {
    const landSub = () => { app.go('toc'); return rowOf('一步一腳印').querySelector('.toc-sub').textContent; };
    expect(landSub()).toBe('已開 0／9 格');
    lightPage(1);
    expect(landSub()).toBe('已開 1／9 格');
    lightPage(5); // 〈出則弟〉只走完一頁，不算
    expect(landSub()).toBe('已開 1／9 格');
    lightPage(6); store.setMatchDone();
    expect(landSub()).toBe('已開 3／9 格');
  });
  it('「考考你」那一列：還沒答對過，寫的是玩法；答對過，寫累計答對幾題', () => {
    const quizSub = () => { app.go('toc'); return rowOf('考考你').querySelector('.toc-sub').textContent; };
    expect(quizSub()).toBe('經典接龍、白話解碼，看看記得多少');
    store.addQuizRound(5, 0); // 玩過但一題都沒答對
    expect(quizSub()).toBe('經典接龍、白話解碼，看看記得多少');
    store.addQuizRound(5, 3);
    expect(quizSub()).toBe('經典接龍、白話解碼　累計答對 3 題');
    store.addQuizRound(4, 4);
    expect(quizSub()).toBe('經典接龍、白話解碼　累計答對 7 題');
  });
  it('從目錄進「考考你」，範圍是全部（先前選過的篇不留著）', () => {
    app.go('ch/9');
    $('.quiz-cta [data-action="quiz"]').click();
    expect(quizScope()).toEqual(['謹']);
    app.go('toc');
    rowOf('考考你').click();
    expect(quizScope()).toEqual(['全部']);
  });
  it('其他幾列的說明；「每日三問」寫的三項，就是那一頁的三項', () => {
    app.go('toc');
    expect(rowOf('每日三問').querySelector('.toc-sub').textContent).toBe('對家人、對自己、對別人，每天一分鐘');
    expect(rowOf('每日三問').querySelector('.toc-sub').textContent).toBe(`${book.daily.items.map((it) => it.name).join('、')}，每天一分鐘`);
    expect(rowOf('關於本書').querySelector('.toc-sub').textContent).toBe('作者、底本、注音與流通');
  });
});

describe('關於本書', () => {
  const all = book.chapters.map(chapterRaw).join('');

  it('有作者、底本、白話與註解的來源、流通與 AI 插圖的說明', () => {
    app.go('about');
    expect($('.about .ch-kicker').textContent).toBe('版權頁');
    expect($('.about h1').textContent).toBe('關於本書');
    expect(texts('.about-sec h2')).toEqual(['發現錯誤，或有建議？', '這是一篇什麼文字', '原文', '白話、註解與情境題', '注音、拼音、插圖與朗讀', '流通', '你的紀錄']);
    for (const s of ['李毓秀', '賈存仁', '訓蒙文', '1,080 字', '維基文庫', '《論語・學而》', '公有領域', '非營利', 'AI', '不會上傳', '蔬米 OMILKYWAY']) {
      expect(text(), s).toContain(s);
    }
    // 帶著時代背景的句子怎麼處理（data.test.js 守的是資料裡真的有說明）
    expect(text()).toContain('並在旁邊用一句話說明背景');
  });
  it('說的句數、字數、篇名都和書對得上', () => {
    app.go('about');
    expect(text()).toContain('全文三百六十句、一千零八十個字，三個字一句');
    expect(all.split(/[，；。？：]/).filter(Boolean)).toHaveLength(360);
    expect(SOURCE.chars).toBe(1080);
    expect(text()).toContain(`本書的原文共 ${SOURCE.chars.toLocaleString('en-US')} 字`);
    expect(text()).toContain(`分成總敘和七篇：${PARTS.slice(1).join('、')}。`);
    expect(PARTS[0]).toBe('總敘');
  });
  it('引的《論語》那段話；書裡別的地方若也引了這一段，引的要一字不差', () => {
    app.go('about');
    const quote = '「弟子入則孝，出則弟，謹而信，汎愛眾，而親仁。行有餘力，則以學文。」';
    expect(text()).toContain(quote);
    // 例如第一頁第一列的補充說明：凡是以「弟子入則孝」開頭的引文，都要和這裡的一樣
    const elsewhere = [...JSON.stringify([book.chapters, book.glossary]).matchAll(/「弟子入則孝[^」]*」/g)].map((m) => m[0]);
    for (const q of elsewhere) expect(q).toBe(quote);
  });
  it('和維基文庫不同的那兩個字，說的和書裡的原文對得上（fidelity.test.js 釘住的是同一組）', () => {
    app.go('about');
    expect(text()).toContain('和維基文庫的本子相比，只有兩個字的寫法不同');
    expect(text()).toContain('「冬則溫」的「溫」（維基文庫作異體的「温」）');
    expect(text()).toContain('「倘掩飾」的「掩」（維基文庫作「揜」，並註明又作「掩」）');
    for (const ours of ['冬則溫', '倘掩飾']) expect(all, ours).toContain(ours);
    for (const other of ['温', '揜']) expect(all, other).not.toContain(other);
  });
  it('別的本子怎麼寫：說「甲」又作「乙」的時候，甲是書裡真的有的字，乙是書裡沒有的（沒有寫反）', () => {
    app.go('about');
    const pairs = [['孝弟', '孝悌'], ['汎愛眾', '泛愛眾'], ['便溺回', '便尿回'], ['當自礪', '當自勵'], ['仁者希', '仁者稀'], ['有缺壞', '有缺損'], ['奸巧語', '刻薄語']];
    for (const [ours, other] of pairs) {
      expect(text(), `${ours}／${other}`).toContain(`「${ours}」又作「${other}」`);
      expect(all, ours).toContain(ours);
      expect(all, other).not.toContain(other);
    }
    // 這一段裡所有的「甲」又作「乙」都檢查到了
    const p = $$('.about p').find((n) => n.textContent.includes('又作「孝悌」'));
    expect([...p.textContent.matchAll(/「([^」]+)」又作「([^」]+)」/g)].map((m) => [m[1], m[2]])).toEqual(pairs);
    expect(p.textContent).toContain('「後有急，借不難」兩句，有的本子作「人借物，有勿慳」');
    expect(all).toContain('後有急，借不難');
    expect(all).not.toContain('有勿慳');
  });
  it('說書裡標了出處的那幾部書，書裡真的都引到了', () => {
    app.go('about');
    const p = $$('.about p').find((n) => n.textContent.includes('標了出處'));
    expect(p).toBeTruthy();
    // 這一段點名的每一部書、每一篇（《弟子規》自己除外），在各頁的說明或註解裡都找得到
    const named = [...p.textContent.matchAll(/[《〈]([^》〉]+)[》〉]/g)].map((m) => m[1]).filter((name) => name !== '弟子規');
    expect(named).toEqual(expect.arrayContaining(['禮記', '曲禮', '內則', '論語', '孟子', '中庸']));
    if (p.textContent.includes('朱熹')) named.push('朱熹');
    const cited = JSON.stringify([book.chapters.map((c) => lampList(c).items.map((it) => it.note || '')), book.glossary]);
    for (const name of named) expect(cited, `「關於本書」說標了出處，可是書裡找不到「${name}」`).toContain(name);
  });
  it('說的那兩個讀音，和注音資料一致', () => {
    app.go('about');
    expect(text()).toContain('「孝弟」的「弟」讀ㄊㄧˋ（tì）、「勿見能」的「見」讀ㄒㄧㄢˋ（xiàn）');
    const zhuyin = loadZhuyinFromDisk();
    expect(annotate('首孝弟，', zhuyin)[2]).toBe('ㄊㄧˋ');
    expect(annotate('勿見能。', zhuyin)[1]).toBe('ㄒㄧㄢˋ');
  });
  it('底本的連結在，而且另開分頁', () => {
    app.go('about');
    const links = $$('.about-links a');
    expect(links.map((a) => a.textContent)).toEqual(['維基文庫《弟子規》']);
    expect(links.map((a) => a.getAttribute('href'))).toEqual([SOURCE.baseUrl]);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://zh.wikisource.org/wiki/弟子規']);
    for (const a of $$('.about a')) {
      expect(a.getAttribute('target'), a.textContent).toBe('_blank');
      expect(a.getAttribute('rel'), a.textContent).toContain('noopener');
    }
    expect($$('.about a').map((a) => a.getAttribute('href'))).toEqual(['https://support.omilkyway.org/frm/zL9XvRKy4Zbcynvq', SOURCE.baseUrl, 'https://omilkyway.org/']);
  });
  // 有沒有裝 Google Analytics 看 config.js 的 GA_MEASUREMENT_ID：沒裝就不能提，裝了就要照實說
  if (GA_MEASUREMENT_ID === '') {
    it('還沒裝 Google Analytics，就不提它', () => {
      app.go('about');
      expect(text()).not.toContain('Google Analytics');
      expect(text()).not.toMatch(/Google|GA4/);
    });
  } else {
    it('照實說明有用 Google Analytics 統計瀏覽，而且不包含閱讀紀錄', () => {
      app.go('about');
      expect(text()).toContain('Google Analytics');
      expect(text()).toMatch(/Google Analytics[^。]*不包含/);
    });
  }
  it('關於本書：有回饋表單的按鈕，另開分頁', () => {
    app.go('about');
    const a = $('.about-feedback');
    expect(a.textContent).toBe('我要回饋');
    expect(a.getAttribute('href')).toBe('https://support.omilkyway.org/frm/zL9XvRKy4Zbcynvq');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toContain('noopener');
  });
  it('清除進度要按兩次才生效；「考考你」的累計一起清掉，每日三問的紀錄會留著', () => {
    store.lightLamp('ch05', 0);
    store.setMatchDone();
    store.addQuizRound(5, 4);
    daily.set(0, true);
    app.go('about');
    const btn = $('[data-action="reset"]');
    expect(btn.textContent).toBe('清除閱讀進度');
    btn.click();
    expect(store.totalLit()).toBe(1);
    expect(store.quizStats().rounds).toBe(1);
    expect(btn.textContent).toBe('再按一次，確定清除');
    btn.click();
    expect(btn.textContent).toBe('已清除');
    expect(btn.disabled).toBe(true);
    expect(store.totalLit()).toBe(0);
    expect(store.isMatchDone()).toBe(false);
    expect(store.plotsDone(book.chapters)).toBe(0);
    expect(store.quizStats()).toEqual({ rounds: 0, asked: 0, right: 0 });
    expect($('.tb-lamps').textContent).toBe('腳印 0／90');
    expect(daily.countToday()).toBe(1);
    expect(text()).toContain('下面的按鈕清除閱讀進度、走過的腳印和「考考你」的累計，「每日三問」的紀錄會留著。');
    expect(text()).toContain('走過的腳印（全書 90 步）');
  });
  it('只按一次、離開再回來：沒有清掉，按鈕也回到原來的樣子', () => {
    store.lightLamp('ch05', 0);
    app.go('about');
    $('[data-action="reset"]').click();
    app.go('toc'); app.go('about');
    expect($('[data-action="reset"]').textContent).toBe('清除閱讀進度');
    expect(store.totalLit()).toBe(1);
  });
  it('下面有回目錄和回封面的按鈕', () => {
    app.go('about');
    expect(texts('.about .land-actions button')).toEqual(['目錄', '回封面']);
    $$('.about .land-actions button')[1].click();
    expect(window.location.hash).toBe('#/');
  });
});

describe('整本書的用語', () => {
  // 這本書是從《太上感應篇》《文昌帝君陰騭文》那兩本改過來的：燈／種子改成腳印，章／段改成篇，
  // 「轉禍為福／我的福田」改成「一步一腳印」，「每日三善／每日種福」改成「每日三問」。
  // 畫面上（含 aria-label、分頁標題）不該再出現那兩本的說法。
  // 規則寫的是那兩本畫面上實際用過的句型，不會誤傷這本書的原文和白話
  // （那兩本用過的「圓滿」不列：這本書「揖深圓」的白話是「動作做得圓滿」，是內容）
  const LEFTOVER = [
    /烏雲/, /轉禍為福/, /善惡對照/, /每日三善/, /時時方便/,
    /燈 \d+／\d+/, /已點亮/, /第 \d+ 盞燈/, /等你點亮的燈/, /的燈全部點亮了/,
    /第[一二三四五六七八九十]+章/, /這一章/, /全篇十章/, /累積 \d+ 善/, /：\d+ 善/,
    /種子/, /福田/, /每日種福/, /花田/, /塊田/, /已種下/, /發芽/, /已經開花/,
    /陰騭/, /文昌/, /帝君/, /感應篇/,
    /第[一二三四五六七八九十]+段/, /生活裡的這一段/, /全篇十一段/,
  ];
  // 插圖的放大鈕不看：它的 aria-label 是插圖說明（稿子的內容，不是畫面用語）
  const shown = () => [
    document.title,
    root.textContent,
    ...$$('[aria-label]').filter((n) => !n.classList.contains('zoom-btn')).map((n) => n.getAttribute('aria-label')),
  ].join('\n');
  const ROUTES = ['', 'toc', ...book.chapters.map((c) => `ch/${c.no}`), 'match', 'land', 'quiz', 'daily', 'about'];
  const scan = (label) => {
    for (const route of ROUTES) {
      app.go(route);
      const seen = shown();
      for (const re of LEFTOVER) expect(re.test(seen), `${label}｜${route || '封面'}｜${re}`).toBe(false);
    }
  };

  it('剛開始讀的時候，每一頁都沒有那兩本的用語', () => {
    scan('剛開始');
  });
  it('全部讀完之後（腳印走完、配對完成、考考你玩過、每日三問勾過），每一頁也沒有', () => {
    finishChapters();
    store.setMatchDone();
    store.addQuizRound(5, 5);
    daily.set(0, true);
    scan('全部讀完');
  });
  it('每一頁的分頁標題都帶著這本書的書名', () => {
    for (const route of ROUTES) {
      app.go(route);
      expect(document.title, route || '封面').toContain('弟子規');
    }
  });
});

describe('路由', () => {
  it('不存在的頁回封面（這本書只有 18 頁，沒有第 19、20 頁）', () => {
    for (const hash of ['#/ch/99', '#/ch/19', '#/ch/20', '#/ch/0', '#/xyz', '#/ch/abc']) {
      boot({ hash });
      expect($('.cover'), hash).toBeTruthy();
      expect($('.chapter'), hash).toBeNull();
    }
  });
  it('直接用網址進到某一頁', () => {
    boot({ hash: '#/ch/9' });
    expect($('.chapter h1').textContent).toBe('謹（三）');
    boot({ hash: '#/ch/18' });
    expect($('.chapter h1').textContent).toBe('餘力學文（二）');
    boot({ hash: '#/quiz' });
    expect($('.quiz h1').textContent).toBe('考考你');
    boot({ hash: '#/land' });
    expect($('.land h1').textContent).toBe('一步一腳印');
  });
  it('瀏覽器的上一頁（hashchange）會重畫', () => {
    app.go('ch/3');
    window.location.hash = '#/ch/4';
    window.dispatchEvent(new Event('hashchange'));
    expect($('.chapter h1').textContent).toBe('入則孝（三）');
  });
  it('頁面標題跟著換', () => {
    app.go('ch/3');
    expect(document.title).toBe('入則孝（二）｜弟子規');
    app.go('ch/16');
    expect(document.title).toBe('親仁｜弟子規');
    for (const [route, name] of [['toc', '目錄'], ['match', '古今對照'], ['land', '一步一腳印'], ['quiz', '考考你'], ['daily', '每日三問'], ['about', '關於本書']]) {
      app.go(route);
      expect(document.title, route).toBe(`${name}｜弟子規`);
    }
    app.go('');
    expect(document.title).toBe('弟子規｜互動電子書');
  });
});
