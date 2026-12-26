// 漢語拼音：直接由注音（js/data/zhuyin.json）轉寫，讀音一律以注音為準，兩岸讀音不同的字也照注音。
// 破音字的判斷只做一次、寫在 zhuyin.json。這裡的函式都不碰 DOM。
import { annotate } from './zhuyin.js';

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

// 一段原文每個字的拼音，和原文一樣長，標點是 null。
// 用的是本調：拼音讀物一般不標「一」「不」的變調
export const annotatePinyin = (raw, zhuyin) => annotate(raw, zhuyin).map((r) => (r === null ? null : toPinyin(r)));

// 說明文字裡的「讀作ㄊㄧˋ」後面補上拼音：讀作ㄊㄧˋ（tì）；讀作ㄐㄧ ㄐㄩˋ（jī jù）
const ZY = '[ㄅ-ㄩ˙ˊˇˋ]+';
const NOTE = new RegExp(`讀作(${ZY}(?: ${ZY})*)`, 'g');
export const noteWithPinyin = (text) => text.replace(NOTE, (whole, value) => `${whole}（${value.split(' ').map(toPinyin).join(' ')}）`);
