import { describe, it, expect } from 'vitest';
import { existsSync, statSync, readdirSync } from 'node:fs';
import { ART_MANIFEST, LAND_ART as MANIFEST_LAND_ART } from '../scripts/art-manifest.mjs';
import * as artPrompts from '../scripts/art-prompts.mjs';
import { LAND_ART, LAND_ALT, COVER_ALT } from '../js/config.js';
import { loadBookFromDisk } from './helpers/loadBook.js';

const { PROMPTS, PREFIX, promptFor } = artPrompts;
const { chapters } = loadBookFromDisk();

describe('插圖', () => {
  it('清單 20 張都在 assets/art/', () => {
    expect(ART_MANIFEST).toHaveLength(20);
    expect(new Set(ART_MANIFEST).size).toBe(20);
    for (const f of ART_MANIFEST) {
      expect(f, f).toMatch(/^[a-z0-9-]+\.webp$/);
      expect(existsSync(`assets/art/${f}`), f).toBe(true);
    }
  });
  it('每一頁用的插圖都在清單裡，而且沒有兩頁共用同一張', () => {
    const used = chapters.map((c) => c.art);
    expect(used).toHaveLength(18);
    for (const f of used) expect(ART_MANIFEST, f).toContain(f);
    expect(new Set(used).size).toBe(used.length);
  });
  it('各頁插圖的檔名帶著頁次（c01-…到 c18-…），照頁序排', () => {
    chapters.forEach((c) => {
      expect(c.art, c.id).toMatch(new RegExp(`^c${String(c.no).padStart(2, '0')}-[a-z]+\\.webp$`));
    });
  });
  it('這本書沒有典故故事，資料裡沒有任何一列另外帶插圖（story.art）', () => {
    for (const c of chapters) {
      for (const b of c.blocks) {
        for (const it of b.items || []) expect(it.story, `${c.id}｜${it.raw}`).toBeUndefined();
      }
    }
  });
  it('「一步一腳印」的大圖：清單和 config.js 寫的是同一張，而且沒有任何一頁拿它當插圖', () => {
    expect(MANIFEST_LAND_ART).toBe(LAND_ART);
    expect(LAND_ART).toBe('land-path.webp');
    expect(ART_MANIFEST).toContain(LAND_ART);
    for (const c of chapters) expect(c.art, c.id).not.toBe(LAND_ART);
  });
  it('清單＝封面＋每頁一張＋「一步一腳印」的大圖，沒有多的', () => {
    expect([...ART_MANIFEST].sort()).toEqual(['cover.webp', LAND_ART, ...chapters.map((c) => c.art)].sort());
  });
  it('封面、大圖和每一頁的插圖都有文字說明（alt），彼此不重複', () => {
    const alts = [COVER_ALT, LAND_ALT, ...chapters.map((c) => c.alt)];
    for (const alt of alts) expect(typeof alt === 'string' && alt.trim().length > 10, alt).toBe(true);
    expect(new Set(alts).size).toBe(20);
  });
  it('清單裡每一張都有提示詞（之後才重畫得出來），提示詞也沒有多出清單以外的', () => {
    for (const f of ART_MANIFEST) expect(PROMPTS[f.replace(/\.webp$/, '')], f).toBeTruthy();
    expect(Object.keys(PROMPTS).map((name) => `${name}.webp`).sort()).toEqual([...ART_MANIFEST].sort());
  });
  it('完整提示詞＝畫風前綴＋場景；全書每一張都用同一段前綴', () => {
    for (const name of Object.keys(PROMPTS)) {
      expect(promptFor(name), name).toBe(PREFIX + PROMPTS[name]);
      expect(promptFor(name), name).toContain('畫中不得出現任何文字');
    }
    // 沒有另一套多色前綴：配色一開始就寫進共用的前綴，而且不指定單一主色
    // （《十善業道經》那本的教訓：整片綠地再配青綠主色，會整張偏綠）
    expect(Object.keys(artPrompts).filter((k) => k.startsWith('PREFIX'))).toEqual(['PREFIX']);
    expect(PREFIX).not.toContain('主色');
    expect(promptFor('沒有這張')).toBeNull();
  });
  it('assets/art/ 沒有清單以外的檔案，總體積在 4MB 內', () => {
    const files = readdirSync('assets/art');
    for (const f of files) expect(ART_MANIFEST, f).toContain(f);
    const total = files.reduce((s, f) => s + statSync(`assets/art/${f}`).size, 0);
    expect(total).toBeLessThan(4 * 1024 * 1024);
  });
  it('社群預覽圖 og.png 存在且在 500KB 內', () => {
    expect(existsSync('assets/og.png')).toBe(true);
    expect(statSync('assets/og.png').size).toBeLessThan(500 * 1024);
  });
});
