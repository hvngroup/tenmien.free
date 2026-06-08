'use client';
import { useState } from 'react';

/**
 * Assisted-register: copy tên miền vào clipboard + mở trang đăng ký tenmien.vn.
 * KHÔNG prefill được (verify Phase 0c: /dang-ky-ten-mien không nhận query param,
 * POST cross-origin bị WAF/CSRF chặn) → copy-rồi-dán là cách "assisted" thực tế nhất.
 */
const REGISTER_URL = 'https://tenmien.vn/dang-ky-ten-mien';

export function RegisterButton({ domain }: { domain: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <a
      className={`chip${copied ? ' on' : ''}`}
      href={REGISTER_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        navigator.clipboard?.writeText(domain).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      title={`Copy "${domain}" và mở trang đăng ký tenmien.vn`}
    >
      {copied ? 'đã copy ✓' : 'Đăng ký ↗'}
    </a>
  );
}
