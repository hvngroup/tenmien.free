'use client';
import { useState } from 'react';

export interface Reason {
  factor: string;
  points: number;
  detail?: string;
}

const FACTOR_INFO: Record<string, { label: string; explain: string }> = {
  length: {
    label: 'Độ dài',
    explain: 'Nhãn càng ngắn càng dễ nhớ/gõ → giá trị cao hơn. ≤4 ký tự +30, 5–7 +20, 8–10 +10, >10 +0.',
  },
  meaningful: {
    label: 'Có nghĩa',
    explain:
      'Nhãn là từ/cụm có nghĩa (âm tiết tiếng Việt, từ tiếng Anh, hoặc brand) thì giá trị hơn chuỗi ngẫu nhiên. Khớp được +25.',
  },
  age: {
    label: 'Tuổi đời',
    explain: 'Domain càng già thường càng uy tín (lịch sử, backlink cũ). +2 điểm mỗi năm, tối đa +20.',
  },
  tld: {
    label: 'Đuôi (TLD)',
    explain: '.vn là cấp cao nhất, được ưa chuộng nhất ở VN (+15). .com.vn +10, .io.vn/.id.vn +5.',
  },
  keyword: {
    label: 'Từ khóa nóng',
    explain: 'Khớp từ khóa ngành giá trị cao (tài chính, brand, ngành nóng...). +10 mỗi khớp, tối đa +30.',
  },
};

function detailText(factor: string, detail?: string): string {
  if (!detail) return '';
  if (factor === 'meaningful') {
    if (detail.startsWith('brand:')) return `khớp brand "${detail.slice(6)}"`;
    if (detail.startsWith('whole-word:')) return `là một từ nguyên: "${detail.slice(11)}"`;
    if (detail.startsWith('segmented:')) return `tách thành: ${detail.slice(10).replace(/\+/g, ' + ')}`;
    if (detail.startsWith('partial')) return `tách một phần: ${detail.replace(/^partial\([^)]*\):/, '')}`;
    if (detail === 'no-meaning') return 'không tách được → chuỗi ngẫu nhiên';
  }
  if (factor === 'age') return `${detail}`;
  if (factor === 'tld') return `đuôi .${detail}`;
  return detail;
}

export function WhyButton({
  name,
  score,
  reasons,
  compact,
}: {
  name: string;
  score: number;
  reasons: Reason[];
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const summary = reasons
    .filter((r) => r.points > 0)
    .map((r) => `${r.factor}+${r.points}`)
    .join(' ');

  return (
    <>
      <button className="why-trigger" onClick={() => setOpen(true)} title="Vì sao điểm này?">
        {compact ? 'ⓘ' : (<>{summary || '—'} <span className="why-i">ⓘ</span></>)}
      </button>

      {open ? (
        <div className="why-overlay" onClick={() => setOpen(false)}>
          <div className="why-card" onClick={(e) => e.stopPropagation()}>
            <div className="why-head">
              <div>
                <b>{name}</b> · điểm <b>{score}</b>/100
              </div>
              <button className="why-close" onClick={() => setOpen(false)}>
                ✕
              </button>
            </div>
            <table className="why-table">
              <tbody>
                {reasons.map((r, i) => {
                  const info = FACTOR_INFO[r.factor];
                  return (
                    <tr key={i} className={r.points > 0 ? '' : 'why-zero'}>
                      <td className="why-pts">{r.points > 0 ? `+${r.points}` : '0'}</td>
                      <td>
                        <div className="why-label">{info?.label ?? r.factor}</div>
                        <div className="why-detail">{detailText(r.factor, r.detail)}</div>
                        <div className="why-explain">{info?.explain}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="why-foot">Tổng cắt ở 100 · phiên bản chấm điểm v1</div>
          </div>
        </div>
      ) : null}
    </>
  );
}
