'use client';
import { useState } from 'react';

/**
 * Nút "whois" — check trạng thái tên miền (đã đăng ký chưa) qua /api/check (DNS).
 * Thay cho nút "Đăng ký" cũ. Khi còn trống → hiện thêm link đăng ký.
 */
type State =
  | { s: 'idle' }
  | { s: 'loading' }
  | { s: 'taken'; note: string }
  | { s: 'available'; note: string }
  | { s: 'error' };

export function CheckButton({ domain }: { domain: string }) {
  const [state, setState] = useState<State>({ s: 'idle' });

  async function check() {
    setState({ s: 'loading' });
    try {
      const r = await fetch(`/api/check?domain=${encodeURIComponent(domain)}`);
      const d = await r.json();
      if (d.status === 'taken') setState({ s: 'taken', note: d.note });
      else setState({ s: 'available', note: d.note });
    } catch {
      setState({ s: 'error' });
    }
  }

  switch (state.s) {
    case 'idle':
      return (
        <button className="chip" onClick={check} title={`Check ${domain} đã đăng ký chưa`}>
          whois
        </button>
      );
    case 'loading':
      return <span className="chip muted">đang check…</span>;
    case 'taken':
      return (
        <span className="chip chip-red" title={state.note}>
          ❌ đã đăng ký
        </span>
      );
    case 'available':
      return (
        <span className="chip on" title={state.note}>
          ✓ có thể trống ·{' '}
          <a href="https://tenmien.vn/dang-ky-ten-mien" target="_blank" rel="noopener noreferrer">
            đăng ký
          </a>
        </span>
      );
    case 'error':
      return (
        <button className="chip" onClick={check}>
          lỗi · thử lại
        </button>
      );
  }
}
