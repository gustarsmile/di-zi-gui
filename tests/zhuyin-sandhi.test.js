// 「一」「不」的變調，以及這本書人工判斷的幾處讀音（顯示在畫面上的樣子）。
// 人工判斷的讀音若有改動，這裡的期望值要跟著改，並在 README「注音」一節記下是誰、什麼時候定的
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { annotate, applySandhi, annotateForDisplay } from '../js/zhuyin.js';

const zhuyin = JSON.parse(readFileSync(new URL('../js/data/zhuyin.json', import.meta.url), 'utf8'));
const chapters = JSON.parse(readFileSync(new URL('../js/data/chapters.json', import.meta.url), 'utf8'));
const allRaw = chapters.flatMap((c) => c.blocks.flatMap((b) => (b.type === 'list' ? b.items.map((i) => i.raw) : [b.raw])));

// 找出全書裡含有這幾個字的那一列，回傳這幾個字顯示時的讀音
function shown(phrase) {
  const raw = allRaw.find((r) => r.includes(phrase));
  expect(raw, `原文裡找不到「${phrase}」`).toBeTruthy();
  const at = [...raw].join('').indexOf(phrase);
  const offset = [...raw.slice(0, at)].length;
  return annotateForDisplay(raw, zhuyin).slice(offset, offset + [...phrase].length).join(' ');
}

describe('applySandhi：只改「一」「不」，照課本的標法', () => {
  it('「不」在四聲前面讀二聲，其他時候不變', () => {
    expect(applySandhi('不當', ['ㄅㄨˋ', 'ㄉㄤˋ'])).toEqual(['ㄅㄨˊ', 'ㄉㄤˋ']);
    expect(applySandhi('不欺', ['ㄅㄨˋ', 'ㄑㄧ'])).toEqual(['ㄅㄨˋ', 'ㄑㄧ']);
    expect(applySandhi('不仁', ['ㄅㄨˋ', 'ㄖㄣˊ'])).toEqual(['ㄅㄨˋ', 'ㄖㄣˊ']);
    expect(applySandhi('不履', ['ㄅㄨˋ', 'ㄌㄩˇ'])).toEqual(['ㄅㄨˋ', 'ㄌㄩˇ']);
  });

  it('「一」在四聲前面讀二聲，在一二三聲前面讀四聲', () => {
    expect(applySandhi('一日', ['ㄧ', 'ㄖˋ'])).toEqual(['ㄧˊ', 'ㄖˋ']);
    expect(applySandhi('一千', ['ㄧ', 'ㄑㄧㄢ'])).toEqual(['ㄧˋ', 'ㄑㄧㄢ']);
    expect(applySandhi('一年', ['ㄧ', 'ㄋㄧㄢˊ'])).toEqual(['ㄧˋ', 'ㄋㄧㄢˊ']);
    expect(applySandhi('一起', ['ㄧ', 'ㄑㄧˇ'])).toEqual(['ㄧˋ', 'ㄑㄧˇ']);
    expect(applySandhi('一百', ['ㄧ', 'ㄅㄞˇ'])).toEqual(['ㄧˋ', 'ㄅㄞˇ']);
  });

  // 這本書沒有「一十」，規則是和同系列共用的，用自己準備的字串測
  it('「一十」的「一」是數字裡十位上的一，讀本調（和「一百」「一千」不同）', () => {
    expect(applySandhi('一十七世', ['ㄧ', 'ㄕˊ', 'ㄑㄧ', 'ㄕˋ'])).toEqual(['ㄧ', 'ㄕˊ', 'ㄑㄧ', 'ㄕˋ']);
    expect(applySandhi('一十', ['ㄧ', 'ㄕˊ'])).toEqual(['ㄧ', 'ㄕˊ']);
    // 例外只認「十」這個字，不是認二聲：別的二聲字前面照樣變調
    expect(applySandhi('一時', ['ㄧ', 'ㄕˊ'])).toEqual(['ㄧˋ', 'ㄕˊ']);
  });

  it('後面接的是輕聲：「一」讀本調', () => {
    expect(applySandhi('一個', ['ㄧ', '˙ㄍㄜ'])).toEqual(['ㄧ', '˙ㄍㄜ']);
  });

  it('後面不是字（標點、句尾）就讀本調；不會動到別的字，也不會改到傳進來的陣列', () => {
    expect(applySandhi('不，當', ['ㄅㄨˋ', null, 'ㄉㄤˋ'])).toEqual(['ㄅㄨˋ', null, 'ㄉㄤˋ']);
    expect(applySandhi('一', ['ㄧ'])).toEqual(['ㄧ']);
    expect(applySandhi('第一', ['ㄉㄧˋ', 'ㄧ'])).toEqual(['ㄉㄧˋ', 'ㄧ']);
    expect(applySandhi('增一，辜', ['ㄗㄥ', 'ㄧ', null, 'ㄍㄨ'])).toEqual(['ㄗㄥ', 'ㄧ', null, 'ㄍㄨ']);
    const base = ['ㄅㄨˋ', 'ㄉㄤˋ'];
    applySandhi('不當', base);
    expect(base).toEqual(['ㄅㄨˋ', 'ㄉㄤˋ']);
  });

  it('連續兩個字都要變的時候，看的是後一個字的本調', () => {
    expect(applySandhi('一不', ['ㄧ', 'ㄅㄨˋ'])).toEqual(['ㄧˊ', 'ㄅㄨˋ']);
  });

  it('不是本調的「不」「一」不動（只認資料裡寫成 ㄅㄨˋ、ㄧ 的）；別的字一律不動', () => {
    expect(applySandhi('不當', ['ㄈㄡˇ', 'ㄉㄤˋ'])).toEqual(['ㄈㄡˇ', 'ㄉㄤˋ']);
    expect(applySandhi('父母命', ['ㄈㄨˋ', 'ㄇㄨˇ', 'ㄇㄧㄥˋ'])).toEqual(['ㄈㄨˋ', 'ㄇㄨˇ', 'ㄇㄧㄥˋ']);
  });
});

