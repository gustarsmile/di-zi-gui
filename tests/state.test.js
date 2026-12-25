import { describe, it, expect } from 'vitest';
import { loadBookFromDisk, memoryStorage, brokenStorage } from './helpers/loadBook.js';
import { createStore } from '../js/state.js';
import { lampList, plotCount, partChapters } from '../js/book.js';
import { SAVE_KEY, TOTAL_LAMPS, PARTS } from '../js/config.js';

// 腳印在程式裡沿用《太上感應篇》那本的名字（lamps、lightLamp、isLit），畫面上一律稱「腳印」「步」
const { chapters } = loadBookFromDisk();
const ch1 = chapters[0];  // 〈總敘〉2 步，這一篇只有這一頁
const ch5 = chapters[4];  // 〈出則弟（一）〉5 步，這一篇還有第 6 頁
const ch6 = chapters[5];  // 〈出則弟（二）〉6 步
const lightAll = (s, ch) => lampList(ch).items.forEach((_, i) => s.lightLamp(ch.id, i));
const NO_QUIZ = { rounds: 0, asked: 0, right: 0 };

describe('腳印', () => {
  it('走一步：第一次回 true，重複點回 false，只算一步', () => {
    const s = createStore(memoryStorage());
    expect(s.lightLamp('ch05', 0)).toBe(true);
    expect(s.lightLamp('ch05', 0)).toBe(false);
    expect(s.isLit('ch05', 0)).toBe(true);
    expect(s.isLit('ch05', 1)).toBe(false);
    expect(s.litCount('ch05')).toBe(1);
    expect(s.totalLit()).toBe(1);
  });
  it('各頁分開計數，總數加總', () => {
    const s = createStore(memoryStorage());
    s.lightLamp('ch05', 0); s.lightLamp('ch05', 4); s.lightLamp('ch06', 2);
    expect(s.litCount('ch05')).toBe(2);
    expect(s.litCount('ch06')).toBe(1);
    expect(s.litCount('ch07')).toBe(0);
    expect(s.totalLit()).toBe(3);
  });
  it('索引不合理（負數、小數、字串）不算一步', () => {
    const s = createStore(memoryStorage());
    for (const bad of [-1, 1.5, '2', null, undefined, NaN]) expect(s.lightLamp('ch05', bad), String(bad)).toBe(false);
    expect(s.totalLit()).toBe(0);
  });
  it('一頁走完：這一頁的腳印全部走過才算，光是翻到過不算', () => {
    const s = createStore(memoryStorage());
    expect(lampList(ch5).items).toHaveLength(5);
    for (let i = 0; i < 4; i += 1) s.lightLamp('ch05', i);
    s.markSeen('ch05');
    expect(s.isChapterComplete(ch5)).toBe(false);
    s.lightLamp('ch05', 4);
    expect(s.isChapterComplete(ch5)).toBe(true);
  });
  it('分成幾頁的篇：一頁走完還不算，每一頁都走完，那一篇才算走完', () => {
    const s = createStore(memoryStorage());
    expect(partChapters(chapters, 3)).toEqual([ch5, ch6]);
    lightAll(s, ch5);
    expect(s.isChapterComplete(ch5)).toBe(true);
    expect(s.isPartComplete(chapters, 3)).toBe(false);
    expect(s.completedParts(chapters)).toEqual([]);
    for (let i = 0; i < 5; i += 1) s.lightLamp('ch06', i); // 第 6 頁還差一步
    expect(s.isPartComplete(chapters, 3)).toBe(false);
    s.lightLamp('ch06', 5);
    expect(s.isPartComplete(chapters, 3)).toBe(true);
    expect(s.completedParts(chapters)).toEqual([3]);
  });
  it('只有一頁的篇（〈總敘〉〈親仁〉）：那一頁走完，那一篇就走完', () => {
    const s = createStore(memoryStorage());
    expect(s.isPartComplete(chapters, 1)).toBe(false);
    s.lightLamp('ch01', 0);
    expect(s.isPartComplete(chapters, 1)).toBe(false); // 兩步只走了一步
    s.lightLamp('ch01', 1);
    expect(s.isChapterComplete(ch1)).toBe(true);
    expect(s.isPartComplete(chapters, 1)).toBe(true);
    lightAll(s, chapters[15]);
    expect(s.completedParts(chapters)).toEqual([1, 7]);
  });
  it('八篇一篇一篇來：最後一頁走完的那一刻，那一篇才算走完', () => {
    const s = createStore(memoryStorage());
    PARTS.forEach((name, i) => {
      const part = i + 1;
      const list = partChapters(chapters, part);
      list.forEach((ch, k) => {
        expect(s.isPartComplete(chapters, part), `${name}｜${ch.id} 之前`).toBe(false);
        lightAll(s, ch);
        expect(s.isChapterComplete(ch), ch.id).toBe(true);
        expect(s.isPartComplete(chapters, part), `${name}｜${ch.id} 之後`).toBe(k === list.length - 1);
      });
    });
    expect(s.completedParts(chapters)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('沒有腳印的頁（這本書沒有，函式仍然支援）：翻到過（markSeen）就算讀完；還沒翻到的不算', () => {
    const list = (n) => ({ type: 'list', role: 'lamps', items: Array.from({ length: n }, () => ({ raw: '句', says: ['白', '話'] })) });
    const tiny = [
      { id: 'a', no: 1, part: 1, blocks: [list(2)] },
      { id: 'b', no: 2, part: 1, blocks: [list(1)] },
      { id: 'c', no: 3, part: 2, blocks: [{ type: 'passage', raw: '句', plain: '白話' }] },
    ];
    const s = createStore(memoryStorage());
    expect(s.isChapterComplete(tiny[2])).toBe(false);
    s.markSeen('c');
    expect(s.isChapterComplete(tiny[2])).toBe(true);
    expect(s.completedParts(tiny)).toEqual([2]);
    expect(s.plotsDone(tiny)).toBe(1);
    // 有腳印的頁，翻到過不算
    s.markSeen('a'); s.markSeen('b');
    expect(s.completedParts(tiny)).toEqual([2]);
    lightAll(s, tiny[0]);
    expect(s.isChapterComplete(tiny[0])).toBe(true); // 第 1 頁自己是走完了
    expect(s.isPartComplete(tiny, 1)).toBe(false);
    lightAll(s, tiny[1]);
    expect(s.completedParts(tiny)).toEqual([1, 2]);
    expect(s.plotsDone(tiny)).toBe(2);
  });
  it('全書的腳印都走完時，總數是 90，八篇全部走完', () => {
    const s = createStore(memoryStorage());
    for (const ch of chapters) lightAll(s, ch);
    expect(s.totalLit()).toBe(TOTAL_LAMPS);
    expect(s.totalLit()).toBe(90);
    expect(s.completedParts(chapters)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('光是每一頁都翻過，一篇也不算走完', () => {
    const s = createStore(memoryStorage());
    for (const ch of chapters) s.markSeen(ch.id);
    expect(s.completedParts(chapters)).toEqual([]);
    expect(s.plotsDone(chapters)).toBe(0);
  });
  it('不存在的篇不會被算成走完', () => {
    const s = createStore(memoryStorage());
    for (const ch of chapters) lightAll(s, ch);
    expect(s.isPartComplete(chapters, 0)).toBe(false);
    expect(s.isPartComplete(chapters, 9)).toBe(false);
  });
});

describe('「一步一腳印」開了幾格 plotsDone()', () => {
  it('走完一篇開一格；分成幾頁的篇要每一頁都走完才算', () => {
    const s = createStore(memoryStorage());
    expect(s.plotsDone(chapters)).toBe(0);
    lightAll(s, ch1);
    expect(s.plotsDone(chapters)).toBe(1);
    lightAll(s, ch5); // 〈出則弟〉還有第 6 頁
    expect(s.plotsDone(chapters)).toBe(1);
    lightAll(s, ch6);
    expect(s.plotsDone(chapters)).toBe(2);
  });
  it('「古今對照」配對完成也開一格（它不屬於任何一篇，completedParts 裡沒有它）', () => {
    const s = createStore(memoryStorage());
    s.setMatchDone();
    expect(s.plotsDone(chapters)).toBe(1);
    expect(s.completedParts(chapters)).toEqual([]);
    lightAll(s, chapters[15]); // 〈親仁〉
    expect(s.plotsDone(chapters)).toBe(2);
    expect(s.completedParts(chapters)).toEqual([7]);
  });
  it('八篇都走完還差一格；加上「古今對照」才是九格全開（和 book.js 的 plotCount 一致）', () => {
    const s = createStore(memoryStorage());
    for (const ch of chapters) lightAll(s, ch);
    expect(s.plotsDone(chapters)).toBe(8);
    s.setMatchDone();
    expect(s.plotsDone(chapters)).toBe(9);
    expect(s.plotsDone(chapters)).toBe(plotCount(chapters));
  });
  it('清除進度之後歸零', () => {
    const s = createStore(memoryStorage());
    lightAll(s, ch1); s.setMatchDone();
    expect(s.plotsDone(chapters)).toBe(2);
    s.reset();
    expect(s.plotsDone(chapters)).toBe(0);
  });
});

describe('其他進度', () => {
  it('已讀、情境題、配對、上次位置', () => {
    const s = createStore(memoryStorage());
    expect(s.isSeen('ch01')).toBe(false);
    s.markSeen('ch01'); s.markSeen('ch01');
    expect(s.isSeen('ch01')).toBe(true);

    expect(s.getScenario('ch03')).toBeNull();
    s.setScenario('ch03', 0);
    expect(s.getScenario('ch03')).toBe(0); // 0 是有效答案，不能被當成沒答
    s.setScenario('ch03', 2);
    expect(s.getScenario('ch03')).toBe(2);
    s.setScenario('ch03', -1); // 不合理的選項不收
    expect(s.getScenario('ch03')).toBe(2);

    expect(s.isMatchDone()).toBe(false);
    s.setMatchDone();
    expect(s.isMatchDone()).toBe(true);

    expect(s.getLast()).toBe('');
    s.setLast('ch/5');
    expect(s.getLast()).toBe('ch/5');
  });
  it('lastSeen：最後翻到的新頁；回頭重看舊的不算；一頁都沒翻過是 null', () => {
    const s = createStore(memoryStorage());
    expect(s.lastSeen()).toBeNull();
    s.markSeen('ch01'); s.markSeen('ch02'); s.markSeen('ch01');
    expect(s.lastSeen()).toBe('ch02');
  });
});

describe('「考考你」的累計', () => {
  it('一開始都是 0', () => {
    expect(createStore(memoryStorage()).quizStats()).toEqual(NO_QUIZ);
  });
  it('玩完一回合：回合數加一，問過的、答對的題數累加上去', () => {
    const s = createStore(memoryStorage());
    s.addQuizRound(5, 3);
    expect(s.quizStats()).toEqual({ rounds: 1, asked: 5, right: 3 });
    s.addQuizRound(4, 4); // 〈總敘〉一回合只有四題
    expect(s.quizStats()).toEqual({ rounds: 2, asked: 9, right: 7 });
    s.addQuizRound(5, 0); // 一題都沒答對也算玩了一回合
    expect(s.quizStats()).toEqual({ rounds: 3, asked: 14, right: 7 });
  });
  it('不合理的數字不收：沒有題目、答對的比問過的多、負數、小數、字串', () => {
    const storage = memoryStorage();
    const s = createStore(storage);
    for (const [asked, right] of [[0, 0], [5, 6], [-5, 0], [5, -1], [2.5, 1], [5, 1.5], ['5', 3], [5, '3'], [null, 0], [undefined, undefined], [NaN, 0]]) {
      s.addQuizRound(asked, right);
      expect(s.quizStats(), `${asked}／${right}`).toEqual(NO_QUIZ);
    }
    expect(storage.getItem(SAVE_KEY)).toBeNull(); // 沒收的就不寫存檔
  });
  it('quizStats 回的是複本：改它不會動到進度', () => {
    const s = createStore(memoryStorage());
    s.addQuizRound(5, 2);
    const stats = s.quizStats();
    stats.right = 99;
    expect(s.quizStats()).toEqual({ rounds: 1, asked: 5, right: 2 });
  });
  it('重建 store 之後還在；清除進度會一起歸零', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    a.addQuizRound(5, 4); a.addQuizRound(5, 5);
    const b = createStore(storage);
    expect(b.quizStats()).toEqual({ rounds: 2, asked: 10, right: 9 });
    b.reset();
    expect(b.quizStats()).toEqual(NO_QUIZ);
    expect(createStore(storage).quizStats()).toEqual(NO_QUIZ);
  });
  it.each([
    ['答對的比問過的多', { rounds: 1, asked: 5, right: 6 }],
    ['負數', { rounds: -1, asked: 5, right: 3 }],
    ['小數', { rounds: 1, asked: 4.5, right: 3 }],
    ['字串', { rounds: '1', asked: 5, right: 3 }],
    ['少了欄位', { rounds: 1, asked: 5 }],
    ['不是物件', 'x'],
    ['陣列', [1, 5, 3]],
    ['null', null],
  ])('存檔裡的累計不合理（%s）→ 整組不收，其他進度照樣讀回來', (_, quiz) => {
    const raw = JSON.stringify({ v: 1, lamps: { ch05: [0, 1] }, seen: ['ch05'], scenario: {}, match: true, quiz, last: 'ch/5' });
    const s = createStore(memoryStorage({ [SAVE_KEY]: raw }));
    expect(s.quizStats()).toEqual(NO_QUIZ);
    expect(s.litCount('ch05')).toBe(2);
    expect(s.isMatchDone()).toBe(true);
    expect(s.getLast()).toBe('ch/5');
  });
  it('存檔裡合理的累計讀得回來，多出來的欄位丟掉；沒有 quiz 欄位的舊存檔當成還沒玩過', () => {
    const saved = (quiz) => memoryStorage({ [SAVE_KEY]: JSON.stringify({ v: 1, lamps: {}, seen: [], scenario: {}, match: false, ...(quiz ? { quiz } : {}), last: '' }) });
    expect(createStore(saved({ rounds: 2, asked: 10, right: 7, cheat: true })).quizStats()).toEqual({ rounds: 2, asked: 10, right: 7 });
    expect(createStore(saved({ rounds: 3, asked: 12, right: 12 })).quizStats()).toEqual({ rounds: 3, asked: 12, right: 12 });
    expect(createStore(saved(null)).quizStats()).toEqual(NO_QUIZ);
  });
});

describe('保存', () => {
  it('重建 store 之後資料還在', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    a.lightLamp('ch05', 3); a.markSeen('ch02'); a.setScenario('ch05', 1); a.setMatchDone(); a.setLast('ch/5'); a.addQuizRound(5, 3);
    const b = createStore(storage);
    expect(b.isLit('ch05', 3)).toBe(true);
    expect(b.isSeen('ch02')).toBe(true);
    expect(b.getScenario('ch05')).toBe(1);
    expect(b.isMatchDone()).toBe(true);
    expect(b.getLast()).toBe('ch/5');
    expect(b.quizStats()).toEqual({ rounds: 1, asked: 5, right: 3 });
  });
  it('存在 diziguiBook.v1 這個鍵，腳印記在 lamps 欄位（書上線之後不能再改，改了讀者的進度就讀不回來）', () => {
    const storage = memoryStorage();
    const s = createStore(storage);
    s.lightLamp('ch05', 3); s.markSeen('ch02'); s.setScenario('ch05', 1); s.setLast('ch/5');
    expect(SAVE_KEY).toBe('diziguiBook.v1');
    expect(JSON.parse(storage.getItem('diziguiBook.v1'))).toEqual({
      v: 1, lamps: { ch05: [3] }, seen: ['ch02'], scenario: { ch05: 1 }, match: false, quiz: { rounds: 0, asked: 0, right: 0 }, last: 'ch/5',
    });
    s.addQuizRound(5, 4);
    expect(JSON.parse(storage.getItem('diziguiBook.v1')).quiz).toEqual({ rounds: 1, asked: 5, right: 4 });
  });
  it('不會去讀同系列別本書的存檔（幾本書在同一個網域底下，各存各的）', () => {
    const other = JSON.stringify({ v: 1, lamps: { ch05: [0, 1, 2] }, seen: ['ch01'], scenario: {}, match: true, last: 'ch/9' });
    const s = createStore(memoryStorage({ 'ganyingBook.v1': other, 'yinzhiBook.v1': other }));
    expect(s.totalLit()).toBe(0);
    expect(s.isMatchDone()).toBe(false);
    expect(s.getLast()).toBe('');
  });
  it('reset 清空並移除存檔', () => {
    const storage = memoryStorage();
    const s = createStore(storage);
    s.lightLamp('ch05', 0); s.markSeen('ch05'); s.setScenario('ch05', 1); s.setMatchDone(); s.setLast('ch/5'); s.addQuizRound(5, 5);
    s.reset();
    expect(s.totalLit()).toBe(0);
    expect(s.isSeen('ch05')).toBe(false);
    expect(s.getScenario('ch05')).toBeNull();
    expect(s.isMatchDone()).toBe(false);
    expect(s.getLast()).toBe('');
    expect(s.quizStats()).toEqual(NO_QUIZ);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(createStore(storage).totalLit()).toBe(0);
  });
});

describe('存檔出問題時不當機', () => {
  it('storage 一碰就丟例外：功能照常，只是不保存', () => {
    const s = createStore(brokenStorage());
    expect(s.lightLamp('ch05', 0)).toBe(true);
    expect(s.litCount('ch05')).toBe(1);
    s.addQuizRound(5, 2);
    expect(s.quizStats()).toEqual({ rounds: 1, asked: 5, right: 2 });
    expect(() => s.reset()).not.toThrow();
  });
  it('沒有 storage（傳 null）也能用', () => {
    const s = createStore(null);
    s.setLast('ch/2');
    expect(s.getLast()).toBe('ch/2');
    s.addQuizRound(4, 4);
    expect(s.quizStats().rounds).toBe(1);
  });
  it.each([
    ['亂碼', '{not json'],
    ['舊版號', JSON.stringify({ v: 0, lamps: { ch05: [0, 1] }, quiz: { rounds: 1, asked: 5, right: 5 } })],
    ['不是物件', '"hello"'],
    ['null', 'null'],
    ['欄位型別不對', JSON.stringify({ v: 1, lamps: 'x', seen: 5, scenario: [], match: 'yes', quiz: 7, last: 42 })],
    ['別本書的欄位（pearls）', JSON.stringify({ v: 1, pearls: { ch05: [0, 1] }, seen: [], scenario: {}, match: false, last: '' })],
  ])('存檔內容是%s → 當成沒有存檔', (_, raw) => {
    const s = createStore(memoryStorage({ [SAVE_KEY]: raw }));
    expect(s.totalLit()).toBe(0);
    expect(s.getLast()).toBe('');
    expect(s.isMatchDone()).toBe(false);
    expect(s.plotsDone(chapters)).toBe(0);
    expect(s.quizStats()).toEqual(NO_QUIZ);
    expect(s.lightLamp('ch05', 0)).toBe(true);
  });
  it('存檔裡的腳印索引不合理（負數、小數、字串、重複）會被丟掉', () => {
    const raw = JSON.stringify({ v: 1, lamps: { ch05: [0, 0, -1, 1.5, '2', 3] }, seen: [], scenario: {}, match: false, last: '' });
    const s = createStore(memoryStorage({ [SAVE_KEY]: raw }));
    expect(s.litCount('ch05')).toBe(2); // 只留 0 和 3
  });
});

describe('同時開兩個分頁（共用同一份存檔）', () => {
  it('兩邊各自走各的，不會互相蓋掉', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    const b = createStore(storage);
    for (let i = 0; i < 6; i += 1) b.lightLamp('ch06', i);
    a.lightLamp('ch05', 0); // a 的記憶體裡還沒有 b 的進度
    expect(createStore(storage).totalLit()).toBe(7);
    expect(a.totalLit()).toBe(7);
  });
  it('已讀、情境題、配對、上次位置、「考考你」的累計也一樣不互蓋', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    const b = createStore(storage);
    b.markSeen('ch05'); b.setScenario('ch05', 2); b.setMatchDone(); b.addQuizRound(5, 1);
    a.markSeen('ch03'); a.setScenario('ch03', 1); a.setLast('ch/3'); a.addQuizRound(5, 5);
    const fresh = createStore(storage);
    expect(fresh.isSeen('ch05') && fresh.isSeen('ch03')).toBe(true);
    expect(fresh.getScenario('ch05')).toBe(2);
    expect(fresh.getScenario('ch03')).toBe(1);
    expect(fresh.isMatchDone()).toBe(true);
    expect(fresh.getLast()).toBe('ch/3');
    expect(fresh.quizStats()).toEqual({ rounds: 2, asked: 10, right: 6 });
  });
  it('refresh() 之後看得到另一個分頁的進度', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    const other = createStore(storage);
    other.lightLamp('ch06', 3); other.addQuizRound(5, 2);
    expect(a.totalLit()).toBe(0);
    a.refresh();
    expect(a.isLit('ch06', 3)).toBe(true);
    expect(a.quizStats()).toEqual({ rounds: 1, asked: 5, right: 2 });
  });
  it('另一個分頁清除進度後，這邊 refresh 也跟著清空', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    a.lightLamp('ch05', 0); a.addQuizRound(5, 5);
    createStore(storage).reset();
    a.refresh();
    expect(a.totalLit()).toBe(0);
    expect(a.quizStats()).toEqual(NO_QUIZ);
  });
  it('這一步在另一個分頁已經走過：這邊再點回 false（不重複計數）', () => {
    const storage = memoryStorage();
    const a = createStore(storage);
    createStore(storage).lightLamp('ch05', 0);
    expect(a.lightLamp('ch05', 0)).toBe(false);
    expect(a.litCount('ch05')).toBe(1);
  });
});

describe('存不進去的時候', () => {
  it('寫入失敗（容量滿了）：之後的操作不會被 storage 裡的舊資料蓋掉', () => {
    const old = JSON.stringify({ v: 1, lamps: { ch05: [0] }, seen: [], scenario: {}, match: false, quiz: { rounds: 1, asked: 5, right: 2 }, last: '' });
    const storage = { getItem: () => old, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
    const s = createStore(storage);
    expect(s.totalLit()).toBe(1);
    s.lightLamp('ch05', 1);
    s.lightLamp('ch05', 2);
    expect(s.litCount('ch05')).toBe(3); // 沒有因為重讀舊存檔而掉回 1 或 2
    s.addQuizRound(5, 3);
    s.refresh();
    expect(s.litCount('ch05')).toBe(3);
    expect(s.quizStats()).toEqual({ rounds: 2, asked: 10, right: 5 });
  });
  it('讀得到但一直丟例外的 storage：refresh 不會清掉記憶體裡的進度', () => {
    const s = createStore(brokenStorage());
    s.lightLamp('ch05', 0);
    s.refresh();
    expect(s.totalLit()).toBe(1);
  });
});
