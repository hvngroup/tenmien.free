'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';

interface WhoisData {
  domain: string;
  status: string;
  registrant?: string;
  registrar?: string;
  nameservers?: string[];
  created?: string;
  updated?: string;
  expiry?: string;
  domainStatus?: string[];
  dnssec?: boolean;
  source?: string;
}

function fmt(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function daysLeft(iso?: string): string {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  const days = Math.round(ms / 86_400_000);
  return days > 0 ? ` (còn ${days.toLocaleString('vi-VN')} ngày)` : ' (đã quá hạn)';
}

export function WhoisModal({ domain }: { domain: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<WhoisData | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  async function load() {
    setOpen(true);
    if (data || loading) return;
    setLoading(true);
    setErr('');
    try {
      const r = await fetch(`/api/whois?domain=${encodeURIComponent(domain)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi');
      setData(j);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'lỗi whois');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button className="why-trigger" onClick={load} title={`Whois đầy đủ của ${domain}`}>
        whois ↗
      </button>

      {open ? createPortal(
        <div className="why-overlay" onClick={() => setOpen(false)}>
          <div className="why-card" onClick={(e) => e.stopPropagation()}>
            <div className="why-head">
              <div><b>{domain}</b> · whois</div>
              <button className="why-close" onClick={() => setOpen(false)}>✕</button>
            </div>

            {loading ? (
              <div className="muted">đang tra cứu…</div>
            ) : err ? (
              <div className="muted">Lỗi: {err}</div>
            ) : data ? (
              <table className="why-table">
                <tbody>
                  <tr><td className="why-label">Trạng thái</td><td>{data.status === 'registered' ? 'đã đăng ký' : data.status}</td></tr>
                  {data.registrant ? <tr><td className="why-label">Chủ thể</td><td>{data.registrant}</td></tr> : null}
                  {data.registrar ? <tr><td className="why-label">Nhà đăng ký</td><td>{data.registrar}</td></tr> : null}
                  <tr><td className="why-label">Ngày tạo</td><td>{fmt(data.created)}</td></tr>
                  <tr>
                    <td className="why-label">Hết hạn</td>
                    <td><b>{fmt(data.expiry)}</b><span className="muted">{daysLeft(data.expiry)}</span></td>
                  </tr>
                  {data.nameservers?.length ? <tr><td className="why-label">Nameservers</td><td>{data.nameservers.join(', ')}</td></tr> : null}
                  {data.domainStatus?.length ? <tr><td className="why-label">EPP status</td><td>{data.domainStatus.join(', ')}</td></tr> : null}
                  <tr><td className="why-label">DNSSEC</td><td>{data.dnssec ? 'có' : 'không'}</td></tr>
                </tbody>
              </table>
            ) : null}

            <div className="why-foot">Nguồn: BKNS · relay VNNIC{data?.source ? ` (${data.source})` : ''}</div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
