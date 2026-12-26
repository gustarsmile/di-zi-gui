import { el, button, append, artFigure, cnNumber } from './dom.js';
import { rawWithTerms } from './gloss.js';
import { lampList, partChapters, chapterTitle, chapterRaw, splitSentences, rowPlain, rowBreak } from '../book.js';
import { PARTS } from '../config.js';
import { annotateForDisplay } from '../zhuyin.js';
import { annotatePinyin, noteWithPinyin } from '../pinyin.js';

// 「全書八篇」一覽：怎麼分組、每一篇一句話（tocView.js 的小標和這裡的分組一致）
export const OVERVIEW_GROUPS = [
  ['開頭', [1]],
  ['在家裡', [2, 3]],
  ['管好自己', [4, 5]],
  ['對待別人', [6, 7]],
  ['讀書學習', [8]],
];
const PART_GIST = [
  '全篇的大綱',
  '怎麼對待爸媽',
  '兄弟姊妹和長輩',
  '把每天的小事做好',
  '說話誠實，有錯就改',
  '怎麼對待每一個人',
  '親近品德好的人',
  '讀書的方法與態度',
];

// 腳印清單上方的提示
const LIST_HINT = '點一下，看白話，往前走一步。';
// 經文後面兩段的標題（腳印走完時的訊息也會提到）
const OVERVIEW_TITLE = '全書八篇';
const SCENARIO_TITLE = '生活裡的這一頁';

// 這一頁屬於第幾篇：總敘是「開篇」，其餘是第一篇到第七篇
export function partLabel(part) {
  return part === 1 ? '開篇' : `第${cnNumber(part - 1)}篇`;
}

// 整列都可以點，但這兩種情況不算「點這一列」：
// 點在已經展開的白話或註解上（人家在讀）、或是正在拖曳選取文字（想複製原文）
function isReading(e) {
  if (e.target?.closest?.('.plain, .gloss-note')) return true;
  return String(globalThis.getSelection?.() ?? '') !== '';
}

// 註解裡寫了「讀作ㄊㄧˋ」的，後面補上拼音
const noteReader = (ctx) => (entry) => noteWithPinyin(entry.note, ctx.pinyin, entry.term);

// 一段原文＋註解框＋白話（這本書目前每一頁都是腳印清單，沒有用到；保留和同系列一樣的寫法）。
// raws 收集這一頁每一筆原文（開關注音時要一筆一筆重畫）
function passageBlock(block, glossary, plainNodes, raws, noteText) {
  const box = el('div', 'passage');
  const { node, note, setReadings } = rawWithTerms(block.raw, block.terms, glossary, { noteText });
  raws.push({ raw: block.raw, setReadings });
  const plain = el('p', 'plain', block.plain);
  plainNodes.push(plain);
  append(box, append(el('p', 'raw-line'), node), note, plain);
  return box;
}

