import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type DB = Database.Database;

const g = globalThis as unknown as { __sdDb?: DB };

export function repoRoot(): string {
  return process.cwd();
}

export function schemaSql(): string {
  return fs.readFileSync(path.join(repoRoot(), "db", "schema.sql"), "utf8");
}

export function dbPath(): string {
  return process.env.SD_DB_PATH || path.join(repoRoot(), "data", "singles.db");
}

/** Open a database and create the schema if the file is new. */
export function openDb(file: string = dbPath()): DB {
  const isNew = file === ":memory:" || !fs.existsSync(file);
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  if (isNew) {
    db.exec(schemaSql());
    seedLocations(db);
  }
  return db;
}

export function seedLocations(db: DB) {
  const ins = db.prepare(
    "INSERT OR IGNORE INTO locations (id, name, address) VALUES (?, ?, ?)",
  );
  ins.run("WV", "West Village", "96 Christopher St, New York, NY 10014");
  ins.run("UWS", "Upper West Side", "185 W 80th St, New York, NY 10024");
}

export function getDb(): DB {
  if (!g.__sdDb) g.__sdDb = openDb();
  return g.__sdDb;
}

/** Tests and scripts can point the app at a specific database. */
export function setDb(db: DB) {
  g.__sdDb = db;
}

export function closeDb() {
  g.__sdDb?.close();
  g.__sdDb = undefined;
}

export const LOCATION_NAMES: Record<string, string> = {
  WV: "West Village",
  UWS: "Upper West Side",
};

export function nowIso(): string {
  return new Date().toISOString();
}
