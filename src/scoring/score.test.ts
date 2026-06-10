import { describe, it, expect } from 'vitest';
import { score, segment, isAbbreviation, SCORE_VERSION } from './score';
import { seedDictionaries } from './dictionaries';

const D = seedDictionaries;
const pts = (r: ReturnType<typeof score>, f: string) =>
  r.reasons.find((x) => x.factor === f)!.points;

describe('segment', () => {
  it('tách sạch chuỗi âm tiết tiếng Việt ghép (DP phủ hết)', () => {
    const r = segment('maytinhanhung', D);
    expect(r.tokens).toEqual(['may', 'tinh', 'an', 'hung']);
    expect(r.covered).toBeCloseTo(1, 5);
  });

  it('tách chuỗi tiếng Anh ghép', () => {
    const r = segment('sneakertown', D);
    expect(r.tokens).toEqual(['sneaker', 'town']);
    expect(r.covered).toBeCloseTo(1, 5);
  });

  it('chuỗi ngẫu nhiên → coverage thấp', () => {
    expect(segment('pm3sipwmstst', D).covered).toBeLessThan(0.5);
  });
});

describe('isAbbreviation', () => {
  it('cờ TRUE cho tên viết tắt rác', () => {
    for (const l of ['pnvn', 'bdbf', 'cmas', 'bbu', 'vnif']) {
      expect(isAbbreviation(l, D), l).toBe(true);
    }
  });

  it('cờ FALSE cho từ thật / ghép được / brand / tự chế phát âm được', () => {
    expect(isAbbreviation('shop', D)).toBe(false); // en word
    expect(isAbbreviation('muaban', D)).toBe(false); // mua+ban
    expect(isAbbreviation('shopee', D)).toBe(false); // brand
    expect(isAbbreviation('bota', D)).toBe(false); // tự chế nhưng phát âm được
  });

  it('domain có số → không tính viết tắt', () => {
    expect(isAbbreviation('bdbf123', D)).toBe(false);
  });
});

describe('score factors', () => {
  it('độ dài: ngắn + phát âm được điểm cao; dài = 0; viết tắt = 0', () => {
    expect(pts(score({ label: 'bota', sld: 'vn', ageYears: 0 }, D), 'length')).toBe(18);
    expect(pts(score({ label: 'abcdefghijklmno', sld: 'vn', ageYears: 0 }, D), 'length')).toBe(0);
    expect(pts(score({ label: 'pnvn', sld: 'vn', ageYears: 0 }, D), 'length')).toBe(0); // viết tắt
  });

  it('tuổi đời: ×1.5/năm, cắt ở 12', () => {
    expect(pts(score({ label: 'bota', sld: 'vn', ageYears: 1 }, D), 'age')).toBe(2);
    expect(pts(score({ label: 'bota', sld: 'vn', ageYears: 50 }, D), 'age')).toBe(12);
  });

  it('TLD: vn > com.vn > io.vn > unknown', () => {
    expect(pts(score({ label: 'bota', sld: 'vn', ageYears: 0 }, D), 'tld')).toBe(15);
    expect(pts(score({ label: 'bota', sld: 'com.vn', ageYears: 0 }, D), 'tld')).toBe(10);
    expect(pts(score({ label: 'bota', sld: 'io.vn', ageYears: 0 }, D), 'tld')).toBe(5);
    expect(pts(score({ label: 'bota', sld: 'xyz.vn', ageYears: 0 }, D), 'tld')).toBe(0);
  });

  it('keyword nóng cộng điểm, cắt ở 18', () => {
    expect(pts(score({ label: 'casinogamebanvang', sld: 'vn', ageYears: 0 }, D), 'keyword')).toBe(18);
  });
});

describe('score totals', () => {
  it('domain rác (chuỗi ngẫu nhiên dài) điểm thấp', () => {
    expect(score({ label: 'pm3sipwmstst', sld: 'com.vn', ageYears: 1 }, D).score).toBeLessThan(25);
  });

  it('tên viết tắt: cờ isAbbr + điểm thấp (length 0)', () => {
    const r = score({ label: 'cmas', sld: 'vn', ageYears: 12 }, D);
    expect(r.isAbbr).toBe(true);
    expect(r.score).toBeLessThan(40); // chỉ còn age+tld, không length/meaning
  });

  it('domain đẹp (ngắn, có nghĩa, vn, già) điểm cao', () => {
    const r = score({ label: 'maytinh', sld: 'vn', ageYears: 7 }, D);
    expect(r.isAbbr).toBe(false);
    expect(r.score).toBeGreaterThan(60); // meaning 38 + length 12 + age 11 + tld 15
  });

  it('không bao giờ vượt 100', () => {
    expect(score({ label: 'vang', sld: 'vn', ageYears: 99 }, D).score).toBeLessThanOrEqual(100);
  });

  it('gắn version 2 để recompute', () => {
    expect(score({ label: 'abc', sld: 'vn', ageYears: 0 }, D).version).toBe(SCORE_VERSION);
    expect(SCORE_VERSION).toBe(2);
  });
});
