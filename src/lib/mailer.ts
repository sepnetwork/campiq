import nodemailer, { type Transporter } from "nodemailer";
import { formatCurrencyTotals, formatToman, toPersianDigits, type CurrencyTotal } from "./format";

interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromEmail: string;
  fromName: string;
}

const runtime = globalThis as typeof globalThis & {
  campiqMailer?: { key: string; transporter: Transporter };
};

export function smtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim() || "smtp-relay.brevo.com";
  const portRaw = Number(process.env.SMTP_PORT?.trim() || "587");
  const port = Number.isInteger(portRaw) && portRaw > 0 && portRaw <= 65535 ? portRaw : 587;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const fromEmail = process.env.SMTP_FROM_EMAIL?.trim();
  const fromName = process.env.SMTP_FROM_NAME?.trim() || "کمپیک";
  if (!user || !pass || !fromEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(fromEmail)) return null;
  return { host, port, user, pass, fromEmail, fromName };
}

export function isMailerConfigured(): boolean {
  return smtpConfig() !== null;
}

export function siteOrigin(): string | null {
  const raw = process.env.CAMPIQ_SITE_URL?.trim();
  if (raw) {
    try {
      const url = new URL(raw);
      const localHttp =
        process.env.NODE_ENV !== "production" &&
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname);
      if ((url.protocol === "https:" || localHttp) && !url.username && !url.password) {
        return url.origin;
      }
      return null;
    } catch {
      return null;
    }
  }
  return process.env.NODE_ENV !== "production" ? "http://localhost:3000" : null;
}

