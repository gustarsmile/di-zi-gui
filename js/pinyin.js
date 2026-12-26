// 漢語拼音：由注音（js/data/zhuyin.json）轉寫，再套上 js/data/pinyin.json 的例外表。
// 讀音以注音為準，兩岸只差聲調的字照注音的聲調；聲母或韻母不同的字才列進例外表，用大陸的讀音。
// 破音字的判斷只做一次、寫在 zhuyin.json。這裡的函式都不碰 DOM。
import { annotate } from './zhuyin.js';

const PATH = 'js/data/pinyin.json';

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

async function defaultFetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`讀不到 ${path}（${res.status}）`);
  return res.json();
}

// 讀不到就回 null：寧可沒有「拼音」這個選項，也不要把例外的字標錯
export async function loadPinyin(fetchJson = defaultFetchJson) {
  try {
    const data = await fetchJson(PATH);
    return isObject(data) && isObject(data.mainland) ? data : null;
  } catch {
    return null;
  }
}

const INITIALS = {
  ㄅ: 'b', ㄆ: 'p', ㄇ: 'm', ㄈ: 'f', ㄉ: 'd', ㄊ: 't', ㄋ: 'n', ㄌ: 'l', ㄍ: 'g', ㄎ: 'k', ㄏ: 'h',
  ㄐ: 'j', ㄑ: 'q', ㄒ: 'x', ㄓ: 'zh', ㄔ: 'ch', ㄕ: 'sh', ㄖ: 'r', ㄗ: 'z', ㄘ: 'c', ㄙ: 's',
};
// 韻母：[接在聲母後面的寫法, 自成音節的寫法]。空字串是「知吃師日資雌思」的韻母
const FINALS = {
  '': ['i', ''],
  ㄚ: ['a', 'a'], ㄛ: ['o', 'o'], ㄜ: ['e', 'e'], ㄝ: ['ê', 'ê'], ㄞ: ['ai', 'ai'], ㄟ: ['ei', 'ei'], ㄠ: ['ao', 'ao'], ㄡ: ['ou', 'ou'],
  ㄢ: ['an', 'an'], ㄣ: ['en', 'en'], ㄤ: ['ang', 'ang'], ㄥ: ['eng', 'eng'], ㄦ: ['er', 'er'],
  ㄧ: ['i', 'yi'], ㄧㄚ: ['ia', 'ya'], ㄧㄛ: ['io', 'yo'], ㄧㄝ: ['ie', 'ye'], ㄧㄞ: ['iai', 'yai'], ㄧㄠ: ['iao', 'yao'], ㄧㄡ: ['iu', 'you'],
  ㄧㄢ: ['ian', 'yan'], ㄧㄣ: ['in', 'yin'], ㄧㄤ: ['iang', 'yang'], ㄧㄥ: ['ing', 'ying'],
  ㄨ: ['u', 'wu'], ㄨㄚ: ['ua', 'wa'], ㄨㄛ: ['uo', 'wo'], ㄨㄞ: ['uai', 'wai'], ㄨㄟ: ['ui', 'wei'],
  ㄨㄢ: ['uan', 'wan'], ㄨㄣ: ['un', 'wen'], ㄨㄤ: ['uang', 'wang'], ㄨㄥ: ['ong', 'weng'],
  ㄩ: ['ü', 'yu'], ㄩㄝ: ['üe', 'yue'], ㄩㄢ: ['üan', 'yuan'], ㄩㄣ: ['ün', 'yun'], ㄩㄥ: ['iong', 'yong'],
};
const TONES = { ˊ: '\u0301', ˇ: '\u030c', ˋ: '\u0300' };

// 調號的位置：有 a、e 就標在上面，ou 標在 o，其餘標在最後一個元音（iu 標 u、ui 標 i）
function markIndex(s) {
  for (const v of ['a', 'e', 'ê', 'o']) if (s.includes(v)) return s.indexOf(v);
  return Math.max(s.lastIndexOf('i'), s.lastIndexOf('u'), s.lastIndexOf('ü'));
}

// 一個注音音節轉成拼音：ㄓㄨㄤˋ → zhuàng。不是合法的組合回 null
export function toPinyin(zhuyin) {
  const chars = [...String(zhuyin || '')];
  const light = chars.includes('˙');
  const tone = chars.find((c) => c in TONES);
  const symbols = chars.filter((c) => c !== '˙' && !(c in TONES));
  const initial = INITIALS[symbols[0]] || '';
  const final = FINALS[symbols.slice(initial ? 1 : 0).join('')];
  if (!final || !symbols.length) return null;
  let s = initial + final[initial ? 0 : 1];
  if (/^[jqx]ü/.test(s)) s = s.replace('ü', 'u');         // 居 ju、學 xue
  if (light) return s;
  const at = markIndex(s);
  const mark = tone ? TONES[tone] : '\u0304';              // 注音一聲不標，拼音要標
  return (s.slice(0, at + 1) + mark + s.slice(at + 1)).normalize('NFC');
}

// 一個字在這本書裡的讀音（注音）換成拼音：先查例外表，沒有才轉寫
export const readingToPinyin = (ch, reading, pinyin) => pinyin.mainland[ch]?.[reading] ?? toPinyin(reading);

// 一段原文每個字的拼音，和原文一樣長，標點是 null。
// 用的是本調：大陸的拼音讀物一般不標「一」「不」的變調
export function annotatePinyin(raw, zhuyin, pinyin) {
  const chars = [...String(raw || '')];
  return annotate(raw, zhuyin).map((reading, i) => (
    reading === null ? null : readingToPinyin(chars[i], reading, pinyin)
  ));
}

// 說明文字裡的「讀作ㄊㄧˋ」後面補上拼音：讀作ㄊㄧˋ（tì）。沒有拼音資料就原樣還回去。
//   「弟」讀作ㄊㄧˋ     指名的那一個字
//   讀作ㄐㄧ ㄐㄩˋ      說的是詞條 term 的每一個字，一字一音
const ZY = '[ㄅ-ㄩ˙ˊˇˋ]+';
const NOTE = new RegExp(`(?:「([㐀-鿿])」)?讀作(${ZY}(?: ${ZY})*)`, 'g');
export function noteWithPinyin(text, pinyin, term = '') {
  if (!pinyin) return text;
  return text.replace(NOTE, (whole, named, value) => {
    const readings = value.split(' ');
    const chars = named ? [named] : [...term];
    if (chars.length !== readings.length) return whole;
    return `${whole}（${readings.map((r, i) => readingToPinyin(chars[i], r, pinyin)).join(' ')}）`;
  });
}