describe('書裡實際顯示的讀音', () => {
  it('annotate 仍然回傳本調（資料和辭典查證用），顯示用的才變調', () => {
    const raw = allRaw.find((r) => r.includes('諫不入'));
    expect(raw).toBe('諫不入，悅復諫；號泣隨，撻無怨。');
    expect(annotate(raw, zhuyin)).toContain('ㄅㄨˋ');
    expect(annotateForDisplay(raw, zhuyin)).not.toContain('ㄅㄨˋ');
    expect(annotateForDisplay(raw, zhuyin)).toContain('ㄅㄨˊ');
    expect(annotateForDisplay(raw, zhuyin)).toHaveLength([...raw].length);
  });

  it('「不」照變調顯示：四聲前面讀二聲', () => {
    expect(shown('諫不入')).toBe('ㄐㄧㄢˋ ㄅㄨˊ ㄖㄨˋ');
    expect(shown('人不在')).toBe('ㄖㄣˊ ㄅㄨˊ ㄗㄞˋ');
    expect(shown('不貴華')).toBe('ㄅㄨˊ ㄍㄨㄟˋ ㄏㄨㄚˊ');
    expect(shown('倘不問')).toBe('ㄊㄤˇ ㄅㄨˊ ㄨㄣˋ');
    expect(shown('己不欲')).toBe('ㄐㄧˇ ㄅㄨˊ ㄩˋ');
    expect(shown('言不諱')).toBe('ㄧㄢˊ ㄅㄨˊ ㄏㄨㄟˋ');
    expect(shown('色不媚')).toBe('ㄙㄜˋ ㄅㄨˊ ㄇㄟˋ');
    expect(shown('不力行')).toBe('ㄅㄨˊ ㄌㄧˋ ㄒㄧㄥˊ');
    expect(shown('字不敬')).toBe('ㄗˋ ㄅㄨˊ ㄐㄧㄥˋ');
  });

  it('「不」在一二三聲前面讀本調', () => {
    expect(shown('不離床')).toBe('ㄅㄨˋ ㄌㄧˊ ㄔㄨㄤˊ');
    expect(shown('低不聞')).toBe('ㄉㄧ ㄅㄨˋ ㄨㄣˊ');
    expect(shown('不分明')).toBe('ㄅㄨˋ ㄈㄣ ㄇㄧㄥˊ');
    expect(shown('借不難')).toBe('ㄐㄧㄝˋ ㄅㄨˋ ㄋㄢˊ');
    expect(shown('不如少')).toBe('ㄅㄨˋ ㄖㄨˊ ㄕㄠˇ');
    expect(shown('不關己')).toBe('ㄅㄨˋ ㄍㄨㄢ ㄐㄧˇ');
    expect(shown('人不安')).toBe('ㄖㄣˊ ㄅㄨˋ ㄢ');
    expect(shown('過不規')).toBe('ㄍㄨㄛˋ ㄅㄨˋ ㄍㄨㄟ');
    expect(shown('不親仁')).toBe('ㄅㄨˋ ㄑㄧㄣ ㄖㄣˊ');
    expect(shown('不學文')).toBe('ㄅㄨˋ ㄒㄩㄝˊ ㄨㄣˊ');
  });

  it('全書 25 個「不」：九個在四聲前面變成二聲，其餘十六個讀本調', () => {
    const all = allRaw.flatMap((raw) => {
      const marks = annotateForDisplay(raw, zhuyin);
      return [...raw].map((c, i) => (c === '不' ? marks[i] : null)).filter(Boolean);
    });
    expect(all).toHaveLength(25);
    expect(all.filter((r) => r === 'ㄅㄨˊ')).toHaveLength(9);
    expect(all.filter((r) => r === 'ㄅㄨˋ')).toHaveLength(16);
  });

  it('全書唯一的「一」：增一辜，在一聲前面讀四聲', () => {
    expect(allRaw.join('').split('一').length - 1).toBe(1);
    expect(shown('增一辜')).toBe('ㄗㄥ ㄧˋ ㄍㄨ');
    const raw = allRaw.find((r) => r.includes('增一辜'));
    const at = [...raw].indexOf('一');
    expect(annotate(raw, zhuyin)[at]).toBe('ㄧ'); // 資料裡是本調
  });

  it('變調只動「一」「不」：其他字顯示的讀音和資料裡的一樣', () => {
    for (const raw of allRaw) {
      const base = annotate(raw, zhuyin);
      const display = annotateForDisplay(raw, zhuyin);
      [...raw].forEach((c, i) => {
        if (c !== '一' && c !== '不') expect(display[i], `${raw}｜${c}`).toBe(base[i]);
      });
    }
  });

  it('二十九處人工判斷（不讀預設讀音）', () => {
    expect(shown('首孝弟')).toBe('ㄕㄡˇ ㄒㄧㄠˋ ㄊㄧˋ');
    expect(shown('應勿緩')).toBe('ㄧㄥˋ ㄨˋ ㄏㄨㄢˇ');
    expect(shown('晨則省')).toBe('ㄔㄣˊ ㄗㄜˊ ㄒㄧㄥˇ');
    expect(shown('即內省')).toBe('ㄐㄧˊ ㄋㄟˋ ㄒㄧㄥˇ');
    expect(shown('力為具')).toBe('ㄌㄧˋ ㄨㄟˋ ㄐㄩˋ');
    expect(shown('謹為去')).toBe('ㄐㄧㄣˇ ㄨㄟˋ ㄑㄩˋ');
    expect(shown('親所好')).toBe('ㄑㄧㄣ ㄙㄨㄛˇ ㄏㄠˋ');
    expect(shown('親所惡')).toBe('ㄑㄧㄣ ㄙㄨㄛˇ ㄨˋ');
    expect(shown('號泣隨')).toBe('ㄏㄠˊ ㄑㄧˋ ㄙㄨㄟˊ');
    expect(shown('常悲咽')).toBe('ㄔㄤˊ ㄅㄟ ㄧㄝˋ');
    expect(shown('居處變')).toBe('ㄐㄩ ㄔㄨˇ ㄅㄧㄢˋ');
    expect(shown('長者先')).toBe('ㄓㄤˇ ㄓㄜˇ ㄒㄧㄢ');
    expect(shown('長呼人')).toBe('ㄓㄤˇ ㄏㄨ ㄖㄣˊ');
    expect(shown('稱尊長')).toBe('ㄔㄥ ㄗㄨㄣ ㄓㄤˇ');
    expect(shown('路遇長')).toBe('ㄌㄨˋ ㄩˋ ㄓㄤˇ');
    expect(shown('長無言')).toBe('ㄓㄤˇ ㄨˊ ㄧㄢˊ');
    expect(shown('長浮華')).toBe('ㄓㄤˇ ㄈㄨˊ ㄏㄨㄚˊ');
    expect(shown('勿見能')).toBe('ㄨˋ ㄒㄧㄢˋ ㄋㄥˊ');
    expect(shown('便溺回')).toBe('ㄅㄧㄢˋ ㄋㄧㄠˋ ㄏㄨㄟˊ');
    expect(shown('上循分')).toBe('ㄕㄤˋ ㄒㄩㄣˊ ㄈㄣˋ');
    expect(shown('下稱家')).toBe('ㄒㄧㄚˋ ㄔㄥˋ ㄐㄧㄚ');
    expect(shown('年方少')).toBe('ㄋㄧㄢˊ ㄈㄤ ㄕㄠˋ');
    expect(shown('步從容')).toBe('ㄅㄨˋ ㄘㄨㄥ ㄖㄨㄥˊ');
    expect(shown('勿跛倚')).toBe('ㄨˋ ㄅㄧˋ ㄧˇ');
    expect(shown('知未的')).toBe('ㄓ ㄨㄟˋ ㄉㄧˊ');
    expect(shown('聞譽樂')).toBe('ㄨㄣˊ ㄩˋ ㄌㄜˋ');
    expect(shown('行高者')).toBe('ㄒㄧㄥˋ ㄍㄠ ㄓㄜˇ');
    expect(shown('卷束齊')).toBe('ㄐㄩㄢˇ ㄕㄨˋ ㄑㄧˊ');
    expect(shown('屏勿視')).toBe('ㄅㄧㄥˇ ㄨˋ ㄕˋ');
    expect(Object.keys(zhuyin.phrases)).toHaveLength(29);
  });

  it('照預設讀音、但容易想成別的音的幾處', () => {
    expect(shown('弟子規')).toBe('ㄉㄧˋ ㄗˇ ㄍㄨㄟ'); // 學生；不是「孝弟」的ㄊㄧˋ
    expect(shown('兄弟睦')).toBe('ㄒㄩㄥ ㄉㄧˋ ㄇㄨˋ'); // 文言不標輕聲
    expect(shown('行勿懶')).toBe('ㄒㄧㄥˊ ㄨˋ ㄌㄢˇ');
    expect(shown('彼說長')).toBe('ㄅㄧˇ ㄕㄨㄛ ㄔㄤˊ'); // 長短的長
    expect(shown('報恩長')).toBe('ㄅㄠˋ ㄣ ㄔㄤˊ');
    expect(shown('無限好')).toBe('ㄨˊ ㄒㄧㄢˋ ㄏㄠˇ');
    expect(shown('見人惡')).toBe('ㄐㄧㄢˋ ㄖㄣˊ ㄜˋ');
    expect(shown('有定處')).toBe('ㄧㄡˇ ㄉㄧㄥˋ ㄔㄨˋ');
    expect(shown('喪三年')).toBe('ㄙㄤ ㄙㄢ ㄋㄧㄢˊ');
    expect(shown('朝起早')).toBe('ㄓㄠ ㄑㄧˇ ㄗㄠˇ');
    expect(shown('致污穢')).toBe('ㄓˋ ㄨ ㄏㄨㄟˋ'); // 「污」照「汙」讀
    expect(shown('惜此時')).toBe('ㄒㄧˊ ㄘˇ ㄕˊ');   // 臺灣的讀音
    expect(shown('可馴致')).toBe('ㄎㄜˇ ㄒㄩㄣˊ ㄓˋ');
  });
});
