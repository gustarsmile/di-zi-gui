import { el, button, append } from './dom.js';
import { PARTS } from '../config.js';
import { buildQuiz } from '../book.js';

// 考考你：舊版弟子規小遊戲的兩個玩法，收在書裡。
//   經典接龍（chain）：看上一句，接下一句
//   白話解碼（decode）：看白話，找出原文
// 一回合五題（一篇不滿五組時有幾題出幾題），不計時；答完告訴你對不對，並顯示那一列的原文（四句）、這一組的白話和那一列的補充說明。
// 畫面有三個階段：選玩法和範圍 → 作答 → 結果。都在同一個路由裡，不留瀏覽歷程。
const MODES = [
  { id: 'chain', name: '經典接龍', sub: '看上一句，接下一句' },
  { id: 'decode', name: '白話解碼', sub: '看白話，找出原文' },
];

function resultWord(right, total) {
  if (right === total) return '全部答對！這幾句已經在你心裡了。';
  if (right >= Math.ceil(total * 0.6)) return '答對一大半了。錯的那幾題，回書裡再讀一次就記得了。';
  return '沒關係，這些句子多讀幾次就熟了。回書裡走一遍，再來試試看。';
}

// rng 可以從 ctx 注入（測試用固定的亂數）
export function renderQuiz(root, ctx) {
  const { book, store, go } = ctx;
  const rng = ctx.rng || Math.random;
  const page = el('section', 'page quiz');
  root.appendChild(page);

  // 要考哪幾篇：空的集合是全部
  const picked = new Set(Array.isArray(ctx.quiz?.parts) ? ctx.quiz.parts.filter((p) => Number.isInteger(p) && p >= 1 && p <= PARTS.length) : []);

  function clear() { page.textContent = ''; }

  function focusTitle() {
    const h1 = page.querySelector('h1');
    if (!h1) return;
    h1.setAttribute('tabindex', '-1');
    try { h1.focus({ preventScroll: true }); } catch { /* 舊瀏覽器 */ }
  }

  // ── 第一階段：選範圍、選玩法 ──
  function showMenu() {
    clear();
    // 從書裡讀到一半過來的，最上面就能回去：不想玩了、按錯了，不必先玩完一回合
    const back = ctx.resume();
    append(
      page,
      back != null ? button(`‹ 回到「${ctx.routeTitle(back)}」`, 'btn land-back', () => go(back), 'back') : null,
      el('p', 'ch-kicker', '小遊戲'),
      el('h1', null, '考考你'),
      el('p', 'lead', '讀過的句子記得多少？兩種玩法，一回合最多五題，不計時。答錯了也沒關係，會告訴你正確的句子和意思。'),
    );

    const stats = store.quizStats();
    if (stats.asked > 0) page.appendChild(el('p', 'quiz-stats', `已經玩了 ${stats.rounds} 回合，累計答對 ${stats.right} 題。`));

    page.appendChild(el('h2', null, '要考哪幾篇'));
    const scope = el('div', 'quiz-scope');
    const chips = [];
    const sync = () => {
      chips.forEach(({ b, part }) => {
        const on = part === 0 ? picked.size === 0 : picked.has(part);
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      ctx.quiz.parts = picked.size ? [...picked].sort((a, b) => a - b) : null;
    };
    const chip = (label, part) => {
      const b = button(label, 'quiz-chip', () => {
        if (part === 0) picked.clear();
        else if (picked.has(part)) picked.delete(part);
        else picked.add(part);
        if (picked.size === PARTS.length) picked.clear(); // 八篇都勾了，就是全部
        sync();
      });
      chips.push({ b, part });
      scope.appendChild(b);
    };
    chip('全部', 0);
    PARTS.forEach((name, i) => chip(name, i + 1));
    sync();
    page.appendChild(scope);

    page.appendChild(el('h2', null, '選一種玩法'));
    const modes = el('div', 'quiz-modes');
    for (const mode of MODES) {
      const b = button(null, 'quiz-mode', () => start(mode.id), `quiz-${mode.id}`);
      append(b, el('span', 'quiz-mode-name', mode.name), el('span', 'quiz-mode-sub', mode.sub));
      modes.appendChild(b);
    }
    page.appendChild(modes);

    const actions = el('div', 'land-actions');
    append(actions, button('目錄', 'btn', () => go('toc')), button('回封面', 'btn', () => go('')));
    page.appendChild(actions);
  }

  // ── 第二階段：作答 ──
  function start(modeId) {
    const mode = MODES.find((m) => m.id === modeId) || MODES[0];
    const questions = buildQuiz(book.chapters, mode.id, picked.size ? [...picked] : null, rng);
    if (!questions.length) { showMenu(); return; }
    let index = 0;
    let right = 0;

    function showQuestion() {
      clear();
      const q = questions[index];
      append(
        page,
        el('p', 'ch-kicker', mode.name),
        el('h1', null, `第 ${index + 1}／${questions.length} 題`),
        el('p', 'quiz-meta', `〈${PARTS[q.part - 1]}〉　答對 ${right} 題`),
      );

      const ask = el('div', 'quiz-ask');
      if (q.mode === 'decode') {
        append(ask, el('p', 'quiz-say', q.prompt), el('p', 'hint', '這句白話，說的是哪一句原文？'));
      } else {
        const line = el('p', 'quiz-lead raw-line');
        append(line, document.createTextNode(q.prompt), el('span', 'quiz-blank', '＿＿＿'), document.createTextNode(q.tail));
        append(ask, line, el('p', 'hint', '下一句是什麼？'));
      }
      page.appendChild(ask);

      const feedback = el('div', 'quiz-feedback');
      feedback.hidden = true;
      feedback.setAttribute('aria-live', 'polite');
      const next = button(index + 1 < questions.length ? '下一題' : '看結果', 'btn primary', () => {
        index += 1;
        if (index < questions.length) showQuestion();
        else showResult();
      }, 'quiz-next');
      next.hidden = true;

      const options = el('div', 'options quiz-options');
      const buttons = q.options.map((text) => button(text, 'option quiz-option', () => {
        const ok = text === q.answer;
        if (ok) right += 1;
        buttons.forEach((b) => {
          b.disabled = true;
          if (b.textContent === q.answer) b.classList.add('right');
        });
        const mine = buttons.find((b) => b.textContent === text);
        if (!ok) mine.classList.add('wrong');
        mine.setAttribute('aria-pressed', 'true');

        feedback.textContent = '';
        append(
          feedback,
          el('p', `quiz-verdict ${ok ? 'ok' : 'no'}`, ok ? '答對了！' : '不是這一句。'),
          el('p', 'raw-line', q.raw),
          el('p', 'plain', q.say),
          // 有時代背景的句子（挨打、嘗藥、晚睡…）單獨出現在題目裡時，說明也要跟著出現
          q.note ? el('p', 'collation', q.note) : null,
        );
        feedback.hidden = false;
        next.hidden = false;
        try { next.focus({ preventScroll: true }); } catch { /* 舊瀏覽器 */ }
      }));
      buttons.forEach((b) => { b.setAttribute('aria-pressed', 'false'); options.appendChild(b); });
      append(page, options, feedback, append(el('div', 'quiz-actions'), next));
      focusTitle();
    }

    function showResult() {
      store.addQuizRound(questions.length, right);
      clear();
      append(
        page,
        el('p', 'ch-kicker', mode.name),
        el('h1', null, '這一回合'),
        el('p', 'quiz-score', `答對 ${right}／${questions.length} 題`),
        el('p', 'lead', resultWord(right, questions.length)),
      );
      const stats = store.quizStats();
      page.appendChild(el('p', 'quiz-stats', `已經玩了 ${stats.rounds} 回合，累計答對 ${stats.right} 題。`));
      const actions = el('div', 'land-actions');
      append(
        actions,
        button('再玩一次', 'btn primary', () => start(mode.id), 'quiz-again'),
        button('換範圍或玩法', 'btn', () => showMenu(), 'quiz-menu'),
        button('回到書裡', 'btn', () => go(ctx.resume() ?? 'toc'), 'quiz-back'),
      );
      page.appendChild(actions);
      focusTitle();
    }

    showQuestion();
  }

  showMenu();
}
