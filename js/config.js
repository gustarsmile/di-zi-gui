export const BOOK_TITLE = '弟子規';
// 頂列空間小，放短的書名（這本書名本來就短，兩個一樣）
export const BOOK_SHORT_TITLE = '弟子規';

// 部署定址：GitHub Pages（帳號 gustarsmile），自訂網域 edu.omilkyway.org 設定在 gustarsmile.github.io 那個 repo。
// 改這個值之後，index.html 的 og:url／og:image 也要一起改（tests/html.test.js 會守門）。
export const BOOK_URL = 'https://edu.omilkyway.org/di-zi-gui/';

// Google Analytics 4 的評估 ID（帳戶 OMILKYWAY.ORG、資源 di-zi-gui，2026-11-28 建立）。
// 這裡和 index.html 的 <head> 要一起改（tests/html.test.js 會檢查）；留空字串就代表沒裝，
// 這時 index.html 不能放 Google 代碼，「關於本書」也不會提到 GA。
export const GA_MEASUREMENT_ID = 'G-XSHH1KWK4W';

// 讀者回饋表單（SuiteDash 的 Support Form，四本書和作品首頁共用同一張）
export const FEEDBACK_URL = 'https://support.omilkyway.org/frm/zL9XvRKy4Zbcynvq';

export const SAVE_KEY = 'diziguiBook.v1';
export const DAILY_KEY = 'diziguiDaily.v1';
export const PREFS_KEY = 'diziguiPrefs.v1'; // 閱讀偏好（顯示注音），和進度分開存

// 全書八篇：總敘加七篇，共 18 頁（長的幾篇分成兩三頁，見 chapters.json 的 part 和 seq）。
export const PARTS = ['總敘', '入則孝', '出則弟', '謹', '信', '汎愛眾', '親仁', '餘力學文'];

// 各頁的腳印數：四句（十二個字）走一步。合計 90 步。
// 程式裡沿用《太上感應篇》那本的名字：資料的 role 叫 'lamps'、進度叫 lit／lightLamp，畫面上一律稱「腳印」「步」。
export const LAMP_COUNTS = [2, 4, 5, 5, 5, 6, 5, 6, 6, 5, 6, 4, 5, 5, 5, 4, 6, 6];
export const TOTAL_LAMPS = 90;

// 「古今對照」配對遊戲接在第幾頁後面（最後一頁之後、「一步一腳印」之前）
export const MATCH_AFTER = 18;

// 「考考你」一回合幾題
export const QUIZ_ROUND = 5;

// 「一步一腳印」頁用的整張大圖（不屬於任何一頁）
export const LAND_ART = 'land-path.webp';
export const LAND_ALT = '一條彎彎的石板小路，從左下角的家門口，經過石拱橋和花田，通到右上角山坡上的學堂；兩個孩子手牽手走在路中央，身後留下一串小腳印；爸媽和阿公阿嬤在家門口揮手，老夫子在學堂門口迎接；天上有太陽、彩虹和風箏';
export const COVER_ALT = '清晨，兩個孩子背著小書包、手牽著手，走在通往學堂的石板路上；老夫子站在朱紅大門前的石階上，攤開手迎接他們，爸媽在遠處的家門口揮手；門邊有開滿粉紅花的樹和翠竹';

// 正文底本資訊（顯示在封面與「關於本書」）
export const SOURCE = {
  byline: '清・李毓秀 原著　賈存仁 修訂',
  chars: 1080,
  base: '維基文庫《弟子規》',
  baseUrl: 'https://zh.wikisource.org/wiki/弟子規',
};
