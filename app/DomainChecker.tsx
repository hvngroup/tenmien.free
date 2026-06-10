'use client';
import { useState } from 'react';

interface WhoisData {
  domain: string;
  status: string;
  registrant?: string;
  registrar?: string;
  nameservers?: string[];
  created?: string;
  expiry?: string;
  domainStatus?: string[];
  dnssec?: boolean;
  source?: string;
  price?: number;
  premium?: boolean;
}

function vnd(n?: number): string {
  return n != null ? n.toLocaleString('vi-VN') + 'đ' : '—';
}

function fmt(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
function daysLeft(iso?: string): string {
  if (!iso) return '';
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  return days > 0 ? ` · còn ${days.toLocaleString('vi-VN')} ngày` : ' · đã quá hạn';
}

export function DomainChecker({ initial = '' }: { initial?: string }) {
  const [input, setInput] = useState(initial);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [data, setData] = useState<WhoisData | null>(null);
  const [err, setErr] = useState('');

  function normalize(s: string): string {
    let d = s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    return d;
  }

  async function check(e?: React.FormEvent) {
    e?.preventDefault();
    const d = normalize(input);
    if (!/^[a-z0-9.-]{3,80}$/.test(d) || !d.includes('.')) {
      setState('error'); setErr('Tên miền không hợp lệ (vd: example.vn)'); return;
    }
    setState('loading'); setErr('');
    try {
      const r = await fetch(`/api/whois?domain=${encodeURIComponent(d)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi tra cứu');
      setData(j); setState('done');
    } catch (e2) {
      setState('error'); setErr(e2 instanceof Error ? e2.message : 'lỗi');
    }
  }

  const taken = data?.status === 'registered' || data?.status === 'taken';

  return (
    <div className="checker">
      <form className="checker-form" onSubmit={check}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Nhập tên miền .vn để kiểm tra… (vd: shopee.vn)"
        />
        <button className="btn primary" type="submit" disabled={state === 'loading'}>
          {state === 'loading' ? 'Đang tra…' : 'Kiểm tra'}
        </button>
      </form>

      {state === 'error' ? <div className="checker-err">{err}</div> : null}

      {state === 'done' && data ? (
        <div className={`checker-result ${taken ? 'taken' : 'free'}`}>
          <div className="cr-head">
            <span className="cr-name">{data.domain}</span>
            <span className={`pill ${taken ? 'taken' : 'free'}`}>
              {taken ? '● đã đăng ký' : '● còn trống'}
            </span>
          </div>
          {taken ? (
            <table className="cr-table"><tbody>
              {data.registrant ? <tr><td>Chủ thể</td><td>{data.registrant}</td></tr> : null}
              {data.registrar ? <tr><td>Nhà đăng ký</td><td>{data.registrar}</td></tr> : null}
              <tr><td>Ngày tạo</td><td>{fmt(data.created)}</td></tr>
              <tr><td>Hết hạn</td><td><b>{fmt(data.expiry)}</b><span className="muted">{daysLeft(data.expiry)}</span></td></tr>
              {data.nameservers?.length ? <tr><td>Nameservers</td><td>{data.nameservers.join(', ')}</td></tr> : null}
              {data.domainStatus?.length ? <tr><td>EPP status</td><td>{data.domainStatus.join(', ')}</td></tr> : null}
            </tbody></table>
          ) : (
            <div className="cr-free-msg">
              Tên miền này <b>chưa có ai đăng ký</b> — bạn có thể đăng ký ngay.
              {data.price != null ? (
                <div className="cr-price">Giá đăng ký: <b>{vnd(data.price)}/năm</b>{data.premium ? ' (premium)' : ''}</div>
              ) : null}
              {/* Đăng ký 1-click qua BKNS /domain/order — defer cho gói Premium sau này. */}
              <button className="btn" disabled title="Sắp có cho gói Premium" style={{ marginTop: 12, opacity: 0.7 }}>
                🔒 Đăng ký nhanh (Premium · sắp có)
              </button>
            </div>
          )}
          <div className="cr-foot">Nguồn: BKNS{data.source ? ` · ${data.source}` : ''}</div>
        </div>
      ) : null}
    </div>
  );
}
