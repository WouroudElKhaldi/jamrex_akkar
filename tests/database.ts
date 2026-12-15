import { execSync } from "node:child_process";

// The tests empty their database, so they only ever run on one whose name ends in "_test".
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith("_test")) throw new Error('Set TEST_DATABASE_URL to a PostgreSQL database whose name ends in "_test".');
  process.env.DATABASE_URL = url;
  execSync("npx prisma migrate deploy", { env: process.env, stdio: ["ignore", "ignore", "inherit"] });
}
