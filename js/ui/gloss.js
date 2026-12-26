// 原文裡的難詞：畫成可以點的字，點了在該段下方顯示註解。
// 只在原文上「加標記」，不增刪任何字——沒開注音時 node.textContent 永遠等於 raw；
// 開了注音，每個漢字包成 <ruby>字<rt>注音</rt></ruby>，把 <rt> 拿掉之後還是等於 raw。
import { el } from './dom.js';
import { splitSyllable } from '../zhuyin.js';

// 一個字＋它右邊的直式注音（課本那種排法，樣式在 css/style.css 的「注音」）：
//   <ruby>字<rt><span class="zy"><span class="zy-col"><span>ㄋ</span><span>ㄧ</span></span><span class="zy-tone" data-tone="3">ˇ</span></span></rt></ruby>
// 符號一個一格由上往下疊；輕聲的點是這一欄最上面的一格；二三四聲的調號另外一格，排在欄的右邊。
// 不用 ruby-position: inter-character（Chrome 不支援），整組是自己排的（.zy 絕對定位在字右邊空出來的那一欄）。
// 定位要放在 rt 裡面多包的這一層 .zy，不能放在 rt 上：Safari（iPhone 上的瀏覽器全都是 WebKit 核心）一律把 <rt>
// 當成 position: static，寫在 rt 上會被忽略，整行的注音全疊在第一個字那裡。
// <rt> 的文字接起來還是資料裡的寫法（˙ㄉㄜ、ㄋㄧˇ），語意上仍是 ruby
function zhuyinUnit(ch, reading) {
  const { dot, symbols, tone } = splitSyllable(reading);
  const col = el('span', 'zy-col');
  if (dot) col.appendChild(el('span', 'zy-dot', '˙'));
  for (const s of symbols) col.appendChild(el('span', null, s));
  const box = el('span', 'zy');
  box.appendChild(col);
  if (tone) {
    // 調號是用 CSS 畫的（不用字型裡的 ˊˇˋ，見 css/style.css）：data-tone 說要畫二、三、四聲哪一種
    const mark = el('span', 'zy-tone', tone);
    mark.dataset.tone = String('ˊˇˋ'.indexOf(tone) + 2);
    box.appendChild(mark);
  }
  const rt = el('rt');
  rt.appendChild(box);
  const ruby = el('ruby', null, ch);
  ruby.appendChild(rt);
  return ruby;
}

// 一個字＋它上面的漢語拼音：<ruby class="py">字<rt><span class="py-text">dì</span></rt></ruby>
// 定位一樣放在 rt 裡面的那一層（理由同上）
function pinyinUnit(ch, reading) {
  const rt = el('rt');
  rt.appendChild(el('span', 'py-text', reading));
  const ruby = el('ruby', 'py', ch);
  ruby.appendChild(rt);
  return ruby;
}
const UNITS = { zhuyin: zhuyinUnit, pinyin: pinyinUnit };

const PHRASE_END = /[，；：。？！]$/;

// 找出每個詞條在 raw 裡第一個「不和別的詞條重疊」的位置
function locate(raw, termKeys, glossary) {
  const ranges = [];
  for (const key of termKeys) {
    const entry = glossary[key];
    if (!entry) continue;
    let from = 0;
    for (;;) {
      const start = raw.indexOf(entry.term, from);
      if (start === -1) break;
      const end = start + entry.term.length;
      if (!ranges.some((r) => start < r.end && end > r.start)) { ranges.push({ start, end, entry }); break; }
      from = start + 1;
    }
  }
  return ranges.sort((a, b) => a.start - b.start);
}

// 把一小段原文放進 host。readings 是這一小段每個字的讀音（標點是 null）；沒有 readings 就是純文字。
// 連續沒有讀音的字（標點）合成一個文字節點
function fill(host, text, readings, unit) {
  if (!readings) { host.appendChild(document.createTextNode(text)); return; }
  let plain = '';
  const flush = () => { if (plain) host.appendChild(document.createTextNode(plain)); plain = ''; };
  [...text].forEach((ch, i) => {
    if (!readings[i]) { plain += ch; return; }
    flush();
    host.appendChild(unit(ch, readings[i]));
  });
  flush();
}

