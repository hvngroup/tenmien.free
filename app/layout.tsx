import type { ReactNode } from 'react';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

export const metadata = {
  title: 'tênmiền.free - tên miền .vn vừa giải phóng free',
  description:
    'tênmiền.free — tên miền .vn vừa giải phóng (free) từ VNNIC, chấm điểm + brandability AI, lọc theo đuôi/độ dài/từ khóa.',
  metadataBase: new URL('https://www.tenmien.free'),
  openGraph: {
    title: 'tênmiền.free - tên miền .vn vừa giải phóng free',
    description: 'Tên miền .vn vừa giải phóng, chấm điểm + brandability AI tự động.',
    url: 'https://www.tenmien.free',
    siteName: 'tênmiền.free',
    locale: 'vi_VN',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        {children}
        <footer className="site-foot">
          website được duy trì phi lợi nhuận bởi{' '}
          <a href="https://rhumphan.com" target="_blank" rel="noopener noreferrer">rhumphan.com</a>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
