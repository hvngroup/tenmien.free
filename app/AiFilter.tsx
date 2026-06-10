'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { track } from '@vercel/analytics';

interface ParsedFilter {
  tld: string[];
  keywords: string[];
  minLen: number | null;
  maxLen: number | null;
  minScore: number | null;
  minAge: number | null;
  maxAge: number | null;
  sort: 'score' | 'age' | 'newest' | null;
}

const EXAMPLES = [
  'domain ngắn dưới 6 ký tự về tài chính, điểm cao',
  'tên miền .vn lâu năm về bất động sản',
  'domain về giáo dục, sắp xếp theo tuổi',
];

function summarize(f: ParsedFilter): string {
  const p: string[] = [];
  if (f.tld.length) p.push(`đuôi ${f.tld.join('/')}`);
  if (f.keywords.length) p.push(`từ khoá: ${f.keywords.join(', ')}`);
  if (f.maxLen != null) p.push(`≤${f.maxLen} ký tự`);
  if (f.minLen != null) p.push(`≥${f.minLen} ký tự`);
  if (f.minScore != null) p.push(`điểm ≥${f.minScore}`);
  if (f.minAge != null) p.push(`tuổi ≥${f.minAge}`);
  if (f.maxAge != null) p.push(`tuổi ≤${f.maxAge}`);
  if (f.sort) p.push(`sắp xếp: ${f.sort === 'age' ? 'tuổi' : f.sort === 'newest' ? 'mới' : 'điểm'}`);
  return p.length ? p.join(' · ') : 'không có ràng buộc cụ thể';
}

export function AiFilter() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [err, setErr] = useState('');

  async function run(text: string) {
    const query = text.trim();
    if (!query) return;
    setState('loading'); setErr('');
    track('search_run', { where: 'feed_ai' });
    try {
      const r = await fetch('/api/ai/filter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi AI');
      const f = j.filter as ParsedFilter;
      const p = new URLSearchParams();
      if (f.tld?.length) p.set('tld', f.tld.join(','));
      if (f.keywords?.length) p.set('kw', f.keywords.join(','));
      if (f.minLen != null) p.set('minLen', String(f.minLen));
      if (f.maxLen != null) p.set('maxLen', String(f.maxLen));
      if (f.minScore != null) p.set('minScore', String(f.minScore));
      if (f.minAge != null) p.set('minAge', String(f.minAge));
      if (f.maxAge != null) p.set('maxAge', String(f.maxAge));
      if (f.sort && f.sort !== 'score') p.set('sort', f.sort);
      p.set('ai', summarize(f)); // hiển thị lại đã hiểu gì
      router.push(`/?${p.toString()}`);
    } catch (e) {
      setState('error'); setErr(e instanceof Error ? e.message : 'lỗi');
    }
  }

  return (
    <div className="aifilter">
      <form
        className="aifilter-form"
        onSubmit={(e) => { e.preventDefault(); run(q); }}
      >
        <span className="aif-spark">✦</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Mô tả tên miền bạn muốn… (AI sẽ tự lọc)"
        />
        <button className="btn primary" type="submit" disabled={state === 'loading'}>
          {state === 'loading' ? 'Đang lọc…' : '✦ Lọc bằng AI'}
        </button>
      </form>
      {state === 'error' ? <div className="aif-err">{err}</div> : (
        <div className="aif-ex">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="aif-chip" onClick={() => { setQ(ex); run(ex); }}>
              {ex}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
