// 閱讀偏好（目前只有「標音」：關、注音、拼音）。和閱讀進度分開存：清除進度不會把偏好一起清掉。
import { PREFS_KEY } from './config.js';
import { resolveStorage, tryRead, writeJson, isPlainObject } from './storage.js';

const VERSION = 1;
export const MARKS = ['off', 'zhuyin', 'pinyin'];

// 存檔可能是舊版、被改過或壞掉：欄位驗過才收，不合的用預設值
function sanitize(saved) {
  const ok = isPlainObject(saved) && saved.v === VERSION;
  if (!ok) return { marks: 'off' };
  if (MARKS.includes(saved.marks)) return { marks: saved.marks };
  // 2026-12-26 以前只有注音，存的是 { zhuyin: true／false }：原本開著的人還是開著
  return { marks: saved.zhuyin === true ? 'zhuyin' : 'off' };
}

export function createPrefs(storage) {
  const store = resolveStorage(storage);
  let p = sanitize(tryRead(store, PREFS_KEY).value);

  return {
    // 同一本書可能開在另一個分頁，那邊改了偏好
    refresh() {
      const r = tryRead(store, PREFS_KEY);
      if (r.ok && r.value !== null) p = sanitize(r.value);
    },
    getMarks: () => p.marks,
    // 存不進去（無痕模式、被擋掉的 iframe）也沒關係：這一次開著的期間還是記得
    setMarks(marks) {
      p.marks = MARKS.includes(marks) ? marks : 'off';
      writeJson(store, PREFS_KEY, { v: VERSION, ...p });
    },
  };
}