// breakAt：在原文的第幾個字後面換行（一列四句分成兩行，js/book.js 的 rowBreak）；-1 是不換行。
// 換行只是多一個 <br>，不增刪任何字。
// phrases：每一句（到標點為止）包成一個 <span class="phrase">，句子裡面不斷行（css/style.css）。
// 一行放不下兩句時，就整句換到下一行，不會只掉一個字下去。
// 回傳 { node, note, setReadings }：
//   node 放原文，note 是這一段共用的註解框（一次只開一個詞），
//   setReadings(讀音陣列, 'zhuyin' 或 'pinyin') 加上標音、setReadings(null) 拿掉。
//   noteText(詞條) 是註解要顯示的文字，預設就是資料裡的 note。讀音陣列和 raw 一樣長，一個字一格（js/zhuyin.js 的 annotate）
export function rawWithTerms(raw, termKeys, glossary, { breakAt = -1, phrases = false, noteText = (entry) => entry.note } = {}) {
  const node = el('span', 'raw');
  const note = el('div', 'gloss-note');
  note.hidden = true;
  note.setAttribute('role', 'note');
  let open = null;

  const close = () => {
    if (open) open.setAttribute('aria-expanded', 'false');
    open = null;
    note.hidden = true;
  };

  // 原文切成一片一片：難詞（term 是它的 <span>）和難詞之間的文字。
  // 開關注音時只重填每一片的字；難詞的 <span> 一直是同一個，掛在上面的事件和展開狀態都不受影響
  const pieces = [];
  let pos = 0;
  for (const r of locate(raw, termKeys || [], glossary)) {
    if (r.start > pos) pieces.push({ text: raw.slice(pos, r.start), term: null });
    // 用 <span role="button"> 而不是 <button>：按鈕是不能斷行的一整塊，
    // 像「阿耨多羅三藐三菩提」這種長詞會把手機上的一行撐壞；span 可以照常斷行、選取、複製。
    const term = el('span', 'term');
    term.setAttribute('role', 'button');
    term.setAttribute('tabindex', '0');
    term.setAttribute('aria-expanded', 'false');
    const toggle = (e) => {
      e.stopPropagation(); // 不要順便觸發整列的點擊（種下那一顆種子）
      if (open === term) { close(); return; }
      close();
      note.textContent = '';
      note.appendChild(el('strong', null, r.entry.term));
      note.appendChild(document.createTextNode(`　${noteText(r.entry)}`));
      note.hidden = false;
      term.setAttribute('aria-expanded', 'true');
      open = term;
    };
    term.addEventListener('click', toggle);
    // span 沒有按鈕內建的鍵盤行為，自己補 Enter 和空白鍵
    term.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); // 空白鍵預設會捲動頁面
      toggle(e);
    });
    pieces.push({ text: raw.slice(r.start, r.end), term });
    pos = r.end;
  }
  if (pos < raw.length) pieces.push({ text: raw.slice(pos), term: null });

  // 換行的位置：把跨過那個位置的文字片切成兩片，中間放一個換行。
  // 難詞不會跨行（換行的地方是標點的後面）；萬一跨了就不換行，寧可擠一點也不要把一個詞拆開
  if (breakAt > 0 && breakAt < raw.length) {
    let at = 0;
    for (let i = 0; i < pieces.length; i += 1) {
      const piece = pieces[i];
      const end = at + piece.text.length;
      if (breakAt === at) { pieces.splice(i, 0, { br: true, text: '' }); break; }
      if (breakAt > at && breakAt < end) {
        if (piece.term) break;
        pieces.splice(i, 1, { text: piece.text.slice(0, breakAt - at), term: null }, { br: true, text: '' }, { text: piece.text.slice(breakAt - at), term: null });
        break;
      }
      at = end;
    }
  }

  // 難詞不會跨過標點（難詞裡的標點不切，整個留在同一句）
  const parts = !phrases ? pieces : pieces.flatMap((piece) => (piece.br || piece.term ? [piece]
    : piece.text.match(/[^，；：。？！]*[，；：。？！]|[^，；：。？！]+/g).map((text) => ({ text, term: null }))));

  function setReadings(readings, kind = 'zhuyin') {
    node.textContent = '';
    let at = 0; // 這一片的第一個字是 raw 的第幾個字
    let line = phrases ? null : node; // 目前這一句的 <span>；沒有分句就直接放在 node 裡
    for (const piece of parts) {
      if (piece.br) { node.appendChild(el('br', 'row-break')); continue; }
      if (!line) line = node.appendChild(el('span', 'phrase'));
      const size = [...piece.text].length;
      const host = piece.term || line;
      if (piece.term) { piece.term.textContent = ''; line.appendChild(piece.term); }
      fill(host, piece.text, readings ? readings.slice(at, at + size) : null, UNITS[kind]);
      at += size;
      if (phrases && PHRASE_END.test(piece.text)) line = null;
    }
  }
  setReadings(null);

  return { node, note, setReadings };
}