// 腳印清單：一列是四句十二個字（排成兩行，像課本那樣），點了才走一步、才顯示白話。
// 程式裡的名字沿用《太上感應篇》那本的「燈」（lamps、lit）
function lampsBlock(block, ch, ctx, raws) {
  const { store, book } = ctx;
  const total = block.items.length;
  const box = el('div', `lamps tone-${block.tone}`);

  const count = el('span', 'lamp-count');
  const head = el('div', 'list-head');
  append(head, el('span', 'list-name', block.name), el('span', 'list-note', block.nameNote), count);
  box.appendChild(head);
  box.appendChild(el('p', 'hint', LIST_HINT));

  // 只告訴他往下還有什麼，不放連結：這時候人還在讀，被帶到「一步一腳印」就中斷了
  const rest = ch.kind === 'intro' ? `「${OVERVIEW_TITLE}」和「${SCENARIO_TITLE}」` : `「${SCENARIO_TITLE}」`;
  const done = el('p', 'lamps-done', `〈${chapterTitle(ch)}〉走完了。往下還有${rest}。`);

  const refresh = () => {
    count.textContent = `已走 ${store.litCount(ch.id)}／${total} 步`;
    done.hidden = !store.isChapterComplete(ch);
  };

  // 清單長的時候可以分成幾組，各有小標；每一組是一個 <ol>
  let group = null;
  let list = null;
  block.items.forEach((item, i) => {
    if (!list || (item.group && item.group !== group)) {
      if (item.group) {
        group = item.group;
        box.appendChild(el('h3', 'lamp-group', group));
      }
      list = el('ol', 'lamp-list');
      box.appendChild(list);
    }
    const row = el('li', 'lamp-row');
    const lamp = el('button', 'lamp');
    lamp.type = 'button';
    lamp.setAttribute('aria-label', `第 ${i + 1} 步`);
    const { node, note, setReadings } = rawWithTerms(item.raw, item.terms, book.glossary, { breakAt: rowBreak(item.raw), noteText: noteReader(ctx) });
    raws.push({ raw: item.raw, setReadings });
    const plain = el('div', 'plain');
    plain.appendChild(el('p', null, rowPlain(item)));
    if (item.note) plain.appendChild(el('p', 'collation', item.note));

    const show = (lit) => {
      lamp.classList.toggle('lit', lit);
      lamp.setAttribute('aria-pressed', String(lit));
      row.classList.toggle('lit', lit);
      plain.hidden = !lit;
    };
    show(store.isLit(ch.id, i));

    const light = () => {
      const fresh = store.lightLamp(ch.id, i);
      // 不管是不是「新」走的都讓畫面亮起來：這一步可能已經在另一個分頁點過了
      show(true);
      if (fresh) lamp.classList.add('pop');
      refresh();
      ctx.refreshTopbar();
    };
    // 直接按腳印是明確的操作；點整列（手機上腳印比較小）則要排除正在讀字、選字的情況。
    // 點難詞時 gloss 會擋下來，不會誤點
    lamp.addEventListener('click', (e) => { e.stopPropagation(); light(); });
    row.addEventListener('click', (e) => { if (!isReading(e)) light(); });

    append(row, lamp, append(el('div', 'lamp-body'), append(el('p', 'raw-line'), node), note, plain));
    list.appendChild(row);
  });

  refresh();
  box.appendChild(done);
  return box;
}

function scenarioSection(ch, ctx) {
  const { store } = ctx;
  const sec = el('section', 'scenario');
  append(sec, el('h2', null, SCENARIO_TITLE), el('p', 'prompt', ch.scenario.prompt));
  const reply = el('p', 'reply');
  reply.hidden = true;
  reply.setAttribute('aria-live', 'polite');

  const options = el('div', 'options');
  const buttons = ch.scenario.options.map((opt, i) => button(opt.text, 'option', () => {
    store.setScenario(ch.id, i);
    choose(i);
  }));
  function choose(i) {
    buttons.forEach((b, k) => {
      b.classList.toggle('chosen', k === i);
      b.setAttribute('aria-pressed', String(k === i));
    });
    reply.textContent = ch.scenario.options[i].reply;
    reply.hidden = false;
  }
  buttons.forEach((b) => { b.setAttribute('aria-pressed', 'false'); options.appendChild(b); });
  append(sec, options, reply, el('p', 'hint', '沒有標準答案，也不計分。大人和孩子可以各選一個，聊聊為什麼。'));

  const saved = store.getScenario(ch.id);
  if (saved !== null && saved < buttons.length) choose(saved);
  return sec;
}

// 一篇的進度：走了幾步／共幾步
function partProgress(ctx, part) {
  const { book, store } = ctx;
  const list = partChapters(book.chapters, part);
  const total = list.reduce((n, c) => n + (lampList(c)?.items.length ?? 0), 0);
  const done = store.isPartComplete(book.chapters, part);
  if (total > 0) return { text: `${list.reduce((n, c) => n + store.litCount(c.id), 0)}／${total}`, done };
  return { text: done ? '已讀' : '未讀', done };
}

