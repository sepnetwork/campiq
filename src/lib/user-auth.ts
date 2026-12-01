import { createHash, randomBytes, randomInt, randomUUID, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { cookies } from "next/headers";
import { database, transaction } from "./db";
import { isMailerConfigured, sendPasswordResetCodeEmail, sendVerificationCodeEmail } from "./mailer";

function scryptAsync(password: string, salt: string, keylen: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export const USER_SESSION_COOKIE = "campiq_user_session";
const SESSION_SECONDS = 14 * 24 * 60 * 60;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone: string;
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string;
  email_verified_at: Date | null;
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}

export function normalizeOtpCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const normalized = raw.trim().replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15));
  return /^\d{6}$/.test(normalized) ? normalized : null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await scryptAsync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hex] = parts;
  if (!salt || !/^[a-f0-9]+$/i.test(hex)) return false;
  const expected = Buffer.from(hex, "hex");
  const derived = await scryptAsync(password, salt, expected.length, { N: 16384, r: 8, p: 1 });
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

const DUMMY_HASH =
  "scrypt$00112233445566778899aabbccddeeff$" + "00".repeat(64);

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashOtp(email: string, purpose: "verify_email" | "reset_password", code: string): string {
  return createHash("sha256").update(`${email}:${purpose}:${code}`).digest("hex");
}

export async function consumeRateLimit(bucketKey: string, maxAttempts: number, windowSeconds: number): Promise<boolean> {
  const { rows } = await (await database()).query<{ attempts: number }>(`
    INSERT INTO auth_rate_limits (bucket_key, attempts, reset_at)
    VALUES ($1, 1, now() + $2 * interval '1 second')
    ON CONFLICT(bucket_key) DO UPDATE SET
      attempts = CASE WHEN auth_rate_limits.reset_at <= now() THEN 1 ELSE least(auth_rate_limits.attempts + 1, 1000) END,
      reset_at = CASE WHEN auth_rate_limits.reset_at <= now() THEN EXCLUDED.reset_at ELSE auth_rate_limits.reset_at END
    RETURNING attempts
  `, [bucketKey, windowSeconds]);
  return rows[0].attempts <= maxAttempts;
}

export async function createUserSession(userId: string): Promise<void> {
  const db = await database();
  await db.query("DELETE FROM user_sessions WHERE expires_at <= now()");
  const token = randomBytes(32).toString("hex");
  await db.query(
    "INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [hashSessionToken(token), userId, new Date(Date.now() + SESSION_SECONDS * 1000)]
  );
  (await cookies()).set(USER_SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_SECONDS });
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await (await database()).query("DELETE FROM user_sessions WHERE user_id = $1", [userId]);
}

export async function logoutUser(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(USER_SESSION_COOKIE)?.value;
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    await (await database()).query("DELETE FROM user_sessions WHERE token_hash = $1", [hashSessionToken(token)]);
  }
  jar.set(USER_SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}

export async function currentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(USER_SESSION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { rows } = await (await database()).query<Pick<UserRow, "id" | "email" | "full_name" | "phone">>(`
    SELECT u.id, u.email, u.full_name, u.phone
    FROM user_sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1 AND s.expires_at > now() AND u.email_verified_at IS NOT NULL
  `, [hashSessionToken(token)]);
  const row = rows[0];
  return row ? { id: row.id, email: row.email, fullName: row.full_name, phone: row.phone } : null;
}

async function issueEmailOtp(email: string, purpose: "verify_email" | "reset_password"): Promise<
  | { ok: true; code: string }
  | { ok: false; reason: "cooldown" }
