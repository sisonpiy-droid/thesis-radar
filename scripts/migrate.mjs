#!/usr/bin/env node
// Project Ascension V4 — Multi-Version Neon/PostgreSQL Migration Runner
// Applies all SQL migrations in db/migrations/*.sql in deterministic sorted order.
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.log(
    '[db:migrate] DATABASE_URL not set. Local dev/test initializes normalized SQLite (0002 + 0003 V4 schema) automatically. Set DATABASE_URL (e.g., Neon PostgreSQL) to apply PostgreSQL migrations.'
  );
  process.exit(0);
}

const isLocal = databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');
const isNeon = databaseUrl.includes('.neon.tech') || databaseUrl.includes('sslmode=require');

const pool = new Pool({
  connectionString: databaseUrl,
  max: Number(process.env.PG_POOL_MAX || 5),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  ssl: isLocal ? undefined : { rejectUnauthorized: isNeon ? true : false },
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
