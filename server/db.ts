// PostgreSQL. With DATABASE_URL set, Basil uses that server. Without it, it runs PostgreSQL inside this process, for trying Basil on one computer.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import type { Config } from './config.ts';

export type Row = Record<string, any>;
export interface Sql {
  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Sql {
  /** Runs one change at a time, so reading something and then writing it back is always safe. */
  tx<T>(work: (sql: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** An error whose message is meant for the person using Basil. */
export class Problem extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Add new steps at the end. Never edit one that has already run somewhere.
const MIGRATIONS = [
  `CREATE TABLE users (id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, password text NOT NULL, role text NOT NULL CHECK (role IN ('admin', 'user')), color text NOT NULL, off boolean NOT NULL DEFAULT false, at timestamptz NOT NULL DEFAULT now());
   CREATE TABLE sessions (hash text PRIMARY KEY, user_id text NOT NULL REFERENCES users (id), expires timestamptz NOT NULL);
   CREATE TABLE links (hash text PRIMARY KEY, kind text NOT NULL, user_id text REFERENCES users (id), expires timestamptz NOT NULL);
   CREATE TABLE agents (id text PRIMARY KEY, name text NOT NULL, hash text NOT NULL UNIQUE, perms jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now(), used timestamptz);
   CREATE TABLE docs (seq bigserial, coll text NOT NULL, owner text NOT NULL, id text NOT NULL, data jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (coll, owner, id));
   CREATE TABLE seen (key text PRIMARY KEY);
   CREATE TABLE outbox (id bigserial PRIMARY KEY, ticket text NOT NULL UNIQUE, tries integer NOT NULL DEFAULT 0, due timestamptz NOT NULL)`,
  // Version 5: teams, and what each person may see and change. An invite carries both.
  `ALTER TABLE users ADD COLUMN team text NOT NULL DEFAULT 'design', ADD COLUMN access jsonb;
   ALTER TABLE links ADD COLUMN gives jsonb`,
  // Version 8: each person's own Spotify account. `token` is encrypted.
  `CREATE TABLE spotify (user_id text PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE, token text NOT NULL)`,
  // Version 15: the character people chose as their picture.
  `ALTER TABLE users ADD COLUMN face text`,
];
const LOCK = 'SELECT pg_advisory_xact_lock(724100)';

export async function openDb(cfg: Config): Promise<Db> {
  const db = cfg.databaseUrl ? external(cfg.databaseUrl) : await builtIn(cfg);
  await db.tx(async (sql) => {
    await sql.query('CREATE TABLE IF NOT EXISTS migrations (version integer PRIMARY KEY)');
    const [row] = await sql.query('SELECT coalesce(max(version), 0)::int AS at FROM migrations');
    for (let v = row!.at; v < MIGRATIONS.length; v++) {
      for (const statement of MIGRATIONS[v]!.split(';')) await sql.query(statement);
      await sql.query('INSERT INTO migrations VALUES ($1)', [v + 1]);
    }
  });
  return db;
}

function external(connectionString: string): Db {
  const pool = new pg.Pool({ connectionString });
  pool.on('error', (e) => console.error('database', e.message));
  return {
    query: async <T extends Row>(text: string, params?: unknown[]) => (await pool.query<T>(text, params)).rows,
    async tx(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(LOCK);
        const out = await work({
          query: async <T extends Row>(text: string, params?: unknown[]) => (await client.query<T>(text, params)).rows,
        });
        await client.query('COMMIT');
        return out;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function builtIn(cfg: Config): Promise<Db> {
  if (!cfg.memory) fs.mkdirSync(cfg.dataDir, { recursive: true });
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = await PGlite.create(cfg.memory ? 'memory://' : path.join(cfg.dataDir, 'postgres'));
  return {
    query: async <T extends Row>(text: string, params?: unknown[]) => (await lite.query<T>(text, params)).rows,
    tx: (work) =>
      lite.transaction((t) =>
        work({ query: async <T extends Row>(text: string, params?: unknown[]) => (await t.query<T>(text, params)).rows }),
      ),
    close: () => lite.close(),
  };
}
