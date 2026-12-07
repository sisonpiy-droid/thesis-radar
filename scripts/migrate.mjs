#!/usr/bin/env node
// Project Ascension V4 — Multi-Version Neon/PostgreSQL Migration Runner
// Applies all SQL migrations in db/migrations/*.sql in deterministic sorted order.
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const rawDatabaseUrl = (
  process.env.PRIMARY_DATABASE_URL ||
  process.env.PRIMARY_POSTGRES_URL_NON_POOLING ||
  process.env.PRIMARY_POSTGRES_URL ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  ''
).trim();
if (!rawDatabaseUrl) {
  console.log(
    '[db:migrate] No PostgreSQL URL configured. Local dev/test initializes normalized SQLite (0002 + 0003 V4 schema) automatically. Set PRIMARY_POSTGRES_URL or DATABASE_URL to apply PostgreSQL migrations.'
  );
  process.exit(0);
}

let databaseUrl = rawDatabaseUrl;
let hostname = '';
try {
  const u = new URL(rawDatabaseUrl);
  hostname = u.hostname.toLowerCase();
  if (hostname.includes('.supabase.com') || hostname.includes('.supabase.co')) {
    u.searchParams.delete('sslmode');
    u.searchParams.delete('supa');
    databaseUrl = u.toString();
  }
} catch {
  // leave rawDatabaseUrl as-is
}

const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
const isNeon = hostname.includes('.neon.tech');

const pool = new Pool({
  connectionString: databaseUrl,
  max: Number(process.env.PG_POOL_MAX || 5),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  ssl: isLocal ? undefined : { rejectUnauthorized: isNeon },
});

const migrationsDir = path.join(process.cwd(), 'db', 'migrations');
// Apply V3 normalized schema + V4 institutional intelligence schema (skip deprecated V2 0001 JSON-blob schema)
const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql') && !f.startsWith('0001_'))
  .sort();

try {
  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    const sqlPath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(sqlPath, 'utf-8');
    console.log(`[db:migrate] Applying ${file}...`);
    await pool.query(sql);
    console.log(`[db:migrate] Applied ${version}.`);
  }
  const res = await pool.query('SELECT version, applied_at FROM ascension_schema_migrations ORDER BY version ASC');
  console.log('[db:migrate] Recorded migrations:', res.rows);
} finally {
  await pool.end();
}
