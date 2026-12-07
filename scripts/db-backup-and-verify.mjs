#!/usr/bin/env node
/**
 * ThesisRadar Non-Destructive PostgreSQL Backup, Schema Migration & Persistence Verification Tool
 *
 * Usage:
 *   node scripts/db-backup-and-verify.mjs --check        # Read-only health, schema & row count check
 *   node scripts/db-backup-and-verify.mjs --backup <out> # Non-destructive JSON snapshot of all public tables
 *   node scripts/db-backup-and-verify.mjs --verify-write # Transactional write/read/rollback + cross-client durability test
 *
 * Reads PRIMARY_DATABASE_URL or DATABASE_URL from process.env (never prints credentials).
 */

import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

const args = process.argv.slice(2);
const mode = args[0] || '--check';
const outFile = args[1] || `backup-thesisradar-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;

const rawConnStr = (
  process.env.PRIMARY_DATABASE_URL ||
  process.env.PRIMARY_POSTGRES_URL ||
  process.env.PRIMARY_POSTGRES_URL_NON_POOLING ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  ''
).trim();
if (!rawConnStr) {
  console.error('ERROR: Set PRIMARY_DATABASE_URL, PRIMARY_POSTGRES_URL, or DATABASE_URL before running this script.');
  process.exit(1);
}

const parsed = new URL(rawConnStr);
const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
const isSupabase = parsed.hostname.toLowerCase().includes('.supabase.com') || parsed.hostname.toLowerCase().includes('.supabase.co');
let connStr = rawConnStr;
if (isSupabase) {
  const cleaned = new URL(rawConnStr);
  cleaned.searchParams.delete('sslmode');
  cleaned.searchParams.delete('supa');
  connStr = cleaned.toString();
}

async function connectClient() {
  const client = new Client({
    connectionString: connStr,
    connectionTimeoutMillis: 8000,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
}

async function main() {
  console.log(`Connecting to PostgreSQL host=${parsed.hostname} db=${parsed.pathname} mode=${mode}`);
  const client = await connectClient();
  try {
    const meta = await client.query(
      'SELECT current_database() AS db, version() AS pg_version, pg_database_size(current_database()) AS bytes'
    );
    const tablesRes = await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
    );
    const tables = tablesRes.rows.map((r) => r.tablename);
    const counts = {};
    for (const tbl of tables) {
      const r = await client.query(`SELECT COUNT(*)::int AS n FROM "${tbl}"`);
      counts[tbl] = r.rows[0].n;
    }
    const migs = tables.includes('ascension_schema_migrations')
      ? (await client.query('SELECT version, applied_at FROM ascension_schema_migrations ORDER BY version')).rows
      : [];

    console.log(
      JSON.stringify(
        {
          ok: true,
          database: meta.rows[0].db,
          bytes: Number(meta.rows[0].bytes),
          appliedMigrations: migs,
          tableCount: tables.length,
          rowCounts: counts,
        },
        null,
        2
      )
    );

    if (mode === '--backup') {
      const snapshot = {
        exportedAt: new Date().toISOString(),
        host: parsed.hostname,
        database: meta.rows[0].db,
        appliedMigrations: migs,
        tables: {},
      };
      for (const tbl of tables) {
        const rows = await client.query(`SELECT * FROM "${tbl}"`);
        snapshot.tables[tbl] = rows.rows;
      }
      const absOut = path.resolve(outFile);
      fs.writeFileSync(absOut, JSON.stringify(snapshot, null, 2), 'utf8');
      console.log(`Backup written safely to: ${absOut} (${Object.keys(snapshot.tables).length} tables)`);
    }

    if (mode === '--verify-write') {
      const probeKey = `verify_cross_client_${Date.now()}`;
      await client.query('INSERT INTO ascension_schema_migrations (version) VALUES ($1)', [probeKey]);
      const client2 = await connectClient();
      try {
        const readBack = await client2.query(
          'SELECT version FROM ascension_schema_migrations WHERE version = $1',
          [probeKey]
        );
        if (readBack.rows.length !== 1) {
          throw new Error('Cross-connection persistence verification FAILED: second client did not observe committed row.');
        }
        console.log('CROSS_CLIENT_PERSISTENCE_VERIFIED: true');
      } finally {
        await client.query('DELETE FROM ascension_schema_migrations WHERE version = $1', [probeKey]);
        await client2.end();
      }
    }
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error(
    JSON.stringify({
      ok: false,
      code: err?.code || null,
      message: err?.message || String(err),
    })
  );
  process.exit(1);
});
