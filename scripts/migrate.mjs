// Applies database changes in supabase/migrations/*.sql, in filename order, each exactly once.
// Applied files are recorded in the table public._migrations.
//
// Usage:  npm run db:migrate
// Needs POSTGRES_URL_NON_POOLING in .env.local (Vercel's Supabase integration provides it;
// copy it to this computer with: npx vercel env pull .env.local).

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const url = process.env.POSTGRES_URL_NON_POOLING;
if (!url) {
  console.error("POSTGRES_URL_NON_POOLING is not set. Run: npx vercel env pull .env.local");
  process.exit(1);
}

// Supabase requires an encrypted connection. Its certificate is signed by Supabase's own
// authority, which Node doesn't know, so we encrypt without verifying that authority.
const connectionString = url.replace(/[?&]sslmode=[^&]*/g, "");
const client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false } });

const dir = path.resolve("supabase/migrations");
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

await client.connect();
try {
  await client.query(`
    create table if not exists public._migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    );
    alter table public._migrations enable row level security;
    revoke all on public._migrations from anon, authenticated;
  `);
  const { rows } = await client.query("select name from public._migrations");
  const applied = new Set(rows.map((r) => r.name));

  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(path.join(dir, file), "utf8");
    process.stdout.write(`Applying ${file} ... `);
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into public._migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log("done");
      count++;
    } catch (err) {
      await client.query("rollback");
      console.log("FAILED");
      throw err;
    }
  }
  console.log(count ? `${count} migration(s) applied.` : "Database is already up to date.");
} finally {
  await client.end();
}
