import { sendEmail } from './email';

/**
 * Báo động vận hành cho owner (A1 — pipeline không được mù về thất bại).
 * Dùng cho: tick crash, fetched=0 đáng ngờ, poller im quá hạn (dead-man switch).
 * Best-effort: lỗi gửi mail không được làm hỏng flow gọi nó.
 */
const OWNER = (process.env.BUY_OWNER_EMAILS ?? 'rhumphan@gmail.com')
  .split(',')[0]!
  .trim();

export async function notifyOwner(subject: string, htmlBody: string): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  try {
    return await sendEmail(
      OWNER,
      `[tênmiền.free OPS] ${subject}`,
      `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.6">
        ${htmlBody}
        <p style="color:#888;font-size:12px;margin-top:16px">Email vận hành tự động — tick poller / health check.</p>
      </div>`,
    );
  } catch {
    return false;
  }
}
