import { describe, it, expect } from 'vitest';
import { parseRoute, toHash } from '../js/router.js';
import { LAMP_COUNTS } from '../js/config.js';

// 這本書有幾頁（八篇分成 18 頁）。app.js、coverView.js 呼叫 parseRoute 時都會把頁數傳進去，這裡也一樣
const PAGES = LAMP_COUNTS.length;
// 不屬於任何一頁的固定頁面
const FIXED = ['toc', 'match', 'land', 'quiz', 'daily', 'about'];

describe('parseRoute', () => {
  it('封面', () => {
    for (const h of ['', '#', '#/', undefined, null]) {
      expect(parseRoute(h, PAGES)).toEqual({ name: 'cover', route: '' });
    }
  });
  it('章節：這本書是第 1–18 頁', () => {
    expect(PAGES).toBe(18);
    expect(parseRoute('#/ch/1', PAGES)).toEqual({ name: 'ch', no: 1, route: 'ch/1' });
    expect(parseRoute('#/ch/3', PAGES)).toEqual({ name: 'ch', no: 3, route: 'ch/3' });
    expect(parseRoute('#/ch/18', PAGES)).toEqual({ name: 'ch', no: 18, route: 'ch/18' });
    for (let no = 1; no <= 18; no += 1) expect(parseRoute(`#/ch/${no}`, PAGES).no, `第 ${no} 頁`).toBe(no);
  });
  it('其他固定頁：目錄、古今對照、一步一腳印、考考你、每日三問、關於本書', () => {
    for (const name of FIXED) {
      expect(parseRoute(`#/${name}`, PAGES)).toEqual({ name, route: name });
    }
  });
  it('「考考你」是固定頁（quiz），玩法和範圍都不寫在網址上', () => {
    expect(parseRoute('#/quiz', PAGES)).toEqual({ name: 'quiz', route: 'quiz' });
    for (const h of ['#/quiz/chain', '#/quiz/decode', '#/quiz/2', '#/quiz?part=2', '#/QUIZ']) {
      expect(parseRoute(h, PAGES), h).toEqual({ name: 'cover', route: '' });
    }
  });
  it('結尾多一條斜線也認得', () => {
    expect(parseRoute('#/toc/', PAGES)).toEqual({ name: 'toc', route: 'toc' });
    expect(parseRoute('#/quiz/', PAGES)).toEqual({ name: 'quiz', route: 'quiz' });
    expect(parseRoute('#/ch/3/', PAGES)).toEqual({ name: 'ch', no: 3, route: 'ch/3' });
  });
  it('不存在的頁一律回封面（第 19 頁以後都沒有）', () => {
    for (const h of ['#/ch/0', '#/ch/19', '#/ch/20', '#/ch/21', '#/ch/99', '#/ch/100', '#/ch/abc', '#/ch/3x', '#/ch/-1', '#/ch/1.5', '#/ch/', '#/xyz', '#/toc/extra', '#ch/3', '#/CH/3']) {
      expect(parseRoute(h, PAGES), h).toEqual({ name: 'cover', route: '' });
    }
  });
  it('頁數上限由呼叫的人指定', () => {
    expect(parseRoute('#/ch/19', 20).name).toBe('ch');
    expect(parseRoute('#/ch/13', 12).name).toBe('cover');
  });
  it('沒給頁數上限時，跟頁數無關的網址照樣認得', () => {
    expect(parseRoute('#/ch/3')).toEqual({ name: 'ch', no: 3, route: 'ch/3' });
    expect(parseRoute('#/land')).toEqual({ name: 'land', route: 'land' });
    expect(parseRoute('#/quiz')).toEqual({ name: 'quiz', route: 'quiz' });
    for (const h of ['', '#/ch/0', '#/ch/99', '#/xyz']) expect(parseRoute(h), h).toEqual({ name: 'cover', route: '' });
  });
  it('沒給頁數上限時的預設值是這本書的頁數 18（不是同系列別本書的 11 或 13）', () => {
    expect(parseRoute('#/ch/13')).toEqual({ name: 'ch', no: 13, route: 'ch/13' });
    expect(parseRoute('#/ch/18')).toEqual({ name: 'ch', no: 18, route: 'ch/18' });
    expect(parseRoute('#/ch/19')).toEqual({ name: 'cover', route: '' });
    expect(parseRoute('#/ch/20')).toEqual({ name: 'cover', route: '' });
  });
});

describe('toHash', () => {
  it('路由轉成 hash', () => {
    expect(toHash('')).toBe('#/');
    expect(toHash('ch/3')).toBe('#/ch/3');
    expect(toHash('daily')).toBe('#/daily');
    expect(toHash('quiz')).toBe('#/quiz');
  });
  it('和 parseRoute 來回一致', () => {
    for (const r of ['', 'ch/1', 'ch/18', ...FIXED]) {
      expect(parseRoute(toHash(r), PAGES).route).toBe(r);
    }
  });
});
