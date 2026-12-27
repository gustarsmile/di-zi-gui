import { el, button, append, artFigure } from './dom.js';
import { BOOK_TITLE, BOOK_URL, TOTAL_LAMPS, SOURCE, COVER_ALT } from '../config.js';
import { plotCount } from '../book.js';
import { parseRoute, toHash } from '../router.js';
import { partLabel } from './chapterView.js';

// 「繼續閱讀」按鈕上的文字：第一篇 入則孝（二）／古今對照
function lastLabel(ctx, route) {
  const r = parseRoute(toHash(route), ctx.book.chapters.length);
  if (r.name === 'ch') return `${partLabel(ctx.book.chapters[r.no - 1].part)} ${ctx.routeTitle(route)}`;
  return ctx.routeTitle(route);
}

export function renderCover(root, ctx) {
  const { store, go, book } = ctx;
  const page = el('section', 'page cover');
  page.appendChild(artFigure('cover.webp', COVER_ALT, 'cover-art'));

  const body = el('div', 'cover-body');
  append(
    body,
    el('p', 'cover-kicker', '親子共讀・互動電子書'),
    el('h1', null, BOOK_TITLE),
    el('p', 'cover-by', SOURCE.byline),
    el('p', 'cover-intro', `「首孝弟，次謹信。」全文 ${SOURCE.chars.toLocaleString('en-US')} 個字，三個字一句。這裡有原文、白話、註解、注音和朗讀，每一頁一幅圖，大人可以陪著孩子一頁一頁讀，走完 ${TOTAL_LAMPS} 步。`),
  );

  const actions = el('div', 'cover-actions');
  const last = ctx.resume();
  if (last != null) {
    actions.appendChild(button(`繼續閱讀：${lastLabel(ctx, last)}`, 'btn primary', () => go(last), 'continue'));
    actions.appendChild(button('從頭開始', 'btn', () => go('ch/1'), 'start'));
  } else {
    actions.appendChild(button('開始閱讀', 'btn primary', () => go('ch/1'), 'start'));
  }
  // 原本的小遊戲（經典接龍、白話解碼）收在書裡，封面一鍵直達
  actions.appendChild(button('考考你：接龍・解碼', 'btn', () => { ctx.quiz.parts = null; go('quiz'); }, 'quiz'));
  body.appendChild(actions);

  const lit = store.totalLit();
  const plots = store.plotsDone(book.chapters);
  // 走過任何一步，或開過任何一格，都算開始讀了
  if (lit > 0 || plots > 0) body.appendChild(el('p', 'cover-progress', `腳印 ${lit}／${TOTAL_LAMPS}　已開 ${plots}／${plotCount(book.chapters)} 格`));

  // 嵌在文章裡讀：畫面小，而且 iPhone 的 Safari 關掉之後，嵌入頁面裡存的進度就沒了
  if (ctx.embedded) {
    const note = el('p', 'embed-note', '你正在文章裡閱讀。');
    const a = el('a', null, '在新分頁開啟整本書');
    a.href = BOOK_URL;
    a.target = '_blank';
    a.rel = 'noopener';
    append(note, a, document.createTextNode('，畫面比較大，進度也保存得比較久。'));
    body.appendChild(note);
  }

  const links = el('nav', 'cover-links');
  links.setAttribute('aria-label', '其他頁面');
  append(
    links,
    button('目錄', 'link', () => go('toc')),
    button('每日三問', 'link', () => go('daily')),
    button('關於本書', 'link', () => go('about')),
  );
  body.appendChild(links);
  body.appendChild(el('p', 'cover-note', '白話和註解僅供參考，義理請以原文為準。')); // 完整的說明在「關於本書」最前面

  page.appendChild(body);
  root.appendChild(page);
}
