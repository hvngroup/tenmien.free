'use client';
import { useEffect, useRef, useState } from 'react';
import { track } from '@vercel/analytics';
import { WhoisModal } from './WhoisModal';
import { BuyButton } from './BuyButton';

interface TldResult {
  domain: string;
  tld: string;
  available: boolean | null;
  premium: boolean;
  price?: number;
  error: boolean;
}

interface SugResult {
  sld: string;
  domain: string;
  why: string;
  available: boolean | null;
  premium: boolean;
  price?: number;
  error: boolean;
}

function vnd(n?: number): string {
  return n != null ? n.toLocaleString('vi-VN') + 'đ' : '—';
}

export function DomainChecker({ initial = '', canBuy = false }: { initial?: string; canBuy?: boolean }) {
  const [input, setInput] = useState(initial);
  const [typedTld, setTypedTld] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [name, setName] = useState('');
  const [results, setResults] = useState<TldResult[]>([]);
  const [err, setErr] = useState('');
  const [sugState, setSugState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [suggestions, setSuggestions] = useState<SugResult[]>([]);

  // Đến từ link ?d=... (vd CTA trang /d/[name]) → tự chạy kiểm tra luôn, khỏi bấm lại.
  const autoRan = useRef(false);
  useEffect(() => {
    if (initial && !autoRan.current) {
      autoRan.current = true;
      void search(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  // Gợi ý tên brandable từ NGUYÊN cụm từ khoá (giữ dấu để AI hiểu nghĩa).
  async function loadSuggest(kw: string) {
    if (kw.trim().length < 2) return;
    setSugState('loading');
    setSuggestions([]);
    try {
      const r = await fetch(`/api/suggest?kw=${encodeURIComponent(kw.trim())}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi');
      setSuggestions(j.results);
      setSugState('done');
    } catch {
      setSugState('error');
    }
  }

  // gom cụm từ tự do về SLD hợp lệ: "van chuyen da nang" / "Đà Nẵng" → "vanchuyendanang"
  function normSld(s: string): string {
    return s
      .normalize('NFD').replace(/[̀-ͯ]/g, '') // bỏ dấu tiếng Việt
      .replace(/đ/g, 'd').replace(/Đ/g, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, ''); // bỏ khoảng trắng + ký tự lạ
  }
  function parse(s: string): { sld: string; tld: string | null } {
    const d = s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    const parts = d.split('.');
    return { sld: normSld(parts[0] ?? ''), tld: parts.length > 1 ? parts.slice(1).join('.') : null };
  }

  async function search(raw?: string) {
    const value = (raw ?? input).trim();
    const { sld, tld } = parse(value);
    if (!sld || !/^[a-z0-9-]{1,40}$/.test(sld)) {
      setState('error'); setErr('Tên không hợp lệ (vd: shopee hoặc shopee.vn)'); return;
    }
    setTypedTld(tld);
    setState('loading'); setErr('');
    track('search_run', { where: 'check' });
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
      loadSuggest(value); // gợi ý tên khác (không chặn hiển thị kết quả chính)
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
          placeholder="Nhập tên hoặc cụm từ (vd: vận chuyển đà nẵng) — tự gom thành tên miền"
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
                      {canBuy ? <BuyButton domain={r.domain} price={r.price} /> : null}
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
            Nguồn: BKNS (relay VNNIC) · giá đăng ký tham khảo.{canBuy ? ' Bấm "Mua ngay" để đăng ký qua BKNS.' : ''}
          </div>
        </>
      ) : null}

      {sugState !== 'idle' ? (
        <div className="suggest">
          <div className="suggest-head">
            ✦ Gợi ý tên khác{sugState === 'loading' ? <span className="muted"> · AI đang nghĩ…</span> : null}
          </div>
          {sugState === 'error' ? <div className="muted">Không gợi ý được, thử lại sau.</div> : null}
          {sugState === 'done' && suggestions.length === 0 ? <div className="muted">Chưa có gợi ý phù hợp.</div> : null}
          {suggestions.length > 0 ? (
            <div className="tld-grid">
              {suggestions.map((s) => {
                const free = s.available === true;
                const taken = s.available === false;
                return (
                  <div key={s.domain} className={`tld-card ${free ? 'free' : taken ? 'taken' : 'err'}`}>
                    <div className="tc-name">{s.sld}<span className="tld">.vn</span></div>
                    <div className="sug-why">{s.why}</div>
                    {s.error ? (
                      <span className="pill unknown">không tra được</span>
                    ) : free ? (
                      <div className="tc-free">
                        <span className="pill free">● còn trống</span>
                        <span className="tc-price">{vnd(s.price)}/năm{s.premium ? ' · premium' : ''}</span>
                        {canBuy ? <BuyButton domain={s.domain} price={s.price} /> : null}
                      </div>
                    ) : (
                      <div className="tc-taken">
                        <span className="pill taken">● đã đăng ký</span>
                        <WhoisModal domain={s.domain} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
