import { el, button, append } from './dom.js';
import { SOURCE, GA_MEASUREMENT_ID, TOTAL_LAMPS, FEEDBACK_URL } from '../config.js';

function link(text, href) {
  const a = el('a', null, text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

function section(title, ...children) {
  return append(el('section', 'about-sec'), el('h2', null, title), ...children);
}

function linkList(items) {
  const ul = el('ul', 'about-links');
  for (const [text, href] of items) ul.appendChild(append(el('li'), link(text, href)));
  return ul;
}

export function renderAbout(root, ctx) {
  const { store, go } = ctx;
  const page = el('section', 'page about');
  append(page, el('p', 'ch-kicker', '版權頁'), el('h1', null, '關於本書'));

  const feedback = link('我要回饋', FEEDBACK_URL);
  feedback.className = 'btn primary about-feedback';
  page.appendChild(section(
    '發現錯誤，或有建議？',
    el('p', null, '哪裡講錯、哪裡不好操作、哪裡可以改善，都歡迎告訴我們。想匿名也可以。'),
    feedback,
  ));

  page.appendChild(section(
    '這是一篇什麼文字',
    el('p', null, '《弟子規》一般認為是清朝康熙年間，山西絳州的讀書人李毓秀寫給孩子的啟蒙讀物，原名《訓蒙文》；後來經賈存仁修訂，改名《弟子規》。全文三百六十句、一千零八十個字，三個字一句，唸起來像歌謠，容易背誦。'),
    el('p', null, '它的大綱取自《論語・學而》裡孔子的一段話：「弟子入則孝，出則弟，謹而信，汎愛眾，而親仁。行有餘力，則以學文。」全文就照這段話，分成總敘和七篇：入則孝、出則弟、謹、信、汎愛眾、親仁、餘力學文。'),
  ));

  page.appendChild(section(
    '原文',
    el('p', null, `本書的原文共 ${SOURCE.chars.toLocaleString('en-US')} 字，以維基文庫所收的《弟子規》對校。全書測試會把書裡所有原文串起來，和底本逐字比對。新式標點是本書加的；長的幾篇分成兩三頁，也是本書為了閱讀方便分的。`),
    el('p', null, '和維基文庫的本子相比，只有兩個字的寫法不同：「冬則溫」的「溫」（維基文庫作異體的「温」）、「倘掩飾」的「掩」（維基文庫作「揜」，並註明又作「掩」）。'),
    el('p', null, '這篇文字流傳的本子用字略有出入，常見的還有：「孝弟」又作「孝悌」，「汎愛眾」又作「泛愛眾」，「便溺回」又作「便尿回」，「當自礪」又作「當自勵」，「仁者希」又作「仁者稀」，「有缺壞」又作「有缺損」，「奸巧語」又作「刻薄語」；「後有急，借不難」兩句，有的本子作「人借物，有勿慳」。前面幾處只是用字不同，意思相近；最後一處意思不一樣，書裡在那一列另外說明。'),
    linkList([
      ['維基文庫《弟子規》', SOURCE.baseUrl],
    ]),
  ));

  page.appendChild(section(
    '白話、註解與情境題',
    el('p', null, '白話、難詞註解、導讀和生活情境題，由蔬米 OMILKYWAY 編寫（有 AI 協助），不是轉載任何一家的譯本。目的是讓大人和孩子一起把原文讀懂，難免有不夠精確的地方；義理請以原文和歷代的講解為準。'),
    el('p', null, '《弟子規》有不少句子是從古書化用來的，書裡在句子旁邊標了出處，例如《禮記》的〈曲禮〉〈內則〉、《論語》《孟子》《中庸》，還有朱熹的《童蒙須知》和讀書方法。'),
    el('p', null, '這篇文字寫在三百年前，有些句子帶著當時的生活和禮制，例如作揖跪拜、下馬下車、嘗湯藥、守喪三年、家裡的僕人。本書照原文翻譯，並在旁邊用一句話說明背景，或是換成今天的例子。'),
    el('p', null, '情境題沒有標準答案，也不計分。三個選項都是孩子真的會有的想法，回饋裡沒有責備；大人和孩子可以各選一個，聊聊為什麼。'),
  ));

  page.appendChild(section(
    '注音、拼音、插圖與朗讀',
    el('p', null, '注音依教育部《國語辭典簡編本》和《重編國語辭典修訂本》，「一」「不」照課本標變調；破音字依文意判斷。有些字在這篇文字裡讀的不是最常見的那個音，例如「孝弟」的「弟」讀ㄊㄧˋ（tì）、「勿見能」的「見」讀ㄒㄧㄢˋ（xiàn），註解裡都有說明。'),
    el('p', null, '漢語拼音給習慣拼音的讀者用，讀音以注音為準，兩岸只有聲調不同的字也照注音的聲調，例如「惜」注音是ㄒㄧˊ、拼音是 xí（大陸讀 xī）；聲母或韻母不同的字才用大陸的讀音，例如「凊」注音是ㄐㄧㄥˋ、拼音是 qìng。拼音標的是本調，「一」「不」不標變調。'),
    el('p', null, '插圖是 AI 生成的示意圖，畫的是各頁的意象，不是歷史考據。'),
    el('p', null, '朗讀使用你的瀏覽器內建的語音，聲音和讀音依裝置而不同；有些字的讀音可能和書裡標的不一樣，請以書裡的標音為準。'),
  ));

  page.appendChild(section(
    '流通',
    el('p', null, '本書免費、非營利，沒有廣告。歡迎分享網址。原文屬於公有領域；白話、註解、插圖與程式由蔬米 OMILKYWAY 製作，歡迎非營利流通，請註明出處。'),
    append(el('p'), el('span', null, '製作：'), link('蔬米 OMILKYWAY', 'https://omilkyway.org/')),
  ));

  const reset = button('清除閱讀進度', 'btn danger', () => {
    if (reset.dataset.armed !== 'yes') {
      reset.dataset.armed = 'yes';
      reset.textContent = '再按一次，確定清除';
      return;
    }
    store.reset();
    reset.dataset.armed = '';
    reset.textContent = '已清除';
    reset.disabled = true;
    ctx.refreshTopbar();
  }, 'reset');
  page.appendChild(section(
    '你的紀錄',
    el('p', null, `閱讀進度、走過的腳印（全書 ${TOTAL_LAMPS} 步）、「考考你」的累計和「每日三問」的紀錄，只存在這台裝置的瀏覽器裡，不會上傳到任何地方。換裝置或清除瀏覽資料，紀錄就會不見。`),
    el('p', null, '有些瀏覽器會自己清：例如 iPhone 的 Safari，大約一個星期沒有回來讀，就會把網站存的資料清掉；如果是嵌在別的網頁裡閱讀，關掉 Safari 之後進度就不在了。想保存得久一點，請直接開啟本書的網址來讀。'),
    // 有裝 Google Analytics 才說（config.js 的 GA_MEASUREMENT_ID 留空就是沒裝）
    GA_MEASUREMENT_ID ? el('p', null, '另外，本書使用 Google Analytics 統計有多少人來讀、看了哪些頁面、從哪裡連過來，不包含上面這些閱讀紀錄。') : null,
    el('p', 'hint', '下面的按鈕清除閱讀進度、走過的腳印和「考考你」的累計，「每日三問」的紀錄會留著。'),
    reset,
  ));

  const actions = el('div', 'land-actions');
  append(actions, button('目錄', 'btn', () => go('toc')), button('回封面', 'btn', () => go('')));
  page.appendChild(actions);
  root.appendChild(page);
}