> {
  const db = await database();
  const { rows } = await db.query<{ created_at: Date }>(`
    SELECT created_at FROM email_otps
    WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL AND expires_at > now()
    ORDER BY created_at DESC LIMIT 1
  `, [email, purpose]);
  if (rows[0] && Date.now() - rows[0].created_at.getTime() < OTP_COOLDOWN_MS) {
    return { ok: false, reason: "cooldown" };
  }
  const code = String(randomInt(100000, 1000000));
  const codeHash = hashOtp(email, purpose, code);
  await transaction(async (client) => {
    await client.query(
      "UPDATE email_otps SET consumed_at = now() WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL",
      [email, purpose]
    );
    await client.query(
      "INSERT INTO email_otps (id, email, purpose, code_hash, expires_at) VALUES ($1, $2, $3, $4, $5)",
      [randomUUID(), email, purpose, codeHash, new Date(Date.now() + OTP_TTL_MS)]
    );
  });
  return { ok: true, code };
}

export async function verifyAndConsumeOtp(
  email: string,
  purpose: "verify_email" | "reset_password",
  rawCode: string
): Promise<"ok" | "invalid" | "locked"> {
  const code = normalizeOtpCode(rawCode);
  if (!code) return "invalid";
  const providedHash = hashOtp(email, purpose, code);
  return transaction(async (client) => {
    const { rows } = await client.query<{ id: string; code_hash: string; attempts: number }>(`
      SELECT id, code_hash, attempts FROM email_otps
      WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL AND expires_at > now()
      ORDER BY created_at DESC LIMIT 1 FOR UPDATE
    `, [email, purpose]);
    const otp = rows[0];
    if (!otp) return "invalid";
    if (otp.attempts >= MAX_OTP_ATTEMPTS) return "locked";
    const matches = timingSafeEqual(Buffer.from(otp.code_hash, "hex"), Buffer.from(providedHash, "hex"));
    if (!matches) {
      await client.query("UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1", [otp.id]);
      return otp.attempts + 1 >= MAX_OTP_ATTEMPTS ? "locked" : "invalid";
    }
    await client.query("UPDATE email_otps SET consumed_at = now() WHERE id = $1", [otp.id]);
    return "ok";
  });
}

export async function registerCustomer(params: { email: string; password: string; fullName: string }) {
  const email = normalizeEmail(params.email);
  const fullName = params.fullName.trim();
  const password = params.password;
  if (!email) return { kind: "invalid_input" as const, error: "نشانی ایمیل معتبر نیست." };
  if (fullName.length < 2 || fullName.length > 100) {
    return { kind: "invalid_input" as const, error: "نام و نام خانوادگی باید بین ۲ تا ۱۰۰ کاراکتر باشد." };
  }
  if (password.length < 8 || password.length > 128) {
    return { kind: "invalid_input" as const, error: "رمز عبور باید حداقل ۸ کاراکتر باشد." };
  }
  if (!isMailerConfigured()) {
    return { kind: "mailer_unavailable" as const, error: "سرویس ارسال ایمیل تأیید در حال حاضر آماده نیست." };
  }
  const allowed = await consumeRateLimit(`register:${email}`, 8, 600);
  if (!allowed) return { kind: "rate_limited" as const, error: "تعداد درخواست‌ها زیاد است. چند دقیقهٔ دیگر امتحان کن." };

  const db = await database();
  const { rows: existingRows } = await db.query<Pick<UserRow, "id" | "email_verified_at">>(
    "SELECT id, email_verified_at FROM users WHERE email = $1",
    [email]
  );
  if (existingRows[0]?.email_verified_at) {
    return { kind: "already_exists" as const, error: "این ایمیل قبلاً ثبت شده است. لطفاً وارد شوید." };
  }

  const passwordHash = await hashPassword(password);
  if (existingRows[0]) {
    await db.query(
      "UPDATE users SET password_hash = $1, full_name = $2, updated_at = now() WHERE id = $3 AND email_verified_at IS NULL",
      [passwordHash, fullName, existingRows[0].id]
    );
  } else {
    await db.query(
      "INSERT INTO users (id, email, password_hash, full_name) VALUES ($1, $2, $3, $4)",
      [randomUUID(), email, passwordHash, fullName]
    );
  }

  const issued = await issueEmailOtp(email, "verify_email");
  if (!issued.ok) {
    return { kind: "cooldown" as const, error: "کد تأیید به‌تازگی ارسال شده است. پس از ۶۰ ثانیه دوباره تلاش کن." };
  }
  const sent = await sendVerificationCodeEmail({ to: email, fullName, code: issued.code });
  if (!sent) {
    return { kind: "mailer_unavailable" as const, error: "ارسال ایمیل تأیید انجام نشد. تنظیمات ارسال ایمیل را بررسی کن." };
  }
  return { kind: "ok" as const, email };
}

