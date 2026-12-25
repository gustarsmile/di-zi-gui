// @vitest-environment happy-dom
// 「考考你」：經典接龍、白話解碼兩種玩法。同一個路由裡有三個階段：選範圍和玩法 → 作答 → 結果。
// 出題的規則（js/book.js 的 buildQuiz）在 book.test.js；這裡測的是畫面。
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadBookFromDisk, memoryStorage, seededRng } from './helpers/loadBook.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { allCouplets, buildQuiz, lampList, resumeRoute } from '../js/book.js';
import { renderQuiz } from '../js/ui/quizView.js';
import { PARTS, QUIZ_ROUND } from '../js/config.js';

const book = loadBookFromDisk();
const couplets = allCouplets(book.chapters);

let root; let store; let app;
// 整本書：從封面、目錄、各頁走進「考考你」。亂數是 Math.random，測試靠畫面上的題目去書裡找答案
function boot({ hash = '', storage = memoryStorage() } = {}) {
  app?.destroy();
  window.location.hash = hash;
  document.body.textContent = '';
  root = document.createElement('div');
  document.body.appendChild(root);
  store = createStore(storage);
  app = createApp({
    root, book, store,
    daily: createDaily(memoryStorage(), () => new Date(2026, 10, 18, 12)),
    speech: createSpeech({ synth: undefined, Utterance: undefined }),
    win: window,
  });
  app.render();
}
// 只畫「考考你」這一頁：亂數可以固定（ctx.rng），也看得到它叫 go 去哪裡、把 ctx.quiz.parts 改成什麼
function mount({ parts = null, seed = 1, last = '', book: which = book } = {}) {
  app?.destroy();
  app = null;
  document.body.textContent = '';
  root = document.createElement('div');
  document.body.appendChild(root);
  store = createStore(memoryStorage());
  if (last) store.setLast(last);
  const went = [];
  const ctx = {
    book: which, store,
    go: (route) => went.push(route),
    resume: () => resumeRoute(book.chapters, store),
    routeTitle: (route) => `頁名 ${route}`,
    quiz: { parts },
    rng: seededRng(seed),
  };
  renderQuiz(root, ctx);
  return { ctx, went };
}
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const texts = (sel) => $$(sel).map((n) => n.textContent);
const scope = () => texts('.quiz-chip.on');
const chip = (name) => $$('.quiz-chip').find((b) => b.textContent === name);
const startChain = () => $('[data-action="quiz-chain"]').click();
const startDecode = () => $('[data-action="quiz-decode"]').click();
const next = () => $('[data-action="quiz-next"]').click();

// 畫面上這一題是書裡的哪一組、答案是什麼
function current() {
  if ($('.quiz-say')) {
    const c = couplets.find((x) => x.say === $('.quiz-say').textContent);
    return { c, answer: c.text };
  }
  const c = couplets.find((x) => x.lead === $('.quiz-lead').firstChild.textContent);
  return { c, answer: c.b };
}
const option = (label) => $$('.quiz-option').find((b) => b.textContent === label);
const answerRight = () => { const { answer } = current(); option(answer).click(); return answer; };
const answerWrong = () => { const { answer } = current(); const b = $$('.quiz-option').find((x) => x.textContent !== answer); b.click(); return b; };
// 玩完一回合：前 right 題答對，其餘答錯。回傳這一回合有幾題
function playRound(right) {
  let asked = 0;
  while ($('.quiz-option')) {
    if (asked < right) answerRight(); else answerWrong();
    asked += 1;
    next();
  }
  return asked;
}

beforeEach(() => { boot(); });
afterEach(() => { app?.destroy(); app = null; });

