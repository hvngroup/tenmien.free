import { describe, it, expect } from 'vitest';
import { score, segment, SCORE_VERSION } from './score.js';
import { seedDictionaries } from './dictionaries.js';

const D = seedDictionaries;

describe('segment', () => {
  it('tách sạch chuỗi âm tiết tiếng Việt ghép (DP phủ hết)', () => {
    const r = segment('maytinhanhung', D); // may+tinh+an+hung (phủ 100%)
    expect(r.tokens).toEqual(['may', 'tinh', 'an', 'hung']);
    expect(r.covered).toBeCloseTo(1, 5);
  });

  it('tách chuỗi tiếng Anh ghép', () => {
    const r = segment('sneakertown', D); // sneaker+town
    expect(r.tokens).toEqual(['sneaker', 'town']);
    expect(r.covered).toBeCloseTo(1, 5);
  });

  it('chuỗi ngẫu nhiên → coverage thấp', () => {
    const r = segment('pm3sipwmstst', D);
    expect(r.covered).toBeLessThan(0.5);
  });
});

describe('score factors', () => {
  it('độ dài: nhãn ngắn điểm cao hơn', () => {
    const short = score({ label: 'abcd', sld: 'vn', ageYears: 0 }, D);
    const long = score({ label: 'abcdefghijklmno', sld: 'vn', ageYears: 0 }, D);
    const sl = short.reasons.find((r) => r.factor === 'length')!.points;
    const ll = long.reasons.find((r) => r.factor === 'length')!.points;
    expect(sl).toBe(30);
    expect(ll).toBe(0);
  });

  it('tuổi đời: +2/năm, cắt ở 20', () => {
    const young = score({ label: 'xxxxx', sld: 'vn', ageYears: 1 }, D);
    const old = score({ label: 'xxxxx', sld: 'vn', ageYears: 50 }, D);
    expect(young.reasons.find((r) => r.factor === 'age')!.points).toBe(2);
    expect(old.reasons.find((r) => r.factor === 'age')!.points).toBe(20);
  });

  it('TLD: vn > com.vn > io.vn > unknown', () => {
    const vn = score({ label: 'xxxxx', sld: 'vn', ageYears: 0 }, D);
    const com = score({ label: 'xxxxx', sld: 'com.vn', ageYears: 0 }, D);
    const io = score({ label: 'xxxxx', sld: 'io.vn', ageYears: 0 }, D);
    const unknown = score({ label: 'xxxxx', sld: 'xyz.vn', ageYears: 0 }, D);
    expect(vn.reasons.find((r) => r.factor === 'tld')!.points).toBe(15);
    expect(com.reasons.find((r) => r.factor === 'tld')!.points).toBe(10);
    expect(io.reasons.find((r) => r.factor === 'tld')!.points).toBe(5);
    expect(unknown.reasons.find((r) => r.factor === 'tld')!.points).toBe(0);
  });

  it('keyword nóng cộng điểm, cắt ở 30', () => {
    const r = score({ label: 'casinogamebanvang', sld: 'vn', ageYears: 0 }, D);
    expect(r.reasons.find((rr) => rr.factor === 'keyword')!.points).toBe(30);
  });
});

describe('score totals', () => {
  it('domain rác (chuỗi ngẫu nhiên dài) điểm thấp', () => {
    const r = score({ label: 'pm3sipwmstst', sld: 'com.vn', ageYears: 1 }, D);
    expect(r.score).toBeLessThan(25);
  });

  it('domain đẹp (ngắn, có nghĩa, vn, già) điểm cao', () => {
    const r = score({ label: 'maytinh', sld: 'vn', ageYears: 7 }, D);
    // length(7→20) + meaningful(25) + age(14) + tld(15) = 74
    expect(r.score).toBeGreaterThan(60);
  });

  it('không bao giờ vượt 100', () => {
    const r = score({ label: 'vang', sld: 'vn', ageYears: 99 }, D);
    expect(r.score).toBeLessThanOrEqual(100);
  });

  it('gắn version để recompute', () => {
    expect(score({ label: 'abc', sld: 'vn', ageYears: 0 }, D).version).toBe(SCORE_VERSION);
  });
});
