import { el, button, append } from './dom.js';
import { lampList, plotCount, chapterTitle, partChapters } from '../book.js';
import { MATCH_AFTER } from '../config.js';
import { OVERVIEW_GROUPS } from './chapterView.js';

// 目錄分段：哪一篇開始要放小標（和第一頁「全書八篇」的分組一致）
const SECTION_AT = Object.fromEntries(OVERVIEW_GROUPS.map(([title, parts]) => [parts[0], title]));

export function renderToc(root, ctx) {
  const { book, store, go } = ctx;
  const page = el('section', 'page toc');
  page.appendChild(el('h1', null, '目錄'));

  const list = el('div', 'toc-list');
  for (const ch of book.chapters) {
    // 小標只放在每一組第一篇的第一頁前面
    const firstOfPart = partChapters(book.chapters, ch.part)[0] === ch;
    if (firstOfPart && SECTION_AT[ch.part]) list.appendChild(el('h2', 'toc-section', SECTION_AT[ch.part]));
    const row = button(null, 'toc-row toc-chapter', () => go(`ch/${ch.no}`));
    const lamps = lampList(ch);
    append(
      row,
      el('span', 'toc-no', String(ch.no)),
      append(el('span', 'toc-text'), el('span', 'toc-title', chapterTitle(ch)), el('span', 'toc-sub', ch.subtitle)),
    );
    if (lamps) {
      const done = store.isChapterComplete(ch);
      row.appendChild(el('span', `toc-mark${done ? ' done' : ''}`, `${store.litCount(ch.id)}／${lamps.items.length}`));
    } else if (store.isSeen(ch.id)) {
      row.appendChild(el('span', 'toc-mark done', '已讀'));
    }
    list.appendChild(row);
    if (ch.no === MATCH_AFTER) {
      const m = button(null, 'toc-row toc-extra', () => go('match'));
      append(m, el('span', 'toc-no', '◇'), append(el('span', 'toc-text'), el('span', 'toc-title', '古今對照'), el('span', 'toc-sub', '帽子、門簾、馬和車，換成今天是什麼')));
      if (store.isMatchDone()) m.appendChild(el('span', 'toc-mark done', '完成'));
      list.appendChild(m);
    }
  }

  list.appendChild(el('h2', 'toc-section', '其他'));
  const quiz = store.quizStats();
  const extras = [
    ['land', '一步一腳印', `已開 ${store.plotsDone(book.chapters)}／${plotCount(book.chapters)} 格`],
    ['quiz', '考考你', quiz.right > 0 ? `經典接龍、白話解碼　累計答對 ${quiz.right} 題` : '經典接龍、白話解碼，看看記得多少'],
    ['daily', '每日三問', '對家人、對自己、對別人，每天一分鐘'],
    ['about', '關於本書', '作者、底本、注音與流通'],
  ];
  for (const [route, title, sub] of extras) {
    const row = button(null, 'toc-row toc-extra', () => {
      if (route === 'quiz') ctx.quiz.parts = null;
      go(route);
    });
    append(row, el('span', 'toc-no', '◇'), append(el('span', 'toc-text'), el('span', 'toc-title', title), el('span', 'toc-sub', sub)));
    list.appendChild(row);
  }

  page.appendChild(list);
  root.appendChild(page);
}
