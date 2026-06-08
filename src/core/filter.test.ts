import { describe, it, expect } from 'vitest';
import { matchesFilter } from './filter';

const d = { name: 'maytinh.vn', tldType: 'vn', length: 7, score: 72 };

describe('matchesFilter', () => {
  it('rỗng filter → khớp tất', () => {
    expect(matchesFilter(d, {})).toBe(true);
  });
  it('tld: chỉ khớp đuôi trong danh sách', () => {
    expect(matchesFilter(d, { tld: ['vn'] })).toBe(true);
    expect(matchesFilter(d, { tld: ['com.vn'] })).toBe(false);
  });
  it('độ dài min/max', () => {
    expect(matchesFilter(d, { minLen: 5, maxLen: 8 })).toBe(true);
    expect(matchesFilter(d, { maxLen: 6 })).toBe(false);
    expect(matchesFilter(d, { minLen: 8 })).toBe(false);
  });
  it('điểm tối thiểu', () => {
    expect(matchesFilter(d, { minScore: 70 })).toBe(true);
    expect(matchesFilter(d, { minScore: 80 })).toBe(false);
  });
  it('keyword OR, không phân biệt hoa thường', () => {
    expect(matchesFilter(d, { keywords: ['tinh', 'xyz'] })).toBe(true);
    expect(matchesFilter(d, { keywords: ['MAY'] })).toBe(true);
    expect(matchesFilter(d, { keywords: ['zzz'] })).toBe(false);
  });
  it('kết hợp nhiều điều kiện (AND giữa các field)', () => {
    expect(matchesFilter(d, { tld: ['vn'], maxLen: 8, minScore: 70, keywords: ['may'] })).toBe(true);
    expect(matchesFilter(d, { tld: ['vn'], minScore: 90 })).toBe(false);
  });
});
