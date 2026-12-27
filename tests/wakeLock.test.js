import { describe, it, expect, vi, afterEach } from 'vitest';
import { createWakeLock } from '../js/wakeLock.js';
import { createSpeech } from '../js/speech.js';

// 假的 navigator.wakeLock：照規格走，頁面看不見時瀏覽器會自己收回，看不見的時候要也要不到
function fakeScreen({ refuse = false } = {}) {
  const locks = [];
  const doc = new EventTarget();
  doc.visibilityState = 'visible';
  const nav = {
    wakeLock: {
      asked: 0,
      async request() {
        nav.wakeLock.asked += 1;
        if (refuse || doc.visibilityState === 'hidden') throw new DOMException('no', 'NotAllowedError');
        const lock = { released: false, async release() { lock.released = true; } };
        locks.push(lock);
        return lock;
      },
    },
  };
  return {
    nav,
    doc,
    isOn: () => locks.some((l) => !l.released),
    count: () => locks.filter((l) => !l.released).length,
    takeAway: () => { for (const l of locks) l.released = true; },
    hide() { doc.visibilityState = 'hidden'; this.takeAway(); doc.dispatchEvent(new Event('visibilitychange')); },
    show() { doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange')); },
  };
}
// 等排隊中的 promise 做完
const settle = async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); };
const yes = () => true;

afterEach(() => vi.useRealTimers());

