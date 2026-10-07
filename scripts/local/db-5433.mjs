// Starts this project's local PostgreSQL on port 5433 (5432 is taken by another project's PostgreSQL service).
// Uses the same data folder as .localdb/start.mjs. Keep the window open; Ctrl+C stops it.
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const { default: EmbeddedPostgres } = await import(pathToFileURL(root + ".localdb/node_modules/embedded-postgres/dist/index.js").href);
const dir = root + ".localdb/data";
if (!fs.existsSync(dir + "/PG_VERSION")) throw new Error("No local database in .localdb/data yet: run .localdb/start.mjs once first.");

const pg = new EmbeddedPostgres({ databaseDir: dir, user: "jamrex", password: "jamrex", port: 5433, persistent: true });
await pg.start();
console.log("PostgreSQL ready on localhost:5433 (db jamrex_miniyeh, user/pass jamrex)");

const stop = async () => { await pg.stop(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