export async function verifyRegistrationCode(params: { email: string; code: string }) {
  const email = normalizeEmail(params.email);
  if (!email) return { kind: "invalid" as const, error: "ایمیل یا کد تأیید معتبر نیست." };
  const allowed = await consumeRateLimit(`verify:${email}`, 12, 600);
  if (!allowed) return { kind: "rate_limited" as const, error: "تعداد تلاش‌ها زیاد است. چند دقیقهٔ دیگر امتحان کن." };

  const status = await verifyAndConsumeOtp(email, "verify_email", params.code);
  if (status === "locked") {
    return { kind: "invalid" as const, error: "کد تأیید به دلیل تلاش ناموفق باطل شد. درخواست کد جدید بده." };
  }
  if (status !== "ok") {
    return { kind: "invalid" as const, error: "کد تأیید نادرست یا منقضی است." };
  }
  const { rows } = await (await database()).query<Pick<UserRow, "id" | "email" | "full_name" | "phone">>(`
    UPDATE users SET email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
    WHERE email = $1
    RETURNING id, email, full_name, phone
  `, [email]);
  const user = rows[0];
  if (!user) return { kind: "invalid" as const, error: "حساب کاربری پیدا نشد." };
  await createUserSession(user.id);
  return { kind: "ok" as const, user: { id: user.id, email: user.email, fullName: user.full_name, phone: user.phone } };
}

export async function resendVerificationCode(rawEmail: string) {
  const email = normalizeEmail(rawEmail);
  if (!email) return { kind: "invalid" as const, error: "نشانی ایمیل معتبر نیست." };
  if (!isMailerConfigured()) {
    return { kind: "mailer_unavailable" as const, error: "سرویس ارسال ایمیل تأیید آماده نیست." };
  }
  const allowed = await consumeRateLimit(`resend:${email}`, 6, 600);
  if (!allowed) return { kind: "rate_limited" as const, error: "تعداد درخواست‌ها زیاد است. کمی صبر کن." };

  const { rows } = await (await database()).query<Pick<UserRow, "id" | "full_name" | "email_verified_at">>(
    "SELECT id, full_name, email_verified_at FROM users WHERE email = $1",
    [email]
  );
  const user = rows[0];
  if (!user || user.email_verified_at) {
    return { kind: "ok" as const };
  }
  const issued = await issueEmailOtp(email, "verify_email");
  if (!issued.ok) {
    return { kind: "cooldown" as const, error: "برای ارسال مجدد کد حداقل ۶۰ ثانیه صبر کن." };
  }
  const sent = await sendVerificationCodeEmail({ to: email, fullName: user.full_name, code: issued.code });
  if (!sent) {
    return { kind: "mailer_unavailable" as const, error: "ارسال ایمیل انجام نشد." };
  }
  return { kind: "ok" as const };
}

