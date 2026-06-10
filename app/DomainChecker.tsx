'use client';
import { useState } from 'react';
import { WhoisModal } from './WhoisModal';

interface TldResult {
  domain: string;
  tld: string;
  available: boolean | null;
  premium: boolean;
  price?: number;
  error: boolean;
}

function vnd(n?: number): string {
  return n != null ? n.toLocaleString('vi-VN') + 'đ' : '—';
}

export function DomainChecker({ initial = '' }: { initial?: string }) {
  const [input, setInput] = useState(initial);
  const [typedTld, setTypedTld] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [name, setName] = useState('');
  const [results, setResults] = useState<TldResult[]>([]);
  const [err, setErr] = useState('');

  function parse(s: string): { sld: string; tld: string | null } {
    const d = s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    const parts = d.split('.');
    return { sld: parts[0] ?? '', tld: parts.length > 1 ? parts.slice(1).join('.') : null };
  }

  async function search(raw?: string) {
    const value = (raw ?? input).trim();
    const { sld, tld } = parse(value);
    if (!sld || !/^[a-z0-9-]{1,40}$/.test(sld)) {
      setState('error'); setErr('Tên không hợp lệ (vd: shopee hoặc shopee.vn)'); return;
    }
    setTypedTld(tld);
    setState('loading'); setErr('');
    try {
      const r = await fetch(`/api/search?name=${encodeURIComponent(sld)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi tra cứu');
      setName(j.name);
      // đuôi người dùng gõ lên đầu
      const list: TldResult[] = j.results;
      list.sort((a, b) => (a.tld === tld ? -1 : b.tld === tld ? 1 : 0));
      setResults(list);
      setState('done');
    } catch (e) {
      setState('error'); setErr(e instanceof Error ? e.message : 'lỗi');
    }
  }

  return (
    <div className="checker">
      <form className="checker-form" onSubmit={(e) => { e.preventDefault(); search(); }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Nhập tên (vd: shopee) — xem mọi đuôi .vn còn trống không"
        />
        <button className="btn primary" type="submit" disabled={state === 'loading'}>
          {state === 'loading' ? 'Đang tra…' : 'Kiểm tra'}
        </button>
      </form>

      {state === 'error' ? <div className="checker-err">{err}</div> : null}

      {state === 'done' ? (
        <>
          <div className="tld-head">
            Kết quả cho <b>{name}</b> trên {results.length} đuôi .vn:
          </div>
          <div className="tld-grid">
            {results.map((r) => {
              const taken = r.available === false;
              const free = r.available === true;
              const exact = r.tld === typedTld;
              return (
                <div key={r.domain} className={`tld-card ${free ? 'free' : taken ? 'taken' : 'err'}${exact ? ' exact' : ''}`}>
                  <div className="tc-name">{name}<span className="tld">.{r.tld}</span></div>
                  {r.error ? (
                    <span className="pill unknown">không tra được</span>
                  ) : free ? (
                    <div className="tc-free">
                      <span className="pill free">● còn trống</span>
                      <span className="tc-price">{vnd(r.price)}/năm{r.premium ? ' · premium' : ''}</span>
                    </div>
                  ) : (
                    <div className="tc-taken">
                      <span className="pill taken">● đã đăng ký</span>
                      <WhoisModal domain={r.domain} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="cr-foot">
            Nguồn: BKNS (relay VNNIC) · giá đăng ký tham khảo.
            {/* Đăng ký 1-click qua BKNS /domain/order — defer cho gói Premium. */}
            <button className="btn" disabled title="Sắp có cho gói Premium" style={{ marginLeft: 10, opacity: 0.7, fontSize: 12, padding: '4px 10px' }}>
              🔒 Đăng ký nhanh (Premium · sắp có)
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