describe('考考你：選範圍和玩法', () => {
  beforeEach(() => { app.go('quiz'); });

  it('一進來是選單：先選要考哪幾篇，再選一種玩法', () => {
    expect($('.quiz .ch-kicker').textContent).toBe('小遊戲');
    expect($('.quiz h1').textContent).toBe('考考你');
    expect($('.quiz .lead').textContent).toContain('兩種玩法，一回合最多五題，不計時');
    expect(texts('.quiz h2')).toEqual(['要考哪幾篇', '選一種玩法']);
    expect($$('.quiz-option')).toHaveLength(0);
    expect($('.quiz-stats')).toBeNull(); // 還沒玩過，不顯示累計
  });
  it('範圍有九顆：「全部」和八篇；一開始亮的是「全部」', () => {
    expect(texts('.quiz-chip')).toEqual(['全部', ...PARTS]);
    expect(scope()).toEqual(['全部']);
    expect($$('.quiz-chip').map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', ...Array(8).fill('false')]);
    expect($$('.quiz-chip').every((b) => b.tagName === 'BUTTON' && b.type === 'button')).toBe(true);
  });
  it('玩法有兩種：經典接龍、白話解碼，各有一句說明', () => {
    expect(texts('.quiz-mode .quiz-mode-name')).toEqual(['經典接龍', '白話解碼']);
    expect(texts('.quiz-mode .quiz-mode-sub')).toEqual(['看上一句，接下一句', '看白話，找出原文']);
    expect($$('.quiz-mode').map((b) => b.dataset.action)).toEqual(['quiz-chain', 'quiz-decode']);
  });
  it('點某一篇就只考那一篇（「全部」熄掉）；可以複選；再點一次取消', () => {
    chip('謹').click();
    expect(scope()).toEqual(['謹']);
    expect(chip('全部').getAttribute('aria-pressed')).toBe('false');
    expect(chip('謹').getAttribute('aria-pressed')).toBe('true');
    chip('入則孝').click();
    expect(scope()).toEqual(['入則孝', '謹']);
    chip('謹').click();
    expect(scope()).toEqual(['入則孝']);
  });
  it('選的篇全部取消，就回到「全部」；點「全部」也是清掉重來', () => {
    chip('信').click();
    chip('信').click();
    expect(scope()).toEqual(['全部']);
    chip('信').click(); chip('親仁').click();
    chip('全部').click();
    expect(scope()).toEqual(['全部']);
    chip('全部').click(); // 已經是全部，再點還是全部
    expect(scope()).toEqual(['全部']);
  });
  it('八篇都點了，就是全部：只亮「全部」那一顆', () => {
    PARTS.slice(0, 7).forEach((name) => chip(name).click());
    expect(scope()).toEqual(PARTS.slice(0, 7));
    chip(PARTS[7]).click();
    expect(scope()).toEqual(['全部']);
    expect($$('.quiz-chip').map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', ...Array(8).fill('false')]);
  });
  it('下面有回目錄和回封面的按鈕', () => {
    expect(texts('.quiz .land-actions button')).toEqual(['目錄', '回封面']);
    $$('.quiz .land-actions button')[0].click();
    expect(window.location.hash).toBe('#/toc');
    app.go('quiz');
    $$('.quiz .land-actions button')[1].click();
    expect(window.location.hash).toBe('#/');
  });
  it('玩過之後，選單上寫著玩了幾回合、累計答對幾題（一題都沒答對也照實寫）', () => {
    store.addQuizRound(5, 0);
    app.go('toc'); app.go('quiz');
    expect($('.quiz-stats').textContent).toBe('已經玩了 1 回合，累計答對 0 題。');
    store.addQuizRound(4, 3);
    app.go('toc'); app.go('quiz');
    expect($('.quiz-stats').textContent).toBe('已經玩了 2 回合，累計答對 3 題。');
  });
  it('選好的範圍，離開再回來還在（從封面、目錄、「一步一腳印」的按鈕進來才會回到全部）', () => {
    chip('汎愛眾').click(); chip('出則弟').click();
    app.go('ch/3');
    app.go('quiz');
    expect(scope()).toEqual(['出則弟', '汎愛眾']);
  });
});

describe('考考你：範圍記在 ctx.quiz.parts', () => {
  it('選了哪幾篇就記成由小到大的篇次；全部是 null', () => {
    const { ctx } = mount();
    expect(ctx.quiz.parts).toBeNull();
    chip('信').click(); chip('入則孝').click();
    expect(ctx.quiz.parts).toEqual([2, 5]);
    chip('入則孝').click();
    expect(ctx.quiz.parts).toEqual([5]);
    chip('全部').click();
    expect(ctx.quiz.parts).toBeNull();
    PARTS.forEach((name) => chip(name).click()); // 八篇都選，等於全部
    expect(ctx.quiz.parts).toBeNull();
  });
  it('進來時已經選好的篇（從某一篇的最後一頁點進來）：那幾顆先亮著', () => {
    mount({ parts: [3] });
    expect(scope()).toEqual(['出則弟']);
    mount({ parts: [8, 1] });
    expect(scope()).toEqual(['總敘', '餘力學文']);
  });
  it('不合理的範圍（沒有這一篇、不是陣列）不理會，當成全部', () => {
    for (const parts of [[0], [9], [-1, 99], 'x', 3, {}, undefined]) {
      const { ctx } = mount({ parts });
      expect(scope(), JSON.stringify(parts)).toEqual(['全部']);
      expect(ctx.quiz.parts, JSON.stringify(parts)).toBeNull();
    }
    const { ctx } = mount({ parts: [2, 99, 0] }); // 合理的留下，其餘丟掉
    expect(scope()).toEqual(['入則孝']);
    expect(ctx.quiz.parts).toEqual([2]);
  });
});

describe('經典接龍', () => {
  beforeEach(() => { app.go('quiz'); startChain(); });

  it('題目是上一句，後面留一個空格；下面四個選項，都是三個字', () => {
    expect($('.quiz .ch-kicker').textContent).toBe('經典接龍');
    expect($('.quiz h1').textContent).toBe(`第 1／${QUIZ_ROUND} 題`);
    const { c } = current();
    expect($('.quiz-meta').textContent).toBe(`〈${PARTS[c.part - 1]}〉　答對 0 題`);
    expect($('.quiz-lead').textContent).toBe(`${c.lead}＿＿＿${c.tail}`);
    expect($('.quiz-lead .quiz-blank').textContent).toBe('＿＿＿');
    expect($('.quiz-ask .hint').textContent).toBe('下一句是什麼？');
    expect($('.quiz-say')).toBeNull();
    expect($$('.quiz-option')).toHaveLength(4);
    for (const b of $$('.quiz-option')) {
      expect(b.textContent).toMatch(/^[㐀-鿿]{3}$/);
      expect(b.getAttribute('aria-pressed')).toBe('false');
      expect(b.disabled).toBe(false);
    }
    expect(new Set(texts('.quiz-option')).size).toBe(4);
    expect(texts('.quiz-option').filter((t) => t === c.b)).toHaveLength(1); // 答案在裡面，而且只有一個
  });
  it('題目加上答案，就是書裡那一列原文的一段', () => {
    const { c, answer } = current();
    expect(c.raw).toContain($('.quiz-lead').textContent.replace('＿＿＿', answer));
  });
  it('還沒作答：沒有對錯的回饋，也沒有「下一題」', () => {
    expect($('.quiz-feedback').hidden).toBe(true);
    expect($('.quiz-feedback').getAttribute('aria-live')).toBe('polite');
    expect($('[data-action="quiz-next"]').hidden).toBe(true);
  });
  it('答對：那個選項標成對的，告訴你答對了，並顯示整列原文和這一組的白話', () => {
    const { c } = current();
    const answer = answerRight();
    expect(option(answer).classList.contains('right')).toBe(true);
    expect(option(answer).getAttribute('aria-pressed')).toBe('true');
    expect($$('.quiz-option.wrong')).toHaveLength(0);
    expect($$('.quiz-option.right')).toHaveLength(1);
    expect($$('.quiz-option').every((b) => b.disabled)).toBe(true);
    expect($('.quiz-feedback').hidden).toBe(false);
    expect($('.quiz-verdict').textContent).toBe('答對了！');
    expect($('.quiz-verdict').classList.contains('ok')).toBe(true);
    expect($('.quiz-feedback .raw-line').textContent).toBe(c.raw); // 整列四句，順便複習前後句
    expect($('.quiz-feedback .plain').textContent).toBe(c.say);
    expect($('[data-action="quiz-next"]').hidden).toBe(false);
    expect($('[data-action="quiz-next"]').textContent).toBe('下一題');
  });
  it('答錯：點的那個標成錯的，對的那個也標出來，一樣顯示原文和白話', () => {
    const { c, answer } = current();
    const mine = answerWrong();
    expect(mine.classList.contains('wrong')).toBe(true);
    expect(mine.classList.contains('right')).toBe(false);
    expect(mine.getAttribute('aria-pressed')).toBe('true');
    expect(option(answer).classList.contains('right')).toBe(true);
    expect(option(answer).getAttribute('aria-pressed')).toBe('false'); // 那不是你選的
    expect($$('.quiz-option').every((b) => b.disabled)).toBe(true);
    expect($('.quiz-verdict').textContent).toBe('不是這一句。');
    expect($('.quiz-verdict').classList.contains('no')).toBe(true);
    expect($('.quiz-feedback .raw-line').textContent).toBe(c.raw);
    expect($('.quiz-feedback .plain').textContent).toBe(c.say);
    expect($('[data-action="quiz-next"]').hidden).toBe(false);
  });
  it('按「下一題」換下一題：題號加一，答對的題數跟著算；五題都不一樣', () => {
    const seen = [];
    for (let i = 0; i < QUIZ_ROUND; i += 1) {
      expect($('.quiz h1').textContent).toBe(`第 ${i + 1}／${QUIZ_ROUND} 題`);
      // 第 1、3、5 題答對，第 2、4 題答錯
      const rightSoFar = Math.ceil(i / 2);
      expect($('.quiz-meta').textContent).toContain(`答對 ${rightSoFar} 題`);
      seen.push(current().c.key);
      if (i % 2 === 0) answerRight(); else answerWrong();
      expect($('[data-action="quiz-next"]').textContent).toBe(i + 1 < QUIZ_ROUND ? '下一題' : '看結果');
      next();
    }
    expect(new Set(seen).size).toBe(QUIZ_ROUND);
    expect($('.quiz h1').textContent).toBe('這一回合');
    expect($('.quiz-score').textContent).toBe('答對 3／5 題');
  });
  it('換到下一題時，上一題的回饋不會留著', () => {
    answerRight();
    next();
    expect($('.quiz-feedback').hidden).toBe(true);
    expect($$('.quiz-option.right, .quiz-option.wrong')).toHaveLength(0);
    expect($$('.quiz-option').every((b) => !b.disabled)).toBe(true);
    expect($('[data-action="quiz-next"]').hidden).toBe(true);
  });
});

describe('白話解碼', () => {
  beforeEach(() => { app.go('quiz'); startDecode(); });

  it('題目是一句白話；下面四個選項，都是原文的一組（六個字）', () => {
    expect($('.quiz .ch-kicker').textContent).toBe('白話解碼');
    expect($('.quiz h1').textContent).toBe(`第 1／${QUIZ_ROUND} 題`);
    const { c } = current();
    expect($('.quiz-say').textContent).toBe(c.say);
    expect($('.quiz-ask .hint').textContent).toBe('這句白話，說的是哪一句原文？');
    expect($('.quiz-lead')).toBeNull();
    expect($$('.quiz-option')).toHaveLength(4);
    for (const b of $$('.quiz-option')) expect(b.textContent).toMatch(/^[㐀-鿿]{3}，[㐀-鿿]{3}$/);
    expect(new Set(texts('.quiz-option')).size).toBe(4);
    expect(texts('.quiz-option').filter((t) => t === c.text)).toHaveLength(1);
    expect($('.quiz-meta').textContent).toBe(`〈${PARTS[c.part - 1]}〉　答對 0 題`);
  });
  it('答對、答錯的回饋和接龍一樣：整列原文加上這一組的白話', () => {
    const first = current().c;
    answerRight();
    expect($('.quiz-verdict').textContent).toBe('答對了！');
    expect($('.quiz-feedback .raw-line').textContent).toBe(first.raw);
    expect($('.quiz-feedback .plain').textContent).toBe(first.say);
    next();
    const second = current().c;
    const mine = answerWrong();
    expect(mine.classList.contains('wrong')).toBe(true);
    expect(option(second.text).classList.contains('right')).toBe(true);
    expect($('.quiz-verdict').textContent).toBe('不是這一句。');
    expect($('.quiz-feedback .raw-line').textContent).toBe(second.raw);
  });
  it('一回合玩得完', () => {
    expect(playRound(5)).toBe(5);
    expect($('.quiz .ch-kicker').textContent).toBe('白話解碼');
    expect($('.quiz-score').textContent).toBe('答對 5／5 題');
  });
});

describe('考考你：答完之後的補充說明', () => {
  // 有時代背景的句子（挨打、嘗藥…）單獨出現在題目裡時，那一列的補充說明也要跟著出現。
  // 用只有幾列的小書測，題目是哪幾列就固定了；說明寫了什麼照資料，不釘文字
  const rowsOf = (ch) => lampList(ch).items;
  const miniBook = (rows) => {
    const ch = book.chapters[3];
    return { ...book, chapters: [{ ...ch, blocks: [{ ...lampList(ch), items: rows }] }] };
  };
  const page4 = rowsOf(book.chapters[3]);
  const noted = [page4[1], page4[2]]; // 第 4 頁第 2、3 列：「號泣隨，撻無怨」「親有疾，藥先嘗」
  const bare = book.chapters.flatMap(rowsOf).filter((row) => !row.note).slice(0, 2); // 書裡沒有補充說明的頭兩列

  it('測試用的幾列：第 4 頁第 2、3 列都有補充說明，另外兩列沒有', () => {
    expect(noted.map((row) => row.raw)).toEqual(['諫不入，悅復諫；號泣隨，撻無怨。', '親有疾，藥先嘗；晝夜侍，不離床。']);
    for (const row of noted) expect(typeof row.note === 'string' && row.note.trim().length > 0, row.raw).toBe(true);
    expect(bare).toHaveLength(2);
  });
  it.each([
    ['經典接龍', startChain],
    ['白話解碼', startDecode],
  ])('%s：那一列有補充說明的題目，答完後原文、白話下面多一段說明（答對、答錯都有）', (_, start) => {
    mount({ book: miniBook(noted), seed: 5 });
    start();
    let asked = 0;
    while ($('.quiz-option')) {
      const { c } = current();
      const row = noted.find((r) => r.raw === c.raw);
      expect($('.quiz-feedback .collation'), '還沒作答就不顯示').toBeNull();
      if (asked % 2 === 0) answerRight(); else answerWrong();
      expect([...$('.quiz-feedback').children].map((n) => n.className.replace(/ (ok|no)$/, ''))).toEqual(['quiz-verdict', 'raw-line', 'plain', 'collation']);
      expect($('.quiz-feedback .raw-line').textContent).toBe(row.raw);
      expect($('.quiz-feedback .plain').textContent).toBe(c.say);
      expect($('.quiz-feedback .collation').textContent).toBe(row.note);
      expect($$('.quiz-feedback .collation')).toHaveLength(1);
      asked += 1;
      next();
    }
    expect(asked).toBe(4); // 兩列四組，每一組各出一題
  });
  it('那一列沒有補充說明的題目，答完後只有原文和白話，不會多出空的說明欄', () => {
    for (const start of [startChain, startDecode]) {
      mount({ book: miniBook(bare), seed: 5 });
      start();
      let asked = 0;
      while ($('.quiz-option')) {
        if (asked % 2 === 0) answerRight(); else answerWrong();
        expect([...$('.quiz-feedback').children].map((n) => n.className.replace(/ (ok|no)$/, ''))).toEqual(['quiz-verdict', 'raw-line', 'plain']);
        expect($('.quiz-feedback .collation')).toBeNull();
        asked += 1;
        next();
      }
      expect(asked).toBe(4);
    }
  });
  it('換到下一題時，上一題的說明不會留著', () => {
    mount({ book: miniBook([noted[0], bare[0]]), seed: 9 });
    startChain();
    while ($('.quiz-option')) {
      expect($$('.quiz .collation')).toHaveLength(0);
      const { c } = current();
      answerRight();
      expect($$('.quiz .collation')).toHaveLength(c.note ? 1 : 0);
      next();
    }
    expect($$('.quiz .collation')).toHaveLength(0); // 結果頁也沒有
  });
  it('整本書：每一題顯示的說明，都是那一列在書裡的補充說明（有的才顯示）', () => {
    // 〈入則孝〉裡有說明、沒有說明的列都有；用固定的亂數玩到兩種都遇過
    mount({ parts: [2], seed: 21 });
    startDecode();
    const seen = { noted: 0, bare: 0 };
    for (let round = 0; round < 40 && !(seen.noted > 2 && seen.bare > 2); round += 1) {
      while ($('.quiz-option')) {
        const { c } = current();
        answerRight();
        expect(texts('.quiz-feedback .collation'), c.key).toEqual(c.note ? [c.note] : []);
        seen[c.note ? 'noted' : 'bare'] += 1;
        next();
      }
      $('[data-action="quiz-again"]').click();
    }
    expect(seen.noted).toBeGreaterThan(2);
    expect(seen.bare).toBeGreaterThan(2);
  });
});

describe('考考你：範圍', () => {
  it('只考一篇：五題都出自那一篇', () => {
    app.go('quiz');
    chip('入則孝').click();
    startChain();
    for (let i = 0; i < QUIZ_ROUND; i += 1) {
      expect(current().c.part, `第 ${i + 1} 題`).toBe(2);
      expect($('.quiz-meta').textContent, `第 ${i + 1} 題`).toContain('〈入則孝〉');
      answerRight();
      next();
    }
  });
  it('考兩篇：題目只從這兩篇出', () => {
    app.go('quiz');
    chip('親仁').click(); chip('出則弟').click();
    for (let round = 0; round < 3; round += 1) {
      if (round === 0) startDecode(); else $('[data-action="quiz-again"]').click();
      while ($('.quiz-option')) {
        expect([3, 7]).toContain(current().c.part);
        answerRight();
        next();
      }
    }
    expect(store.quizStats()).toEqual({ rounds: 3, asked: 15, right: 15 });
  });
  it('〈總敘〉只有四組，一回合就是四題：題號、最後一題的按鈕、結果都照四題算', () => {
    app.go('ch/1');
    $('.quiz-cta [data-action="quiz"]').click();
    expect(scope()).toEqual(['總敘']);
    for (const start of [startChain, startDecode]) {
      start();
      const seen = [];
      for (let i = 0; i < 4; i += 1) {
        expect($('.quiz h1').textContent).toBe(`第 ${i + 1}／4 題`);
        expect($$('.quiz-option')).toHaveLength(4); // 選項還是四個
        seen.push(current().c.text);
        answerRight();
        expect($('[data-action="quiz-next"]').textContent).toBe(i < 3 ? '下一題' : '看結果');
        next();
      }
      expect(seen.sort()).toEqual(['弟子規，聖人訓', '首孝弟，次謹信', '汎愛眾，而親仁', '有餘力，則學文'].sort());
      expect($('.quiz-score').textContent).toBe('答對 4／4 題');
      $('[data-action="quiz-menu"]').click();
    }
    expect(store.quizStats()).toEqual({ rounds: 2, asked: 8, right: 8 });
  });
  it('從某一篇的最後一頁點進來，直接選玩法就是考那一篇', () => {
    app.go('ch/12');
    $('.quiz-cta [data-action="quiz"]').click();
    startChain();
    while ($('.quiz-option')) {
      expect(current().c.part).toBe(5);
      answerRight();
      next();
    }
    expect($('.quiz-score').textContent).toBe('答對 5／5 題');
  });
});

describe('考考你：結果', () => {
  beforeEach(() => { app.go('quiz'); });

  it('全部答對', () => {
    startChain();
    playRound(5);
    expect($('.quiz .ch-kicker').textContent).toBe('經典接龍');
    expect($('.quiz h1').textContent).toBe('這一回合');
    expect($('.quiz-score').textContent).toBe('答對 5／5 題');
    expect($('.quiz .lead').textContent).toBe('全部答對！這幾句已經在你心裡了。');
    expect($('.quiz-stats').textContent).toBe('已經玩了 1 回合，累計答對 5 題。');
    expect(store.quizStats()).toEqual({ rounds: 1, asked: 5, right: 5 });
  });
  it.each([
    [4, '答對一大半了。錯的那幾題，回書裡再讀一次就記得了。'],
    [3, '答對一大半了。錯的那幾題，回書裡再讀一次就記得了。'],
    [2, '沒關係，這些句子多讀幾次就熟了。回書裡走一遍，再來試試看。'],
    [0, '沒關係，這些句子多讀幾次就熟了。回書裡走一遍，再來試試看。'],
  ])('五題答對 %i 題：%s', (right, word) => {
    startDecode();
    playRound(right);
    expect($('.quiz-score').textContent).toBe(`答對 ${right}／5 題`);
    expect($('.quiz .lead').textContent).toBe(word);
    expect(store.quizStats()).toEqual({ rounds: 1, asked: 5, right });
    expect($('.quiz-stats').textContent).toBe(`已經玩了 1 回合，累計答對 ${right} 題。`);
  });
  it('四題的回合（〈總敘〉）：答對三題算一大半，兩題就不算', () => {
    chip('總敘').click();
    startChain();
    playRound(3);
    expect($('.quiz-score').textContent).toBe('答對 3／4 題');
    expect($('.quiz .lead').textContent).toContain('答對一大半了');
    $('[data-action="quiz-again"]').click();
    playRound(2);
    expect($('.quiz-score').textContent).toBe('答對 2／4 題');
    expect($('.quiz .lead').textContent).toContain('沒關係');
    expect(store.quizStats()).toEqual({ rounds: 2, asked: 8, right: 5 });
  });
  it('三顆按鈕：再玩一次、換範圍或玩法、回到書裡', () => {
    startChain();
    playRound(1);
    expect(texts('.quiz .land-actions button')).toEqual(['再玩一次', '換範圍或玩法', '回到書裡']);
    expect($$('.quiz .land-actions button').map((b) => b.dataset.action)).toEqual(['quiz-again', 'quiz-menu', 'quiz-back']);
  });
  it('「再玩一次」：同一種玩法、同樣的範圍再來一回合，累計接著算', () => {
    chip('信').click();
    startDecode();
    playRound(2);
    $('[data-action="quiz-again"]').click();
    expect($('.quiz .ch-kicker').textContent).toBe('白話解碼');
    expect($('.quiz h1').textContent).toBe('第 1／5 題');
    expect($('.quiz-meta').textContent).toBe('〈信〉　答對 0 題'); // 這一回合重新算
    playRound(5);
    expect($('.quiz-stats').textContent).toBe('已經玩了 2 回合，累計答對 7 題。');
    expect(store.quizStats()).toEqual({ rounds: 2, asked: 10, right: 7 });
  });
  it('「換範圍或玩法」：回到選單，範圍還是剛才選的，上面多了累計', () => {
    chip('謹').click();
    startChain();
    playRound(4);
    $('[data-action="quiz-menu"]').click();
    expect($('.quiz h1').textContent).toBe('考考你');
    expect(scope()).toEqual(['謹']);
    expect($('.quiz-stats').textContent).toBe('已經玩了 1 回合，累計答對 4 題。');
    startDecode(); // 換一種玩法
    expect($('.quiz .ch-kicker').textContent).toBe('白話解碼');
    expect(current().c.part).toBe(4);
  });
  it('「回到書裡」：回到上次讀的那一頁', () => {
    app.go('ch/7');
    app.go('quiz');
    startChain();
    playRound(5);
    $('[data-action="quiz-back"]').click();
    expect(window.location.hash).toBe('#/ch/7');
  });
  it('「回到書裡」：還沒讀過任何一頁（直接從封面來玩），就去目錄', () => {
    startChain();
    playRound(5);
    $('[data-action="quiz-back"]').click();
    expect(window.location.hash).toBe('#/toc');
  });
  it('一回合玩完才記；玩到一半離開，不算一回合', () => {
    startChain();
    answerRight(); next();
    answerRight(); next();
    app.go('toc');
    expect(store.quizStats()).toEqual({ rounds: 0, asked: 0, right: 0 });
    app.go('quiz');
    expect($('.quiz h1').textContent).toBe('考考你'); // 回來是從選單重新開始，不是接著剛才那一題
    expect($('.quiz-stats')).toBeNull();
  });
  it('玩完的累計存進進度裡：重新開啟這本書還在', () => {
    const storage = memoryStorage();
    boot({ storage, hash: '#/quiz' });
    startChain();
    playRound(3);
    boot({ storage, hash: '#/quiz' });
    expect($('.quiz-stats').textContent).toBe('已經玩了 1 回合，累計答對 3 題。');
    expect(store.quizStats()).toEqual({ rounds: 1, asked: 5, right: 3 });
  });
  it('玩「考考你」不算走一步，也不影響腳印和格子', () => {
    startChain();
    playRound(5);
    expect(store.totalLit()).toBe(0);
    expect(store.plotsDone(book.chapters)).toBe(0);
    expect($('.tb-lamps').textContent).toBe('腳印 0／90');
  });
});

describe('考考你：固定的亂數（ctx.rng）', () => {
  it('畫面上的題目、選項的順序，就是 buildQuiz 用同一個亂數出的那一回合', () => {
    for (const [modeId, start] of [['chain', startChain], ['decode', startDecode]]) {
      const expected = buildQuiz(book.chapters, modeId, null, seededRng(7));
      mount({ seed: 7 });
      start();
      for (const q of expected) {
        if (modeId === 'chain') expect($('.quiz-lead').textContent, q.key).toBe(`${q.prompt}＿＿＿${q.tail}`);
        else expect($('.quiz-say').textContent, q.key).toBe(q.prompt);
        expect(texts('.quiz-option'), q.key).toEqual(q.options);
        option(q.answer).click();
        expect($('.quiz-feedback .raw-line').textContent, q.key).toBe(q.raw);
        expect($('.quiz-feedback .plain').textContent, q.key).toBe(q.say);
        next();
      }
      expect($('.quiz-score').textContent, modeId).toBe('答對 5／5 題');
    }
  });
  it('同一個種子兩次進來，出的題一樣；換一個種子就不一樣', () => {
    const firstRound = (seed) => {
      mount({ seed });
      startChain();
      const out = [];
      while ($('.quiz-option')) { out.push([$('.quiz-lead').textContent, ...texts('.quiz-option')]); answerRight(); next(); }
      return out;
    };
    expect(firstRound(3)).toEqual(firstRound(3));
    expect(firstRound(3)).not.toEqual(firstRound(4));
  });
  it('選了範圍：出的是 buildQuiz 用那幾篇出的題', () => {
    const expected = buildQuiz(book.chapters, 'decode', [4, 6], seededRng(11));
    mount({ seed: 11, parts: [6, 4] }); // 順序不影響
    startDecode();
    for (const q of expected) {
      expect($('.quiz-say').textContent).toBe(q.prompt);
      expect([4, 6]).toContain(q.part);
      option(q.answer).click();
      next();
    }
  });
  it('「回到書裡」：上次讀的是書頁就回那一頁，不是書頁（或還沒讀過）就去目錄', () => {
    for (const [last, to] of [['ch/12', 'ch/12'], ['match', 'match'], ['', 'toc'], ['ch/99', 'toc'], ['daily', 'toc']]) {
      const { went } = mount({ last });
      startChain();
      playRound(0);
      $('[data-action="quiz-back"]').click();
      expect(went, last || '（沒有）').toEqual([to]);
    }
  });
  it('選單上的「目錄」「回封面」', () => {
    const { went } = mount();
    $$('.quiz .land-actions button').forEach((b) => b.click());
    expect(went).toEqual(['toc', '']);
  });
});

describe('從書裡讀到一半過來', () => {
  it('選單最上面就有「回到」原來那一頁的按鈕：不想玩了、按錯了，不必先玩完一回合', () => {
    app.go('ch/4');
    $('.quiz-cta [data-action="quiz"]').click();
    expect(window.location.hash).toBe('#/quiz');
    expect($('.quiz').firstElementChild).toBe($('[data-action="back"]'));
    expect($('[data-action="back"]').textContent).toBe('‹ 回到「入則孝（三）」');
    expect(scope()).toEqual(['入則孝']); // 照樣先替他選好這一篇
    $('[data-action="back"]').click();
    expect(window.location.hash).toBe('#/ch/4');
  });
  it('玩完一回合再回到選單，按鈕還在', () => {
    app.go('ch/4'); app.go('quiz');
    startChain();
    playRound(2);
    $('[data-action="quiz-menu"]').click();
    $('[data-action="back"]').click();
    expect(window.location.hash).toBe('#/ch/4');
  });
  it('還沒讀過任何一頁（從封面直接來玩）就沒有這顆按鈕', () => {
    app.go('quiz');
    expect($('[data-action="back"]')).toBeNull();
  });
});

describe('考考你在整本書裡', () => {
  it('三個階段都在同一個網址：選單、作答、結果，網址和分頁標題都不變', () => {
    app.go('quiz');
    const check = () => {
      expect(window.location.hash).toBe('#/quiz');
      expect(document.title).toBe('考考你｜弟子規');
      expect($('.topbar').hidden).toBe(false);
    };
    check();
    startChain();
    check();
    playRound(5);
    check();
    $('[data-action="quiz-menu"]').click();
    check();
  });
  it('「考考你」不在翻頁的順序裡：左右鍵不會把它翻走，作答到一半也不會', () => {
    app.go('quiz');
    const key = (k) => document.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true }));
    key('ArrowRight'); key('ArrowLeft');
    expect(window.location.hash).toBe('#/quiz');
    startChain();
    const before = $('.quiz-lead').textContent;
    key('ArrowRight'); key('ArrowLeft');
    expect(window.location.hash).toBe('#/quiz');
    expect($('.quiz-lead').textContent).toBe(before);
  });
  it('換題、看結果時，焦點移到標題（螢幕閱讀器會唸出第幾題）；答完之後焦點在「下一題」', () => {
    app.go('quiz');
    startChain();
    expect(document.activeElement).toBe($('.quiz h1'));
    expect($('.quiz h1').getAttribute('tabindex')).toBe('-1');
    answerRight();
    expect(document.activeElement).toBe($('[data-action="quiz-next"]'));
    next();
    expect(document.activeElement).toBe($('.quiz h1'));
    expect($('.quiz h1').textContent).toBe('第 2／5 題');
    playRound(0);
    expect(document.activeElement).toBe($('.quiz h1'));
    expect($('.quiz h1').textContent).toBe('這一回合');
  });
  it('頂列照常：玩到一半可以回目錄、回封面', () => {
    app.go('quiz');
    startDecode();
    $('.tb-btn').click();
    expect(window.location.hash).toBe('#/toc');
    app.go('quiz');
    startDecode();
    $('.tb-title').click();
    expect(window.location.hash).toBe('#/');
  });
  it('全書 180 組都出得了題：把八篇各玩到每一組都出現過（接龍的題目和答案都對得回原文）', () => {
    // 用固定的亂數直接畫「考考你」，一篇一篇玩，直到那一篇的每一組都當過題目
    const seen = new Set();
    PARTS.forEach((name, i) => {
      const inPart = couplets.filter((c) => c.part === i + 1);
      const { ctx } = mount({ parts: [i + 1], seed: 100 + i });
      expect(ctx.quiz.parts).toEqual([i + 1]);
      startChain();
      for (let round = 0; round < 60 && inPart.some((c) => !seen.has(c.key)); round += 1) {
        while ($('.quiz-option')) {
          const { c, answer } = current();
          expect(c.part, name).toBe(i + 1);
          expect(c.raw, c.key).toContain(`${c.lead}${answer}${c.tail}`);
          seen.add(c.key);
          answerRight();
          next();
        }
        $('[data-action="quiz-again"]').click();
      }
      expect(inPart.filter((c) => !seen.has(c.key)).map((c) => c.text), name).toEqual([]);
    });
    expect(seen.size).toBe(180);
  });
});
