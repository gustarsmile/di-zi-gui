// 閱讀進度：走過的腳印、讀過的頁、情境題的選擇、配對是否完成、「考考你」的累計、上次讀到哪。
// 腳印在程式裡沿用《太上感應篇》那本的名字（lamps、lightLamp、isLit）。
import { SAVE_KEY } from './config.js';
import { lampList, partChapters, partCount } from './book.js';
import { resolveStorage, tryRead, writeJson, removeKey, isPlainObject } from './storage.js';

const VERSION = 1;
const isIndex = (n) => Number.isInteger(n) && n >= 0;

function empty() {
  return { lamps: {}, seen: [], scenario: {}, match: false, quiz: { rounds: 0, asked: 0, right: 0 }, last: '' };
}

// 存檔可能是舊版、被改過或壞掉：每個欄位都驗過才收，不合的丟掉
function sanitize(saved) {
  const s = empty();
  if (!isPlainObject(saved) || saved.v !== VERSION) return s;
  if (isPlainObject(saved.lamps)) {
    for (const [id, list] of Object.entries(saved.lamps)) {
      if (Array.isArray(list)) s.lamps[id] = [...new Set(list.filter(isIndex))];
    }
  }
  if (Array.isArray(saved.seen)) s.seen = [...new Set(saved.seen.filter((x) => typeof x === 'string'))];
  if (isPlainObject(saved.scenario)) {
    for (const [id, i] of Object.entries(saved.scenario)) if (isIndex(i)) s.scenario[id] = i;
  }
  s.match = saved.match === true;
  // 「考考你」的累計：三個數字都要合理（答對的不會比問過的多），不然整組不收
  const q = saved.quiz;
  if (isPlainObject(q) && isIndex(q.rounds) && isIndex(q.asked) && isIndex(q.right) && q.right <= q.asked) {
    s.quiz = { rounds: q.rounds, asked: q.asked, right: q.right };
  }
  if (typeof saved.last === 'string') s.last = saved.last;
  return s;
}

export function createStore(storage) {
  const store = resolveStorage(storage);
  let s = sanitize(tryRead(store, SAVE_KEY).value);
  // 上一次寫入有沒有成功。寫不進去之後，storage 裡的就是舊資料，不能再拿來蓋掉手上的
  let synced = true;

  // 重新讀 storage：同一本書可能開在另一個分頁，那邊也在寫。
  // 每次要改之前都先讀一次再改，兩邊才不會拿著各自的舊資料互相蓋掉。
  function refresh() {
    if (!synced) return;
    const r = tryRead(store, SAVE_KEY);
    if (r.ok) s = sanitize(r.value);
  }
  function change(mutate) {
    refresh();
    mutate();
    synced = writeJson(store, SAVE_KEY, { v: VERSION, ...s }) || !store;
  }

  const isLit = (chId, idx) => (s.lamps[chId] || []).includes(idx);
  const isSeen = (chId) => s.seen.includes(chId);

  // 一頁「走完」：這一頁的腳印全部走過；沒有腳印的頁（這本書沒有，保留給日後），翻到過就算
  function isChapterComplete(chapter) {
    const list = lampList(chapter);
    if (list) return list.items.every((_, i) => isLit(chapter.id, i));
    return isSeen(chapter.id);
  }
  // 一篇「走完」：這一篇的每一頁都走完
  function isPartComplete(chapters, part) {
    const list = partChapters(chapters, part);
    return list.length > 0 && list.every(isChapterComplete);
  }

  return {
    refresh,

    // 新走的才回 true（畫面據此決定要不要播動畫）
    lightLamp(chId, idx) {
      if (!isIndex(idx)) return false;
      let fresh = false;
      change(() => {
        if (isLit(chId, idx)) return;
        (s.lamps[chId] ||= []).push(idx);
        fresh = true;
      });
      return fresh;
    },
    isLit,
    litCount: (chId) => (s.lamps[chId] || []).length,
    totalLit: () => Object.values(s.lamps).reduce((sum, list) => sum + list.length, 0),

    markSeen(chId) {
      if (s.seen.includes(chId)) return;
      change(() => { if (!s.seen.includes(chId)) s.seen.push(chId); });
    },
    isSeen,
    // 最後翻到的新頁（第一次翻到才記，回頭重看的不算）
    lastSeen: () => s.seen[s.seen.length - 1] ?? null,

    setScenario(chId, i) {
      if (!isIndex(i)) return;
      change(() => { s.scenario[chId] = i; });
    },
    getScenario: (chId) => (chId in s.scenario ? s.scenario[chId] : null),

    setMatchDone() { change(() => { s.match = true; }); },
    isMatchDone: () => s.match,

    // 「考考你」玩完一回合：問了幾題、答對幾題。只累計，不記每一題
    addQuizRound(asked, right) {
      if (!isIndex(asked) || !isIndex(right) || asked === 0 || right > asked) return;
      change(() => {
        s.quiz = { rounds: s.quiz.rounds + 1, asked: s.quiz.asked + asked, right: s.quiz.right + right };
      });
    },
    quizStats: () => ({ ...s.quiz }),

    setLast(route) {
      if (s.last === String(route)) return;
      change(() => { s.last = String(route); });
    },
    getLast: () => s.last,

    isChapterComplete,
    isPartComplete,
    // 已走完的篇（1–8），由小到大
    completedParts(chapters) {
      const out = [];
      for (let part = 1; part <= partCount(chapters); part += 1) if (isPartComplete(chapters, part)) out.push(part);
      return out;
    },
    // 「一步一腳印」已經開了幾格：走完的篇，加上配對完成的「古今對照」
    plotsDone(chapters) {
      let n = s.match ? 1 : 0;
      for (let part = 1; part <= partCount(chapters); part += 1) if (isPartComplete(chapters, part)) n += 1;
      return n;
    },

    reset() {
      s = empty();
      removeKey(store, SAVE_KEY);
      synced = true;
    },
  };
}