// 第一頁：全書八篇一覽，點了跳到那一篇的第一頁
function overviewSection(ctx) {
  const { book, go } = ctx;
  const sec = el('section', 'overview');
  sec.appendChild(el('h2', null, OVERVIEW_TITLE));
  for (const [title, parts] of OVERVIEW_GROUPS) {
    sec.appendChild(el('h3', 'overview-group', title));
    const wrap = el('div', 'overview-chips');
    for (const part of parts) {
      const first = partChapters(book.chapters, part)[0];
      const chip = button(null, 'overview-chip', () => go(`ch/${first.no}`));
      const progress = partProgress(ctx, part);
      append(
        chip,
        el('span', 'chip-name', PARTS[part - 1]),
        el('span', 'chip-sub', PART_GIST[part - 1]),
        el('span', `chip-progress${progress.done ? ' done' : ''}`, progress.text),
      );
      wrap.appendChild(chip);
    }
    sec.appendChild(wrap);
  }
  return sec;
}

// 一篇的最後一頁：請讀者去「考考你」，先替他選好這一篇
function quizSection(ch, ctx) {
  const sec = el('section', 'cta quiz-cta');
  append(
    sec,
    el('p', null, `〈${ch.title}〉讀到這裡。記得多少？來玩接龍和解碼。`),
    button(`考考你：${ch.title}`, 'btn', () => {
      ctx.quiz.parts = [ch.part];
      ctx.go('quiz');
    }, 'quiz'),
  );
  return sec;
}

function speakButton(ch, ctx) {
  const { speech } = ctx;
  if (!speech.supported) return null;
  const b = button('朗讀', 'btn small btn-speak');
  b.setAttribute('aria-pressed', 'false');
  const idle = () => { b.textContent = '朗讀'; b.setAttribute('aria-pressed', 'false'); };
  b.addEventListener('click', () => {
    if (speech.isSpeaking()) { speech.stop(); return; } // stop 會觸發 onEnd → idle
    // Chrome 的語音清單載入後才知道有沒有中文語音；確定沒有就直說，不要讓人按了沒反應
    if (speech.voicesLoaded() && !speech.hasVoice()) {
      b.textContent = '這個裝置沒有中文語音';
      b.disabled = true;
      return;
    }
    b.textContent = '停止朗讀';
    b.setAttribute('aria-pressed', 'true');
    speech.speak(splitSentences(chapterRaw(ch)), { onEnd: idle });
  });
  return b;
}

// 「標音」：關／注音／拼音，三選一。只有原文加標音，白話、註解都不加。狀態記在偏好裡，換頁、重開都記得。
// 沒有注音資料就沒有這一組；沒有拼音資料就只有「關」和「注音」
const MARK_LABELS = { off: '關', zhuyin: '注音', pinyin: '拼音' };
function marksToggle(ctx, section, raws) {
  const { zhuyin, pinyin, prefs } = ctx;
  if (!zhuyin) return null;
  const readers = { zhuyin: (raw) => annotateForDisplay(raw, zhuyin) };
  if (pinyin) readers.pinyin = (raw) => annotatePinyin(raw, zhuyin, pinyin);
  let shown = 'off';
  const group = el('div', 'marks');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', '標音');
  group.appendChild(el('span', 'marks-label', '標音'));
  const buttons = ['off', ...Object.keys(readers)].map((marks) => {
    // 再按一次正在用的那一種，也是關掉
    const b = button(MARK_LABELS[marks], 'marks-btn', () => {
      prefs.setMarks(marks === shown ? 'off' : marks);
      show(prefs.getMarks());
    }, `marks-${marks}`);
    group.appendChild(b);
    return [marks, b];
  });
  function show(wanted) {
    const marks = readers[wanted] ? wanted : 'off';
    for (const [m, b] of buttons) b.setAttribute('aria-pressed', String(m === marks));
    // 開標音時字放大、行距拉開（css/style.css）
    section.classList.toggle('marks-on', marks !== 'off');
    section.classList.toggle('zhuyin-on', marks === 'zhuyin');
    section.classList.toggle('pinyin-on', marks === 'pinyin');
    if (marks !== shown) for (const r of raws) r.setReadings(readers[marks] ? readers[marks](r.raw) : null, marks);
    shown = marks;
  }
  // 開著標音時複製原文：標音是絕對定位的區塊，瀏覽器把選取的字轉成文字時，會在每個字後面多塞一個換行。
  // 複製的那一刻先把注音藏起來（.zhuyin-copy）再取文字，貼出去的就和沒開注音時一樣。同步做完，畫面不會閃
  section.addEventListener('copy', (e) => {
    if (shown === 'off' || !e.clipboardData) return;
    section.classList.add('zhuyin-copy');
    const text = String(globalThis.getSelection?.() ?? '');
    section.classList.remove('zhuyin-copy');
    if (!text) return;
    e.clipboardData.setData('text/plain', text);
    e.preventDefault();
  });
  show(prefs.getMarks());
  return group;
}

