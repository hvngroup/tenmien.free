'use client';
import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { track } from '@vercel/analytics';

interface Analysis {
  meaning: string;
  brandability: number;
  industries: string[];
  valueEstimate: string;
  verdict: string;
  worthBuying: boolean;
  cached?: boolean;
  analyzedAt?: string;
}

function fmtDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function tier(s: number): 'hi' | 'mid' | 'lo' {
  return s >= 70 ? 'hi' : s >= 40 ? 'mid' : 'lo';
}

export function AnalyzeButton({ domain, score }: { domain: string; score?: number }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [data, setData] = useState<Analysis | null>(null);
  const [err, setErr] = useState('');
  const started = useRef(false); // chống gọi 2 lần khi hover-prefetch rồi click
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // chạy phân tích đúng 1 lần (dùng cho cả prefetch khi hover lẫn khi mở modal)
  async function fetchOnce() {
    if (started.current) return;
    started.current = true;
    setState('loading'); setErr('');
    try {
      const r = await fetch(`/api/ai/analyze?domain=${encodeURIComponent(domain)}${score != null ? `&score=${score}` : ''}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi AI');
      setData(j); setState('done');
    } catch (e) {
      started.current = false; // cho phép thử lại
      setState('error'); setErr(e instanceof Error ? e.message : 'lỗi');
    }
  }
  function openModal() { track('analyze_clicked'); setOpen(true); fetchOnce(); }
  // prefetch nếu cursor đậu trên nút ≥150ms (bỏ qua lướt nhanh) → bấm vào là gần như có sẵn
  function onEnter() { hoverTimer.current = setTimeout(fetchOnce, 150); }
  function onLeave() { if (hoverTimer.current) { clearTimeout(hoverTimer.current); hoverTimer.current = null; } }

  return (
    <>
      <button className="ai-trigger" onMouseEnter={onEnter} onMouseLeave={onLeave} onClick={openModal} title="Phân tích AI · brandability">✦ AI</button>
      {open ? createPortal(
        <div className="why-overlay" onClick={() => setOpen(false)}>
          <div className="why-card ai-card" onClick={(e) => e.stopPropagation()}>
            <div className="why-head">
              <b>✦ Phân tích AI — {domain}</b>
              <button className="iconbtn" onClick={() => setOpen(false)}>✕</button>
            </div>
            {state === 'loading' ? <div className="muted" style={{ padding: 16 }}>Đang phân tích…</div> : null}
            {state === 'error' ? <div className="checker-err" style={{ padding: 16 }}>{err}</div> : null}
            {state === 'done' && data ? (
              <div className="ai-body">
                <div className="ai-row"><span className="ai-k">Ý nghĩa</span><span>{data.meaning}</span></div>
                <div className="ai-row">
                  <span className="ai-k">Brandability</span>
                  <span className="ai-brand">
                    <b className={`t-${tier(data.brandability)}`}>{data.brandability}</b>/100
                    <span className="bar" style={{ display: 'inline-block', width: 90, marginLeft: 8 }}>
                      <i className={`bar-${tier(data.brandability)}`} style={{ width: `${data.brandability}%` }} />
                    </span>
                  </span>
                </div>
                <div className="ai-row"><span className="ai-k">Ngành phù hợp</span><span>{data.industries.join(', ')}</span></div>
                <div className="ai-row"><span className="ai-k">Ước tính giá trị</span><span>{data.valueEstimate}</span></div>
                <div className="ai-row"><span className="ai-k">Kết luận</span><span>{data.verdict}</span></div>
                <div className="ai-verdict">
                  <span className={`pill ${data.worthBuying ? 'free' : 'taken'}`}>
                    {data.worthBuying ? '● Đáng đầu tư' : '○ Cân nhắc kỹ'}
                  </span>
                </div>
                <div className="cr-foot">
                  Phân tích bởi Claude · chỉ tham khảo, không phải lời khuyên đầu tư.
                  {data.cached ? ` · đã lưu ${fmtDate(data.analyzedAt)}` : ''}
                </div>
              </div>
            ) : null}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