describe('createWakeLock：請螢幕先不要關', () => {
  it('on 之後螢幕保持亮著，off 之後放掉', async () => {
    const s = fakeScreen();
    const awake = createWakeLock(s);
    awake.on(yes);
    await settle();
    expect(s.isOn()).toBe(true);
    awake.off();
    await settle();
    expect(s.isOn()).toBe(false);
  });
  it('一呼叫 on 就當場提出要求：iPhone 只認「按下按鈕的那一刻」，晚一步會被拒絕', () => {
    const s = fakeScreen();
    createWakeLock(s).on(yes);
    expect(s.nav.wakeLock.asked).toBe(1);
  });
  it('還沒要到就 off：要到之後馬上放掉，不會留著', async () => {
    const s = fakeScreen();
    const awake = createWakeLock(s);
    awake.on(yes);
    awake.off();
    await settle();
    expect(s.isOn()).toBe(false);
  });
  it('停掉馬上重新開始，最後還是亮著，而且只拿一個', async () => {
    const s = fakeScreen();
    const awake = createWakeLock(s);
    awake.on(yes);
    awake.off();
    awake.on(yes);
    await settle();
    expect(s.count()).toBe(1);
    awake.off();
    awake.on(yes);
    await settle();
    expect(s.count()).toBe(1);
  });
  it('切去別的 App 再回來，還在唸就重新要一次', async () => {
    const s = fakeScreen();
    const awake = createWakeLock(s);
    awake.on(yes);
    await settle();
    s.hide();
    await settle();
    expect(s.isOn()).toBe(false);
    s.show();
    await settle();
    expect(s.isOn()).toBe(true);
  });
  it('回來的時候已經沒在唸了，就不要再讓螢幕亮著', async () => {
    const s = fakeScreen();
    let reading = true;
    const awake = createWakeLock(s);
    awake.on(() => reading);
    await settle();
    s.hide();
    reading = false;
    s.show();
    await settle();
    expect(s.isOn()).toBe(false);
  });
  it('off 之後切出去再回來，不會自己又打開', async () => {
    const s = fakeScreen();
    const awake = createWakeLock(s);
    awake.on(yes);
    await settle();
    awake.off();
    s.hide();
    s.show();
    await settle();
    expect(s.isOn()).toBe(false);
    expect(s.nav.wakeLock.asked).toBe(1); // 連問都不要問
  });
  it('已經亮著又收到一次「看得見」的通知：不會多拿一個，off 之後放得乾淨', async () => {
    const s = fakeScreen();
    const awake = createWakeLock(s);
    awake.on(yes);
    await settle();
    s.show();
    await settle();
    expect(s.count()).toBe(1);
    awake.off();
    await settle();
    expect(s.isOn()).toBe(false);
  });
  it('第一次沒要到，切出去再回來會再要一次', async () => {
    const s = fakeScreen();
    const awake = createWakeLock(s);
    s.doc.visibilityState = 'hidden';
    awake.on(yes);
    await settle();
    expect(s.isOn()).toBe(false);
    s.show();
    await settle();
    expect(s.isOn()).toBe(true);
  });
  // 有些手機唸完不會通知（onend 不來）。沒有這一層，螢幕會一直亮到沒電
  it('唸完了卻沒收到通知：過一會兒自己發現，把螢幕放掉', async () => {
    vi.useFakeTimers();
    const s = fakeScreen();
    let reading = true;
    createWakeLock(s).on(() => reading);
    await settle();
    await vi.advanceTimersByTimeAsync(60000);
    expect(s.isOn()).toBe(true);
    reading = false;
    await vi.advanceTimersByTimeAsync(20000);
    expect(s.isOn()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('off 之後不留計時器', async () => {
    vi.useFakeTimers();
    const s = fakeScreen();
    const awake = createWakeLock(s);
    awake.on(yes);
    awake.on(yes);
    awake.off();
    await settle();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('手機不答應（例如嵌在沒開放的網頁裡），或瀏覽器沒有這個功能：安靜略過', async () => {
    const no = fakeScreen({ refuse: true });
    const awake = createWakeLock(no);
    awake.on(yes);
    await settle();
    awake.off();
    for (const nav of [{}, undefined, { wakeLock: { request() { throw new Error('壞掉'); } } }]) {
      const old = createWakeLock({ nav, doc: new EventTarget() });
      expect(() => { old.on(yes); old.off(); }).not.toThrow();
    }
    await settle(); // 有沒接住的 rejection，vitest 會報錯
  });
});

describe('朗讀的時候螢幕不關', () => {
  class FakeUtterance { constructor(text) { this.text = text; } }
  function setup() {
    const s = fakeScreen();
    const spoken = [];
    const synth = {
      speaking: false, pending: false,
      getVoices: () => [{ lang: 'zh-TW' }],
      speak(u) { spoken.push(u); this.speaking = true; },
      cancel() { this.speaking = false; },
    };
    const speech = createSpeech({ synth, Utterance: FakeUtterance, awake: createWakeLock(s) });
    return { s, synth, spoken, speech };
  }
  it('按下朗讀就亮著，中間的句子唸完還是亮著，最後一句唸完才放掉', async () => {
    const { s, spoken, speech } = setup();
    expect(s.nav.wakeLock.asked).toBe(0); // 沒在唸就不要管人家的螢幕
    speech.speak(['一。', '二。']);
    expect(s.nav.wakeLock.asked).toBe(1);
    await settle();
    spoken[0].onend?.();
    await settle();
    expect(s.isOn()).toBe(true);
    spoken[1].onend();
    await settle();
    expect(s.isOn()).toBe(false);
  });
  it('按停止、翻頁（都是 stop）就放掉', async () => {
    const { s, speech } = setup();
    speech.speak(['一。', '二。']);
    await settle();
    speech.stop();
    await settle();
    expect(s.isOn()).toBe(false);
  });
  it('唸到一半出錯，也放掉', async () => {
    const { s, spoken, speech } = setup();
    speech.speak(['一。', '二。']);
    await settle();
    spoken[0].onerror();
    await settle();
    expect(s.isOn()).toBe(false);
  });
  it('一送出去就當場報錯，也不會留著亮', async () => {
    const { s, synth, speech } = setup();
    synth.speak = (u) => u.onerror();
    speech.speak(['一。']);
    await settle();
    expect(speech.isSpeaking()).toBe(false);
    expect(s.isOn()).toBe(false);
  });
  it('唸到一半改唸別的，還是亮著', async () => {
    const { s, speech } = setup();
    speech.speak(['一。', '二。']);
    await settle();
    speech.speak(['三。']);
    await settle();
    expect(s.count()).toBe(1);
  });
  it('看語音引擎還有沒有在唸：句子和句子中間（還有句子在排隊）不算停', async () => {
    vi.useFakeTimers();
    const { s, synth, speech } = setup();
    speech.speak(['一。', '二。']);
    await settle();
    Object.assign(synth, { speaking: false, pending: true });
    await vi.advanceTimersByTimeAsync(40000);
    expect(s.isOn()).toBe(true);
    synth.pending = false;
    await vi.advanceTimersByTimeAsync(20000);
    expect(s.isOn()).toBe(false);
  });
  it('沒有句子可以唸，就不要讓螢幕亮著', async () => {
    const { s, speech } = setup();
    speech.speak([]);
    await settle();
    expect(s.nav.wakeLock.asked).toBe(0);
  });
});
