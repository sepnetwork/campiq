import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "./db";

const SESSION_COOKIE = "campiq_admin_session";
const SESSION_SECONDS = 12 * 60 * 60;
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/admin" };

function credentials() {
  const user = process.env.CAMPIQ_ADMIN_USERNAME?.trim();
  const password = process.env.CAMPIQ_ADMIN_PASSWORD;
  return user && password && password.length >= 14 ? { user, password } : null;
}

function equal(left: string, right: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(left), digest(right));
}

function tokenHash(token: string, password: string) {
  return createHmac("sha256", password).update(token).digest("hex");
}

export async function adminUser() {
  const config = credentials();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!config || !token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { rows } = await (await database()).query<{ user_name: string }>(
    "SELECT user_name FROM admin_sessions WHERE token_hash = $1 AND user_name = $2 AND expires_at > now()",
    [tokenHash(token, config.password), config.user],
  );
  return rows[0]?.user_name ?? null;
}

export async function requireAdmin() {
  const user = await adminUser();
  if (!user) redirect("/admin/login");
  return user;
}

export async function loginAdmin(user: string, password: string) {
  const config = credentials();
  if (!config || user.length > 120 || password.length > 512) return false;
  const db = await database();
  const { rows } = await db.query<{ attempts: number }>(`
    INSERT INTO admin_login_limit (name, attempts, reset_at)
    VALUES ('admin', 1, now() + interval '10 minutes')
    ON CONFLICT(name) DO UPDATE SET
      attempts = CASE WHEN admin_login_limit.reset_at <= now() THEN 1 ELSE least(admin_login_limit.attempts + 1, 1000) END,
      reset_at = CASE WHEN admin_login_limit.reset_at <= now() THEN EXCLUDED.reset_at ELSE admin_login_limit.reset_at END
    RETURNING attempts
  `);
  const userMatches = equal(user, config.user);
  const passwordMatches = equal(password, config.password);
  if (!userMatches || !passwordMatches || rows[0].attempts > 10) return false;
  await db.query("DELETE FROM admin_login_limit WHERE name = 'admin'");
  await db.query("DELETE FROM admin_sessions WHERE expires_at <= now()");
  const token = randomBytes(32).toString("hex");
  await db.query("INSERT INTO admin_sessions (token_hash, user_name, expires_at) VALUES ($1, $2, $3)",
    [tokenHash(token, config.password), config.user, new Date(Date.now() + SESSION_SECONDS * 1000)]);
  (await cookies()).set(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_SECONDS });
  return true;
}

export async function logoutAdmin() {
  const jar = await cookies();
  const config = credentials();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (config && token) {
    await (await database()).query("DELETE FROM admin_sessions WHERE token_hash = $1", [tokenHash(token, config.password)]);
  }
  jar.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}