export function renderChapter(root, ctx, no) {
  const { book, go } = ctx;
  const ch = book.chapters[no - 1];
  const route = `ch/${no}`;
  const page = el('article', `page chapter kind-${ch.kind}`);
  const siblings = partChapters(book.chapters, ch.part);
  const lastOfPart = siblings[siblings.length - 1] === ch;

  // 左欄（寬螢幕）：篇名、插圖、導讀
  const side = el('div', 'ch-side');
  const header = el('header', 'ch-head');
  append(header, el('p', 'ch-kicker', partLabel(ch.part)), el('h1', null, chapterTitle(ch)), el('p', 'ch-sub', ch.subtitle));
  append(side, header, artFigure(ch.art, ch.alt), el('p', 'lead', noteWithPinyin(ch.lead, ctx.pinyin)));

  // 右欄：原文與互動
  const main = el('div', 'ch-main');
  const text = el('section', 'sutra');
  const plainNodes = [];
  const raws = [];
  const blocks = ch.blocks.map((block) => (block.type === 'passage'
    ? passageBlock(block, book.glossary, plainNodes, raws, noteReader(ctx))
    : lampsBlock(block, ch, ctx, raws)));

  const tools = el('div', 'sec-tools');
  let toggle = null;
  // 這一頁有「段落」才需要白話開關（只有腳印清單的頁，白話是點了才出現）
  if (plainNodes.length) {
    toggle = button('白話：開', 'btn small', () => {
      const hide = !plainNodes[0].hidden;
      plainNodes.forEach((p) => { p.hidden = hide; });
      toggle.textContent = hide ? '白話：關' : '白話：開';
      toggle.setAttribute('aria-pressed', String(!hide));
    }, 'toggle-plain');
    toggle.setAttribute('aria-pressed', 'true');
  }
  append(tools, speakButton(ch, ctx), marksToggle(ctx, text, raws), toggle);
  append(text, append(el('div', 'sec-head'), el('h2', null, '原文'), tools), ...blocks);
  main.appendChild(text);

  if (ch.kind === 'intro') main.appendChild(overviewSection(ctx));
  if (ch.scenario) main.appendChild(scenarioSection(ch, ctx));
  if (lastOfPart) main.appendChild(quizSection(ch, ctx));
  if (ch.kind === 'end') {
    const cta = el('section', 'cta');
    append(
      cta,
      el('p', null, '全文到這裡結束。你走過的每一步，都留在「一步一腳印」裡。'),
      button('去看「一步一腳印」', 'btn primary', () => go('land')),
    );
    main.appendChild(cta);
  }
  if (ch.takeaway) main.appendChild(el('blockquote', 'takeaway', ch.takeaway));

  // 翻頁
  const nav = el('nav', 'pager');
  nav.setAttribute('aria-label', '翻頁');
  const prev = ctx.prev(route);
  const next = ctx.next(route);
  append(
    nav,
    button(`‹ ${prev === '' ? '封面' : ctx.routeTitle(prev)}`, 'btn pager-prev', () => go(prev), 'prev'),
    next ? button(`${ctx.routeTitle(next)} ›`, 'btn primary pager-next', () => go(next), 'next') : null,
  );
  main.appendChild(nav);

  append(page, side, main);
  root.appendChild(page);
}
