// Deletes the SQLite file and recreates it from db/schema.sql.
// (Rows in events cannot be deleted; the triggers forbid it.)
import fs from "node:fs";
import { dbPath, openDb } from "@/lib/db";

const file = dbPath();
for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
openDb(file).close();
console.log(`Recreated ${file}`);
