const { existsSync, readFileSync } = require("node:fs");
const { resolve, dirname } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const ts = require("typescript");
const { loadEnvConfig } = require("@next/env");

const root = resolve(__dirname, "..");
loadEnvConfig(root, true);
const modules = new Map();

function load(file) {
  file = resolve(file);
  if (modules.has(file)) return modules.get(file);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const module = { exports: {} };
  new Function("require", "module", "exports", outputText)((name) => {
    if (name.startsWith("@/")) return load(resolve(root, "src", name.slice(2) + ".ts"));
    if (name.startsWith(".")) return load(resolve(dirname(file), name + ".ts"));
    return require(name);
  }, module, module.exports);
  modules.set(file, module.exports);
  return module.exports;
}

async function main() {
  const path = resolve(root, process.argv[2] || "data/campiq.sqlite");
  if (!existsSync(path)) throw new Error("The SQLite catalog file does not exist.");
  const source = new DatabaseSync(path, { readOnly: true });
  const loadLib = (name) => load(resolve(root, "src/lib", name + ".ts"));
  const { database, transaction } = loadLib("db");
  const { recordProducts } = loadLib("products");
  const { resultItems, mapCatalogSnapshot } = loadLib("catalog-cache");
  let requests = 0;
  let intents = 0;
  try {
    await transaction(async (client) => {
      for (const row of source.prepare("SELECT * FROM catalog_requests ORDER BY fetched_at").iterate()) {
        const { rowCount } = await client.query(`
          INSERT INTO catalog_requests (cache_key, request_json, response_json, fetched_at, last_read_at, refresh_at, job_at, attempts)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(cache_key) DO NOTHING
        `, [row.cache_key, row.request_json, row.response_json, row.fetched_at, row.last_read_at, row.refresh_at, row.job_at, row.attempts]);
        requests += rowCount ?? 0;
        if (row.response_json && row.fetched_at) {
          const request = JSON.parse(row.request_json);
          await recordProducts(client, mapCatalogSnapshot(request, resultItems(JSON.parse(row.response_json), request.endpoint)), Number(row.fetched_at));
        }
      }
      for (const row of source.prepare("SELECT * FROM catalog_intents WHERE expires_at > ?").iterate(Date.now())) {
        const { rowCount } = await client.query(`
          INSERT INTO catalog_intents (cache_key, intent_json, expires_at) VALUES ($1,$2,$3)
          ON CONFLICT(cache_key) DO NOTHING
        `, [row.cache_key, row.intent_json, row.expires_at]);
        intents += rowCount;
      }
    });
    console.log(`Imported ${requests} catalog requests and ${intents} search interpretations from SQLite.`);
  } finally {
    source.close();
    const pool = await database().catch(() => null);
    await pool?.end();
  }
}

main().catch((error) => {
  console.error("Catalog migration failed: " + error.message);
  process.exitCode = 1;
});
