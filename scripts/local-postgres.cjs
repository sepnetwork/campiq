const { spawnSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { appendFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");

const root = resolve(__dirname, "..");
const directory = join(root, "data", "postgres-local");
const config = join(root, ".env.local");
const bin = process.env.CAMPIQ_POSTGRES_BIN || "C:/Program Files/PostgreSQL/18/bin";
const port = "55432";
const windows = process.platform === "win32" ? ".exe" : "";

function run(name, args, extra = {}) {
  const command = join(bin, name + windows);
  return spawnSync(command, args, { stdio: "inherit", windowsHide: true, ...extra });
}

function requireSuccess(result, description) {
  if (result.status !== 0) throw new Error(description + (result.error ? ": " + result.error.message : "."));
}

function launch() {
  const status = run("pg_ctl", ["status", "-D", directory], { stdio: "ignore" });
  if (status.status === 0) return;
  requireSuccess(run("pg_ctl", [
    "start", "-w", "-D", directory, "-l", join(root, "data", "postgres.log"),
    "-o", `-h 127.0.0.1 -p ${port}`,
  ]), "Could not start Campiq PostgreSQL");
}

function setup() {
  const current = existsSync(config) ? readFileSync(config, "utf8") : "";
  const shared = existsSync(join(root, ".env")) ? readFileSync(join(root, ".env"), "utf8") : "";
  if (/^[ \t]*DATABASE_URL[ \t]*=[ \t]*[^\s#]+/m.test(current + "\n" + shared) || process.env.DATABASE_URL) {
    if (existsSync(join(directory, "PG_VERSION")) && current.includes("127.0.0.1:" + port + "/campiq")) launch();
    console.log("A DATABASE_URL is already configured. Campiq will use that database.");
    return;
  }
  mkdirSync(join(root, "data"), { recursive: true });
  const pending = join(root, "data", ".postgres-setup.json");
  if (!existsSync(pending)) {
    writeFileSync(pending, JSON.stringify({
      serverPassword: randomBytes(24).toString("hex"),
      appPassword: randomBytes(24).toString("hex"),
    }), { flag: "wx", mode: 0o600 });
  }
  const { serverPassword, appPassword } = JSON.parse(readFileSync(pending, "utf8"));
  if (![serverPassword, appPassword].every((password) => /^[a-f0-9]{48}$/.test(password))) {
    throw new Error("Local PostgreSQL setup credentials are invalid.");
  }
  if (!existsSync(join(directory, "PG_VERSION"))) {
    const passwordFile = join(root, "data", ".postgres-init-password");
    writeFileSync(passwordFile, serverPassword + "\n", { mode: 0o600 });
    try {
      requireSuccess(run("initdb", [
        "-D", directory, "-U", "campiq_owner", "--pwfile=" + passwordFile,
        "--auth=scram-sha-256", "--encoding=UTF8", "--no-locale",
      ]), "Could not initialize Campiq PostgreSQL");
    } finally {
      unlinkSync(passwordFile);
    }
  }
  launch();
  const connection = { env: { ...process.env, PGPASSWORD: serverPassword } };
  const args = ["-w", "-h", "127.0.0.1", "-p", port, "-U", "campiq_owner", "-d", "postgres", "-v", "ON_ERROR_STOP=1"];
  const provision = run("psql", args, {
    ...connection, stdio: ["pipe", "ignore", "pipe"], encoding: "utf8",
    input: `SELECT 'CREATE ROLE campiq_app LOGIN PASSWORD ''${appPassword}''' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='campiq_app')\n\\gexec\nSELECT 'CREATE DATABASE campiq OWNER campiq_app' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname='campiq')\n\\gexec\n`,
  });
  if (provision.status !== 0) throw new Error("Could not create the Campiq database role.");
  const settings = [`DATABASE_URL=postgresql://campiq_app:${appPassword}@127.0.0.1:${port}/campiq`];
  if (!/^\s*CAMPIQ_ADMIN_USERNAME\s*=/m.test(current + "\n" + shared)) settings.push("CAMPIQ_ADMIN_USERNAME=admin");
  if (!/^\s*CAMPIQ_ADMIN_PASSWORD\s*=\s*\S+/m.test(current + "\n" + shared)) settings.push(`CAMPIQ_ADMIN_PASSWORD=${randomBytes(24).toString("base64url")}`);
  appendFileSync(config, "\n# Local Campiq PostgreSQL\n" + settings.join("\n") + "\n", { mode: 0o600 });
  unlinkSync(pending);
  console.log("Local database and admin settings were saved to .env.local.");
}

try {
  setup();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
