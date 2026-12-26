import { describe, it, expect } from 'vitest';
import { memoryStorage, brokenStorage } from './helpers/loadBook.js';
import { createPrefs } from '../js/prefs.js';
import { PREFS_KEY } from '../js/config.js';

describe('閱讀偏好：標音', () => {
  it('預設是關的；沒動過就不寫進儲存空間', () => {
    const storage = memoryStorage();
    const p = createPrefs(storage);
    expect(p.getMarks()).toBe('off');
    expect(storage.getItem(PREFS_KEY)).toBeNull();
  });
  it('打開、關掉都會存起來，下次再開還記得', () => {
    const storage = memoryStorage();
    createPrefs(storage).setMarks('zhuyin');
    expect(JSON.parse(storage.getItem(PREFS_KEY))).toEqual({ v: 1, marks: 'zhuyin' });
    expect(createPrefs(storage).getMarks()).toBe('zhuyin');
    createPrefs(storage).setMarks('off');
    expect(createPrefs(storage).getMarks()).toBe('off');
  });
  it('存在 diziguiPrefs.v1 這個鍵（同一個網域底下還有別本書，各存各的；書上線之後不能再改）', () => {
    const storage = memoryStorage();
    createPrefs(storage).setMarks('zhuyin');
    expect(PREFS_KEY).toBe('diziguiPrefs.v1');
    expect(JSON.parse(storage.getItem('diziguiPrefs.v1'))).toEqual({ v: 1, marks: 'zhuyin' });
  });
  it('不會去讀同系列別本書的偏好（那幾本開了注音，這本不會跟著開）', () => {
    const on = JSON.stringify({ v: 1, zhuyin: true });
    const p = createPrefs(memoryStorage({ 'yinzhiPrefs.v1': on, 'ganyingPrefs.v1': on }));
    expect(p.getMarks()).toBe('off');
    p.refresh();
    expect(p.getMarks()).toBe('off');
  });
  it('只認 off、zhuyin、pinyin：傳別的東西進來一律當成關', () => {
    const p = createPrefs(memoryStorage());
    for (const junk of ['yes', 1, null, undefined, {}]) {
      p.setMarks(junk);
      expect(p.getMarks(), String(junk)).toBe('off');
    }
  });
  it('存檔壞掉、版本不對、欄位型別不對：都當成預設（關）', () => {
    const cases = ['{oops', '"x"', '[]', 'null', JSON.stringify({ v: 2, zhuyin: true }), JSON.stringify({ v: 1, zhuyin: 'yes' }), JSON.stringify({ v: 1 })];
    for (const raw of cases) {
      expect(createPrefs(memoryStorage({ [PREFS_KEY]: raw })).getMarks(), raw).toBe('off');
    }
  });
  it('儲存空間不能用（無痕模式、被擋掉的 iframe）：不丟例外，這一次開著的期間照樣記得', () => {
    for (const storage of [brokenStorage(), null]) {
      const p = createPrefs(storage);
      expect(p.getMarks()).toBe('off');
      expect(() => p.setMarks('zhuyin')).not.toThrow();
      expect(p.getMarks()).toBe('zhuyin');
    }
  });
  it('另一個分頁改了之後，refresh 會讀到新的', () => {
    const storage = memoryStorage();
    const a = createPrefs(storage);
    const b = createPrefs(storage);
    a.setMarks('zhuyin');
    expect(b.getMarks()).toBe('off');
    b.refresh();
    expect(b.getMarks()).toBe('zhuyin');
  });
  it('拼音也存得起來', () => {
    const storage = memoryStorage();
    createPrefs(storage).setMarks('pinyin');
    expect(createPrefs(storage).getMarks()).toBe('pinyin');
  });
  it('以前只有注音時存的 { zhuyin: true }：原本開著的人還是開著', () => {
    const old = (zhuyin) => memoryStorage({ [PREFS_KEY]: JSON.stringify({ v: 1, zhuyin }) });
    expect(createPrefs(old(true)).getMarks()).toBe('zhuyin');
    expect(createPrefs(old(false)).getMarks()).toBe('off');
  });
});
