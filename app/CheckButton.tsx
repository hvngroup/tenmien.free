'use client';
import { useState } from 'react';
import { WhoisModal } from './WhoisModal';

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
        <button className="pill unknown" onClick={check} title={`Check ${domain} đã đăng ký chưa (DNS)`}>
          whois?
        </button>
      );
    case 'loading':
      return <span className="pill unknown">đang check…</span>;
    case 'taken':
      return (
        <span className="status-cell">
          <button
            className="pill taken"
            onClick={check}
            title={state.live ? 'Đã check live · bấm để check lại' : 'Theo DNS gần nhất · bấm để check lại'}
          >
            ● đã đăng ký
          </button>
          <WhoisModal domain={domain} />
        </span>
      );
    case 'available':
      return (
        <button
          className="pill free"
          onClick={check}
          title={state.live ? 'Đã check live · bấm để check lại' : 'Theo DNS gần nhất · bấm để check lại'}
        >
          ● còn trống
        </button>
      );
    case 'error':
      return (
        <button className="pill unknown" onClick={check}>
          lỗi · thử lại
        </button>
      );
  }
}