function getTransporter(config: SmtpConfig): Transporter {
  const key = `${config.host}:${config.port}:${config.user}:${config.fromEmail}`;
  if (runtime.campiqMailer?.key === key) {
    return runtime.campiqMailer.transporter;
  }
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port === 587,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
  runtime.campiqMailer = { key, transporter };
  return transporter;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:24px;background:#f4f2ec;font-family:Tahoma,Arial,sans-serif;color:#17241e;direction:rtl;text-align:right;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dfd9cd;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;background:#1b362a;color:#ffffff;">
        <div style="font-size:18px;font-weight:bold;">کمپیک · فروشگاه تجهیزات سفر و طبیعت‌گردی</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;line-height:1.9;font-size:14px;color:#1f2d27;">
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px;background:#f8f6f1;border-top:1px solid #e6e0d5;font-size:12px;color:#5b6861;">
        این ایمیل به صورت خودکار از سوی کمپیک ارسال شده است.
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendEmail(to: string, subject: string, bodyHtml: string, text: string): Promise<boolean> {
  const config = smtpConfig();
  if (!config) return false;
  try {
    const transporter = getTransporter(config);
    await transporter.sendMail({
      from: `"${config.fromName.replaceAll('"', "")}" <${config.fromEmail}>`,
      to,
      subject,
      text,
      html: renderEmailLayout(subject, bodyHtml),
    });
    return true;
  } catch (error) {
    console.error("[Campiq] Email delivery failed.", error instanceof Error ? error.message : "");
    return false;
  }
}

export async function sendVerificationCodeEmail(params: { to: string; fullName: string; code: string }): Promise<boolean> {
  const name = params.fullName.trim() || "کاربر گرامی";
  const subject = "کد تأیید حساب کاربری در کمپیک";
  const html = `
    <p style="margin:0 0 12px;">سلام ${escapeHtml(name)}،</p>
    <p style="margin:0 0 16px;">برای تکمیل ثبت‌نام در کمپیک، کد تأیید زیر را در صفحهٔ ثبت‌نام وارد کنید:</p>
    <div style="margin:18px 0;padding:16px;background:#f4f2ec;border:1px solid #d9d2c4;border-radius:12px;text-align:center;font-size:26px;font-weight:bold;letter-spacing:8px;direction:ltr;color:#1b362a;">
      ${escapeHtml(params.code)}
    </div>
    <p style="margin:0;font-size:12px;color:#5b6861;">این کد تا ۱۰ دقیقه معتبر است. اگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید.</p>
  `;
  const text = `سلام ${name}\nکد تأیید ثبت‌نام شما در کمپیک: ${params.code}\nاین کد تا ۱۰ دقیقه معتبر است.`;
  return sendEmail(params.to, subject, html, text);
}

export async function sendPasswordResetCodeEmail(params: { to: string; fullName: string; code: string }): Promise<boolean> {
  const name = params.fullName.trim() || "کاربر گرامی";
  const subject = "کد بازیابی رمز عبور در کمپیک";
  const html = `
    <p style="margin:0 0 12px;">سلام ${escapeHtml(name)}،</p>
    <p style="margin:0 0 16px;">برای تعیین رمز عبور جدید حساب کاربری خود، کد زیر را وارد کنید:</p>
    <div style="margin:18px 0;padding:16px;background:#f4f2ec;border:1px solid #d9d2c4;border-radius:12px;text-align:center;font-size:26px;font-weight:bold;letter-spacing:8px;direction:ltr;color:#1b362a;">
      ${escapeHtml(params.code)}
    </div>
    <p style="margin:0;font-size:12px;color:#5b6861;">این کد تا ۱۰ دقیقه معتبر است.</p>
  `;
  const text = `سلام ${name}\nکد بازیابی رمز عبور شما در کمپیک: ${params.code}\nاین کد تا ۱۰ دقیقه معتبر است.`;
  return sendEmail(params.to, subject, html, text);
}

export async function sendOrderReceivedEmail(params: {
  to: string;
  fullName: string;
  orderCode: string;
  totalToman: number;
  sourceTotals?: CurrencyTotal[];
}): Promise<boolean> {
  const name = params.fullName.trim() || "مشتری گرامی";
  const subject = `ثبت درخواست سفارش ${params.orderCode} · در انتظار تأیید قیمت`;
  const hasSourceTotals = Boolean(params.sourceTotals?.length);
  const formattedSource = hasSourceTotals ? formatCurrencyTotals(params.sourceTotals!) : "";
  const amountHtml = hasSourceTotals
    ? `<p style="margin:0 0 12px;">مبلغ کالاها در سایت مرجع: <strong dir="ltr">${escapeHtml(formattedSource)}</strong></p>`
    : params.totalToman > 0
      ? `<p style="margin:0 0 12px;">مبلغ برآوردی اولیه: <strong>${escapeHtml(formatToman(params.totalToman))}</strong></p>`
      : "";
  const amountText = hasSourceTotals
    ? `\nمبلغ کالاها در سایت مرجع: ${formattedSource}`
    : params.totalToman > 0
      ? `\nمبلغ برآوردی اولیه: ${formatToman(params.totalToman)}`
      : "";
  const html = `
    <p style="margin:0 0 12px;">سلام ${escapeHtml(name)}،</p>
    <p style="margin:0 0 12px;">درخواست سفارش شما با کد <strong dir="ltr">${escapeHtml(params.orderCode)}</strong> ثبت شد.</p>
    ${amountHtml}
    <p style="margin:0;">سفارش شما پس از بررسی موجودی و تأیید قیمت نهایی تومانی توسط تیم پشتیبانی، آمادهٔ پرداخت می‌شود و لینک پرداخت برایتان ایمیل خواهد شد.</p>
  `;
  const text = `سلام ${name}\nدرخواست سفارش شما با کد ${params.orderCode} ثبت شد.${amountText}\nپس از بررسی و تأیید قیمت نهایی تومانی، لینک پرداخت برایتان ایمیل خواهد شد.`;
  return sendEmail(params.to, subject, html, text);
}

export async function sendPaymentLinkEmail(params: {
  to: string;
  fullName: string;
  orderCode: string;
  totalToman: number;
  paymentUrl: string;
  items: { title: string; quantity: number; unitToman: number }[];
}): Promise<boolean> {
  const name = params.fullName.trim() || "مشتری گرامی";
  const subject = `تأیید قیمت نهایی و لینک پرداخت سفارش ${params.orderCode}`;
  const itemRows = params.items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #ece7dc;">${escapeHtml(item.title)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #ece7dc;white-space:nowrap;">${escapeHtml(toPersianDigits(item.quantity))} عدد</td>
        <td style="padding:8px 0;border-bottom:1px solid #ece7dc;white-space:nowrap;font-weight:bold;">${escapeHtml(formatToman(item.unitToman * item.quantity))}</td>
      </tr>`
    )
    .join("");
  const html = `
    <p style="margin:0 0 12px;">سلام ${escapeHtml(name)}،</p>
    <p style="margin:0 0 14px;">قیمت نهایی سفارش <strong dir="ltr">${escapeHtml(params.orderCode)}</strong> بررسی و تأیید شد و اکنون آمادهٔ پرداخت است.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 16px;font-size:13px;border-collapse:collapse;">
      ${itemRows}
    </table>
    <p style="margin:0 0 18px;font-size:15px;">مبلغ نهایی قابل پرداخت: <strong>${escapeHtml(formatToman(params.totalToman))}</strong></p>
    <p style="margin:0 0 20px;text-align:center;">
      <a href="${escapeHtml(params.paymentUrl)}" style="display:inline-block;padding:12px 28px;background:#c44d2d;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:bold;font-size:14px;">
        مشاهده فاکتور و پرداخت آنلاین
      </a>
    </p>
    <p style="margin:0;font-size:12px;color:#5b6861;">در صورت باز نشدن دکمه، می‌توانید از نشانی زیر استفاده کنید:<br /><span dir="ltr" style="word-break:break-all;">${escapeHtml(params.paymentUrl)}</span></p>
  `;
  const textLines = params.items.map((item) => `- ${item.title} (${item.quantity} عدد): ${formatToman(item.unitToman * item.quantity)}`);
  const text = `سلام ${name}\nقیمت نهایی سفارش ${params.orderCode} تأیید شد.\n${textLines.join("\n")}\nمبلغ نهایی قابل پرداخت: ${formatToman(params.totalToman)}\nلینک پرداخت آنلاین:\n${params.paymentUrl}`;
  return sendEmail(params.to, subject, html, text);
}

export async function sendPaymentConfirmedEmail(params: {
  to: string;
  fullName: string;
  orderCode: string;
  totalToman: number;
  bankRef: string | null;
}): Promise<boolean> {
  const name = params.fullName.trim() || "مشتری گرامی";
  const subject = `تأیید پرداخت سفارش ${params.orderCode}`;
  const refHtml = params.bankRef
    ? `<p style="margin:0 0 12px;">کد مرجع بانکی: <strong dir="ltr">${escapeHtml(params.bankRef)}</strong></p>`
    : "";
  const html = `
    <p style="margin:0 0 12px;">سلام ${escapeHtml(name)}،</p>
    <p style="margin:0 0 12px;">پرداخت سفارش <strong dir="ltr">${escapeHtml(params.orderCode)}</strong> به مبلغ <strong>${escapeHtml(formatToman(params.totalToman))}</strong> با موفقیت ثبت شد.</p>
    ${refHtml}
    <p style="margin:0;">سفارش شما وارد مرحلهٔ تأمین و ارسال شده است و وضعیت آن را می‌توانید از حساب کاربری خود پیگیری کنید.</p>
  `;
  const text = `سلام ${name}\nپرداخت سفارش ${params.orderCode} به مبلغ ${formatToman(params.totalToman)} با موفقیت ثبت شد.${params.bankRef ? `\nکد مرجع بانکی: ${params.bankRef}` : ""}`;
  return sendEmail(params.to, subject, html, text);
}

export async function sendProductRequestReceivedEmail(params: {
  to: string;
  fullName: string;
  requestCode: string;
  productUrl: string;
  storeHost: string;
  quantity: number;
}): Promise<boolean> {
  const name = params.fullName.trim() || "کاربر گرامی";
  const subject = `ثبت درخواست استعلام کالا ${params.requestCode} در کمپیک`;
  const html = `
    <p style="margin:0 0 12px;">سلام ${escapeHtml(name)}،</p>
    <p style="margin:0 0 12px;">درخواست استعلام کالا با کد پیگیری <strong dir="ltr">${escapeHtml(params.requestCode)}</strong> ثبت شد.</p>
    <p style="margin:0 0 12px;">فروشگاه مرجع: <strong dir="ltr">${escapeHtml(params.storeHost)}</strong> · تعداد: <strong>${escapeHtml(toPersianDigits(params.quantity))} عدد</strong></p>
    <p style="margin:0 0 12px;font-size:12px;color:#5b6861;">نشانی محصول:<br /><span dir="ltr" style="word-break:break-all;">${escapeHtml(params.productUrl)}</span></p>
    <p style="margin:0;">تیم ما موجودی، قیمت نهایی تومانی و زمان تحویل کالا را بررسی کرده و نتیجه را به شما اعلام می‌کند.</p>
  `;
  const text = `سلام ${name}\nدرخواست استعلام کالا با کد پیگیری ${params.requestCode} ثبت شد.\nفروشگاه مرجع: ${params.storeHost}\nتعداد: ${params.quantity} عدد\nنشانی محصول: ${params.productUrl}\nتیم ما موجودی، قیمت نهایی تومانی و زمان تحویل را بررسی کرده و به شما اعلام می‌کند.`;
  return sendEmail(params.to, subject, html, text);
}

export async function sendProductRequestQuoteEmail(params: {
  to: string;
  fullName: string;
  requestCode: string;
  productUrl: string;
  quotedToman: number | null;
  estimatedDelivery: string;
  adminNote: string;
}): Promise<boolean> {
  const name = params.fullName.trim() || "کاربر گرامی";
  const subject = `اعلام قیمت و زمان تحویل درخواست ${params.requestCode}`;
  const priceHtml = params.quotedToman
    ? `<p style="margin:0 0 10px;">قیمت نهایی برآوردشده: <strong>${escapeHtml(formatToman(params.quotedToman))}</strong></p>`
    : "";
  const deliveryHtml = params.estimatedDelivery.trim()
    ? `<p style="margin:0 0 10px;">زمان تقریبی تحویل: <strong>${escapeHtml(params.estimatedDelivery.trim())}</strong></p>`
    : "";
  const noteHtml = params.adminNote.trim()
    ? `<p style="margin:0 0 12px;padding:12px;background:#f4f2ec;border-radius:10px;">${escapeHtml(params.adminNote.trim())}</p>`
    : "";
  const html = `
    <p style="margin:0 0 12px;">سلام ${escapeHtml(name)}،</p>
    <p style="margin:0 0 14px;">نتیجهٔ بررسی درخواست استعلام کالا با کد <strong dir="ltr">${escapeHtml(params.requestCode)}</strong> آماده شد:</p>
    ${priceHtml}
    ${deliveryHtml}
    ${noteHtml}
    <p style="margin:0 0 14px;font-size:12px;color:#5b6861;">نشانی محصول:<br /><span dir="ltr" style="word-break:break-all;">${escapeHtml(params.productUrl)}</span></p>
    <p style="margin:0;">در صورت تمایل به ثبت نهایی سفارش، می‌توانید با پشتیبانی کمپیک در ارتباط باشید.</p>
  `;
  const lines = [
    `سلام ${name}`,
    `نتیجه بررسی درخواست استعلام کالا با کد ${params.requestCode} آماده شد:`,
    params.quotedToman ? `قیمت نهایی برآوردشده: ${formatToman(params.quotedToman)}` : "",
    params.estimatedDelivery.trim() ? `زمان تقریبی تحویل: ${params.estimatedDelivery.trim()}` : "",
    params.adminNote.trim() ? `توضیح: ${params.adminNote.trim()}` : "",
    `نشانی محصول: ${params.productUrl}`,
    "در صورت تمایل به ثبت نهایی سفارش، می‌توانید با پشتیبانی کمپیک در ارتباط باشید.",
  ].filter(Boolean);
  return sendEmail(params.to, subject, html, lines.join("\n"));
}
