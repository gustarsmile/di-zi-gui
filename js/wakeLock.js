// 請螢幕先不要自動關（Screen Wake Lock）。朗讀的時候用：手機放著聽，螢幕一關，朗讀也跟著斷。
// iPhone 的 Safari 要 iOS 16.4 以上。沒有這個功能、或手機不答應，就安靜略過，一切照舊。
//
// 嵌在別的網站的 iframe 裡，要那個網頁在 <iframe> 上寫 allow="screen-wake-lock" 才會答應。

const CHECK_MS = 15000;

export function createWakeLock({ nav = globalThis.navigator, doc = globalThis.document } = {}) {
  let inUse = null; // 「還在用嗎」的函式；null 就是現在不需要
  let lock = null;
  let asking = false;
  let timer = 0;

  const held = () => Boolean(lock && !lock.released); // 頁面看不見時，瀏覽器會自己收回

  async function ask() {
    if (!inUse || asking || held()) return;
    asking = true;
    try {
      lock = await nav.wakeLock.request('screen');
    } catch { /* 不支援或不答應 */ }
    asking = false;
    if (!inUse) letGo(); // 等的時候已經停了
  }

  function letGo() {
    const old = lock;
    lock = null;
    try { old?.release()?.catch?.(() => {}); } catch { /* 忽略 */ }
  }

  function off() {
    inUse = null;
    clearInterval(timer);
    letGo();
  }

  // 有些手機唸完不會通知。自己每隔一會兒看一下，沒在用就放掉，免得螢幕一直亮到沒電
  function check() {
    if (inUse && !inUse()) off();
  }

  // 一定要在按下按鈕的當下呼叫：iPhone 只認那一刻，之後切出去再回來重新要，就不必再按
  function on(stillInUse) {
    inUse = stillInUse;
    clearInterval(timer);
    timer = setInterval(check, CHECK_MS);
    ask();
  }

  doc?.addEventListener?.('visibilitychange', () => {
    if (doc.visibilityState !== 'visible') return;
    check();
    ask();
  });

  return { on, off };
}
