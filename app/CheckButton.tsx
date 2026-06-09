'use client';
import { useState } from 'react';

/**
 * Nút "whois" — trạng thái đã-đăng-ký-chưa của tên miền.
 * - `cached`: trạng thái DNS lưu sẵn (job 30' cập nhật) → hiện ngay, không cần bấm.
 * - Bấm vào → check LIVE lại qua /api/check (DNS).
 */
type State =
  | { s: 'idle' }
  | { s: 'loading' }
  | { s: 'taken'; live: boolean }
  | { s: 'available'; live: boolean }
  | { s: 'error' };

export function CheckButton({
  domain,
  cached,
}: {
  domain: string;
  cached?: string | null;
}) {
  const init: State =
    cached === 'taken'
      ? { s: 'taken', live: false }
      : cached === 'available'
        ? { s: 'available', live: false }
        : { s: 'idle' };
  const [state, setState] = useState<State>(init);

  async function check() {
    setState({ s: 'loading' });
    try {
      const r = await fetch(`/api/check?domain=${encodeURIComponent(domain)}`);
      const d = await r.json();
      setState(d.status === 'taken' ? { s: 'taken', live: true } : { s: 'available', live: true });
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
        <button
          className="chip chip-red"
          onClick={check}
          title={state.live ? 'Đã check live · bấm để check lại' : 'Theo DNS gần nhất · bấm để check lại'}
        >
          ❌ đã đăng ký{state.live ? '' : ' ·'}
        </button>
      );
    case 'available':
      return (
        <span className="chip on" title="Chưa có DNS — có thể còn trống · bấm whois để check lại">
          <button className="chip-inline" onClick={check}>✓ có thể trống</button>{' · '}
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
