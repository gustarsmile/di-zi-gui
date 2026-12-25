import { el, button, append, artFigure } from './dom.js';
import { PARTS, TOTAL_LAMPS, LAND_ART, LAND_ALT } from '../config.js';
import { partChapters, partCount, lampList, prevRoute } from '../book.js';

// 一步一腳印：一幅畫被九格石板蓋住（3 列 × 3 欄），走完一篇就開一格。
// 九格＝八篇各一格，加上「古今對照」；順序就是翻頁的順序。
// 一篇要把每一頁的腳印都走完；「古今對照」要配對完成。
// 這是全書的結尾，中途不會把讀者帶過來；自己從頂列或目錄過來看進度的，要回得去。
export function landPlots(ctx) {
  const { book, store } = ctx;
  const done = store.completedParts(book.chapters);
  const plots = [];
  for (let part = 1; part <= partCount(book.chapters); part += 1) {
    const list = partChapters(book.chapters, part);
    // 點還沒開的格子：去這一篇裡第一個還沒走完的頁
    const todo = list.find((c) => !store.isChapterComplete(c)) || list[0];
    plots.push({ name: PARTS[part - 1], clear: done.includes(part), route: `ch/${todo.no}` });
  }
  plots.push({ name: '古今對照', clear: store.isMatchDone(), route: 'match' });
  return plots;
}

export function renderLand(root, ctx) {
  const { book, store, go } = ctx;
  const plots = landPlots(ctx);
  const opened = plots.filter((p) => p.clear).length;

  // 讀到一半過來的人，最上面就有回去的按鈕。照順序讀完過來的不用（頁尾有上一頁）
  const back = ctx.resume();
  const midway = back != null && back !== prevRoute(book.chapters, 'land');
  const page = el('section', 'page land');
  append(
    page,
    midway ? button(`‹ 回到「${ctx.routeTitle(back)}」`, 'btn primary land-back', () => go(back), 'back') : null,
    el('p', 'ch-kicker', '你的進度'),
    el('h1', null, '一步一腳印'),
  );

  const allClear = opened === plots.length;
  let frame;
  if (allClear) {
    // 九格都開了：整幅畫可以點開放大
    frame = artFigure(LAND_ART, LAND_ALT, 'land-frame');
  } else {
    // 還有沒開的格子：圖上蓋一層 3×3 的石板，開了的那一格透明。這時不能放大（放大就看光了）
    frame = artFigure(LAND_ART, '被九格石板蓋住的一幅畫，走完一篇就開一格', 'land-frame', { zoom: false });
    const grid = el('div', 'land-grid');
    for (const plot of plots) {
      const tile = button(plot.clear ? null : plot.name, `land-tile ${plot.clear ? 'clear' : 'soil'}`, () => go(plot.route));
      tile.setAttribute('aria-label', plot.clear ? `${plot.name}：已經打開` : `${plot.name}：還沒開，前往這一篇`);
      if (plot.clear) tile.disabled = true;
      grid.appendChild(tile);
    }
    frame.appendChild(grid);
  }
  page.appendChild(frame);

  page.appendChild(el('p', 'land-count', `已開 ${opened}／${plots.length} 格　腳印 ${store.totalLit()}／${TOTAL_LAMPS}`));

  const complete = el('div', 'land-complete');
  complete.hidden = !allClear;
  // 全文的最後一列：勿自暴，勿自棄；聖與賢，可馴致。
  const lastList = lampList(book.chapters[book.chapters.length - 1]);
  const last = lastList.items[lastList.items.length - 1];
  append(
    complete,
    el('p', 'raw-line', last.raw),
    el('p', 'plain', last.says.join('')),
    el('p', 'land-thanks', '九格都開了。這條路不是讀完就走到的：「馴致」是一步一步、慢慢做到。明天叫你的時候先應一聲，就是下一步。'),
  );
  page.appendChild(complete);
  if (complete.hidden) page.appendChild(el('p', 'hint', '把一篇的腳印全部走完，那一格就會打開；「古今對照」配對完成也開一格。點還沒開的格子，可以前往那一篇。'));

  const actions = el('div', 'land-actions');
  append(
    actions,
    button('每日三問', 'btn primary', () => go('daily')),
    button('考考你', 'btn', () => { ctx.quiz.parts = null; go('quiz'); }),
    button('目錄', 'btn', () => go('toc')),
  );
  page.appendChild(actions);

  const nav = el('nav', 'pager');
  nav.setAttribute('aria-label', '翻頁');
  nav.appendChild(button(`‹ ${ctx.routeTitle(ctx.prev('land'))}`, 'btn pager-prev', () => go(ctx.prev('land')), 'prev'));
  page.appendChild(nav);

  root.appendChild(page);
}
