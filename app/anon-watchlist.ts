'use client';

/**
 * Watchlist ẨN DANH (TODOS P2 — bỏ friction login):
 * khách chưa đăng nhập lưu bộ lọc vào localStorage, xem lại ở /watchlist,
 * và CHỈ phải xác minh email khi muốn nhận digest — lúc đó toàn bộ list
 * tự chuyển vào tài khoản (AnonWatchlists.migrate).
 */

export interface AnonList {
  id: string;
  label: string;
  filter: unknown;
  createdAt: string;
}

const KEY = 'anon_watchlists';

export function getAnonLists(): AnonList[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function addAnonList(label: string, filter: unknown): AnonList {
  const list: AnonList = {
    id: Math.random().toString(36).slice(2, 10),
    label,
    filter,
    createdAt: new Date().toISOString(),
  };
  const all = getAnonLists().filter((l) => l.label !== label); // cùng label → ghi đè
  all.unshift(list);
  localStorage.setItem(KEY, JSON.stringify(all.slice(0, 20)));
  return list;
}

export function removeAnonList(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(getAnonLists().filter((l) => l.id !== id)));
}

export function clearAnonLists(): void {
  localStorage.removeItem(KEY);
}