export async function loginCustomer(params: { email: string; password: string }) {
  const email = normalizeEmail(params.email);
  if (!email || !params.password || params.password.length > 128) {
    return { kind: "invalid" as const, error: "ایمیل یا رمز عبور نادرست است." };
  }
  const allowed = await consumeRateLimit(`login:${email}`, 12, 600);
  if (!allowed) {
    return { kind: "rate_limited" as const, error: "تعداد تلاش‌های ورود زیاد است. ۱۰ دقیقهٔ دیگر امتحان کن." };
  }

  const { rows } = await (await database()).query<UserRow>(
    "SELECT id, email, password_hash, full_name, phone, email_verified_at FROM users WHERE email = $1",
    [email]
  );
  const user = rows[0];
  if (!user) {
    await verifyPassword(params.password, DUMMY_HASH);
    return { kind: "invalid" as const, error: "ایمیل یا رمز عبور نادرست است." };
  }
  const valid = await verifyPassword(params.password, user.password_hash);
  if (!valid) {
    return { kind: "invalid" as const, error: "ایمیل یا رمز عبور نادرست است." };
  }
  if (!user.email_verified_at) {
    if (isMailerConfigured()) {
      const issued = await issueEmailOtp(email, "verify_email");
      if (issued.ok) {
        await sendVerificationCodeEmail({ to: email, fullName: user.full_name, code: issued.code });
      }
    }
    return { kind: "unverified" as const, email, error: "ایمیل شما هنوز تأیید نشده است. کد تأیید را وارد کنید." };
  }

  await (await database()).query("DELETE FROM auth_rate_limits WHERE bucket_key = $1", [`login:${email}`]);
  await createUserSession(user.id);
  return {
    kind: "ok" as const,
    user: { id: user.id, email: user.email, fullName: user.full_name, phone: user.phone },
  };
}

export async function requestPasswordReset(rawEmail: string) {
  const email = normalizeEmail(rawEmail);
  if (!email) return { kind: "invalid" as const, error: "نشانی ایمیل معتبر نیست." };
  if (!isMailerConfigured()) {
    return { kind: "mailer_unavailable" as const, error: "سرویس ارسال ایمیل در حال حاضر آماده نیست." };
  }
  const allowed = await consumeRateLimit(`reset_req:${email}`, 6, 600);
  if (!allowed) {
    return { kind: "rate_limited" as const, error: "تعداد درخواست‌ها زیاد است. چند دقیقهٔ دیگر امتحان کن." };
  }
  const { rows } = await (await database()).query<Pick<UserRow, "id" | "full_name" | "email_verified_at">>(
    "SELECT id, full_name, email_verified_at FROM users WHERE email = $1",
    [email]
  );
  const user = rows[0];
  if (user && user.email_verified_at) {
    const issued = await issueEmailOtp(email, "reset_password");
    if (issued.ok) {
      await sendPasswordResetCodeEmail({ to: email, fullName: user.full_name, code: issued.code });
    }
  }
  return { kind: "ok" as const };
}

export async function confirmPasswordReset(params: { email: string; code: string; newPassword: string }) {
  const email = normalizeEmail(params.email);
  if (!email) return { kind: "invalid" as const, error: "نشانی ایمیل معتبر نیست." };
  if (params.newPassword.length < 8 || params.newPassword.length > 128) {
    return { kind: "invalid" as const, error: "رمز عبور جدید باید حداقل ۸ کاراکتر باشد." };
  }
  const allowed = await consumeRateLimit(`reset_confirm:${email}`, 10, 600);
  if (!allowed) {
    return { kind: "rate_limited" as const, error: "تعداد تلاش‌ها زیاد است. کمی بعد دوباره امتحان کن." };
  }
  const status = await verifyAndConsumeOtp(email, "reset_password", params.code);
  if (status === "locked") {
    return { kind: "invalid" as const, error: "کد بازیابی به دلیل تلاش ناموفق باطل شد. کد جدید دریافت کن." };
  }
  if (status !== "ok") {
    return { kind: "invalid" as const, error: "کد بازیابی نادرست یا منقضی است." };
  }
  const passwordHash = await hashPassword(params.newPassword);
  const { rows } = await (await database()).query<Pick<UserRow, "id" | "email" | "full_name" | "phone">>(`
    UPDATE users SET password_hash = $1, email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
    WHERE email = $2
    RETURNING id, email, full_name, phone
  `, [passwordHash, email]);
  const user = rows[0];
  if (!user) return { kind: "invalid" as const, error: "حساب کاربری پیدا نشد." };
  await revokeAllUserSessions(user.id);
  await createUserSession(user.id);
  return { kind: "ok" as const, user: { id: user.id, email: user.email, fullName: user.full_name, phone: user.phone } };
}
