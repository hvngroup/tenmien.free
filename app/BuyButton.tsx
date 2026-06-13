'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';

function vnd(n?: number): string {
  return n != null ? n.toLocaleString('vi-VN') + 'đ' : '—';
}

interface BuyInfo {
  price?: number;
  tldId?: string;
  payments?: Record<string, string>;
}

/** Nút "Mua ngay" cho domain còn trống — đặt đơn đăng ký qua BKNS (chỉ chủ tài khoản). */
export function BuyButton({ domain, price }: { domain: string; price?: number }) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<BuyInfo | null>(null);
  const [years, setYears] = useState('1');
  const [pay, setPay] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [state, setState] = useState<'idle' | 'loading' | 'placing' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const [order, setOrder] = useState<{ orderNum?: number; total?: string } | null>(null);

  async function load() {
    setOpen(true);
    if (info || state === 'loading') return;
    setState('loading'); setMsg('');
    try {
      const r = await fetch(`/api/buy?domain=${encodeURIComponent(domain)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi');
      setInfo(j);
      const ids = Object.keys(j.payments ?? {});
      setPay(ids[0] ?? '');
      setState('idle');
    } catch (e) {
      setState('error'); setMsg(e instanceof Error ? e.message : 'lỗi');
    }
  }

  async function place() {
    if (!confirm || !pay) return;
    setState('placing'); setMsg('');
    try {
      const r = await fetch('/api/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain, years, payMethod: Number(pay) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi đặt đơn');
      setOrder({ orderNum: j.orderNum, total: j.total }); setState('done');
    } catch (e) {
      setState('error'); setMsg(e instanceof Error ? e.message : 'lỗi');
    }
  }

  const unit = info?.price ?? price;
  const total = unit != null ? unit * Number(years || '1') : undefined;

  return (
    <>
      <button className="btn primary" onClick={load} style={{ fontSize: 13 }}>🛒 Mua ngay</button>
      {open ? createPortal(
        <div className="why-overlay" onClick={() => setOpen(false)}>
          <div className="why-card" onClick={(e) => e.stopPropagation()}>
            <div className="why-head"><b>🛒 Mua {domain}</b><button className="why-close" onClick={() => setOpen(false)}>✕</button></div>

            {state === 'loading' ? <div className="muted">Đang tải…</div> : null}

            {state === 'done' && order ? (
              <div>
                <p>✅ Đã tạo đơn đăng ký <b>{domain}</b>.</p>
                <p className="muted">Mã đơn: <b>{order.orderNum ?? '—'}</b> · tổng: <b>{order.total ?? vnd(total)}</b></p>
                <p className="muted" style={{ fontSize: 12 }}>Nếu chọn phương thức cần thanh toán, vào tài khoản đăng ký để hoàn tất.</p>
              </div>
            ) : info ? (
              <div className="buy-form">
                <label>Kỳ hạn
                  <select value={years} onChange={(e) => setYears(e.target.value)}>
                    {[1, 2, 3, 5, 10].map((y) => <option key={y} value={y}>{y} năm</option>)}
                  </select>
                </label>
                <label>Thanh toán
                  <select value={pay} onChange={(e) => setPay(e.target.value)}>
                    {Object.entries(info.payments ?? {}).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </label>
                <div className="buy-total">Tổng: <b>{vnd(total)}</b> <span className="muted">({vnd(unit)}/năm × {years})</span></div>
                <label className="buy-confirm">
                  <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
                  Tôi xác nhận đặt đơn — sẽ trừ tiền / xuất hoá đơn từ tài khoản đăng ký.
                </label>
                {state === 'error' ? <div className="checker-err">{msg}</div> : null}
                <button className="btn primary" onClick={place} disabled={!confirm || !pay || state === 'placing'}>
                  {state === 'placing' ? 'Đang đặt đơn…' : `Đặt đơn ${vnd(total)}`}
                </button>
              </div>
            ) : state === 'error' ? (
              <div className="checker-err">{msg}</div>
            ) : null}

            <div className="why-foot">Đăng ký qua nhà đăng ký .vn · domain vào tài khoản của chủ site.</div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
