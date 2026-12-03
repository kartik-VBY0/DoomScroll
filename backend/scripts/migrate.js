/**
 * Runs node-pg-migrate against the database.
 *
 *   npm run migrate up          # apply pending migrations
 *   npm run migrate down        # roll back the last migration
 *   npm run migrate create name # new SQL migration
 *
 * Migrations need a session connection (advisory lock, DDL). Set DATABASE_MIGRATION_URL
 * to a direct / session-mode URL. If it is unset and DATABASE_URL points at Supabase's
 * transaction pooler (:6543), the session pooler (:5432) on the same host is used.
 */
require("dotenv").config({ quiet: true });
const { spawnSync } = require("child_process");
const path = require("path");

function resolveMigrationUrl() {
  if (process.env.DATABASE_MIGRATION_URL) return process.env.DATABASE_MIGRATION_URL;
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    console.error("DATABASE_URL or DATABASE_MIGRATION_URL must be set");
    process.exit(1);
  }
  const url = new URL(raw);
  url.searchParams.delete("pgbouncer");
  if (url.hostname.endsWith("pooler.supabase.com") && url.port === "6543") {
    url.port = "5432";
    console.log("Using Supabase session pooler (:5432) for migrations.");
  }
  return url.toString();
}

const args = process.argv.slice(2);
const isCreate = args[0] === "create";
const bin = path.join(__dirname, "..", "node_modules", "node-pg-migrate", "bin", "node-pg-migrate.js");

const cliArgs = [bin, ...args, "--migrations-dir", path.join(__dirname, "..", "migrations")];
if (isCreate) {
  cliArgs.push("--migration-file-language", "sql");
} else {
  cliArgs.push("--database-url-var", "MIGRATION_DATABASE_URL", "--check-order");
}

const result = spawnSync(process.execPath, cliArgs, {
  stdio: "inherit",
  env: {
    ...process.env,
    MIGRATION_DATABASE_URL: isCreate ? "" : resolveMigrationUrl(),
    PGSSLMODE: process.env.PGSSLMODE || "no-verify",
  },
});
process.exit(result.status ?? 1);
