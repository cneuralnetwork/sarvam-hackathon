/* Postgres. With DATABASE_URL it uses that server; without, an embedded Postgres in .data/db, so there is nothing to install. */
import { mkdirSync } from 'node:fs';
import { env } from './env';

type Row = Record<string, any>;
export type Db = <T extends Row = Row>(sql: string, args?: unknown[]) => Promise<T[]>;
type Pool = { query: Db; tx: <T>(fn: (q: Db) => Promise<T>) => Promise<T> };

const SCHEMA = `
create table if not exists users (id text primary key, created timestamptz not null default now());
create table if not exists sessions (token text primary key, user_id text not null references users on delete cascade, created timestamptz not null default now());
create table if not exists codes (code text primary key, user_id text not null references users on delete cascade, expires timestamptz not null);
create table if not exists moms (user_id text primary key references users on delete cascade, data jsonb not null, voice_id text, sample bytea);
create table if not exists recipes (user_id text not null references users on delete cascade, id text not null, data jsonb not null, created timestamptz not null default now(), primary key (user_id, id));
create table if not exists calls (
  id text primary key, user_id text not null references users on delete cascade,
  mode text not null, route text not null, title text not null, recipe_id text, asked jsonb not null default '[]',
  answers jsonb not null default '[]', status text not null default 'ringing', clips text not null default 'none',
  attempt_id text, interaction_id text, result jsonb, error text, tries int not null default 0,
  lease timestamptz, checked timestamptz, created timestamptz not null default now(), ended timestamptz);
create index if not exists calls_open on calls (status, clips);
create index if not exists calls_user on calls (user_id, created);
create table if not exists clips (id text primary key, user_id text not null references users on delete cascade, call_id text, audio bytea not null);
create table if not exists speech (key text primary key, user_id text not null references users on delete cascade, mime text not null, audio bytea not null);
create table if not exists links (token text primary key, user_id text not null references users on delete cascade, kind text not null, target jsonb not null, expires timestamptz not null);
create table if not exists scans (id text primary key, user_id text not null references users on delete cascade, status text not null, job_id text, language text not null, data jsonb, error text, tries int not null default 0, lease timestamptz, created timestamptz not null default now());
create table if not exists callbacks (user_id text not null references users on delete cascade, title text not null, target jsonb not null, due timestamptz not null, primary key (user_id, title));
create table if not exists usage (key text not null, day date not null, n int not null, primary key (key, day));
`;

async function connect(): Promise<Pool> {
  const url = env.databaseUrl();
  if (url) {
    const { Pool: PgPool } = await import('pg');
    const pool = new PgPool({ connectionString: url, max: 8 });
    // An idle connection dropping is normal. Without a listener it would stop the server.
    pool.on('error', (e) => console.error('Database connection dropped:', e.message));
    await pool.query(SCHEMA);
    return {
      query: async (sql, args) => (await pool.query(sql, args as any[])).rows,
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query('begin');
          const out = await fn(async (sql, args) => (await c.query(sql, args as any[])).rows);
          await c.query('commit');
          return out;
        } catch (e) {
          await c.query('rollback').catch(() => {});
          throw e;
        } finally {
          c.release();
        }
      },
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  mkdirSync(env.dataDir(), { recursive: true });
  const lite = await PGlite.create(env.dataDir());
  await lite.exec(SCHEMA);
  return {
    query: async (sql, args) => (await lite.query(sql, args as any[])).rows as any,
    tx: (fn) => lite.transaction((t) => fn(async (sql, args) => (await t.query(sql, args as any[])).rows as any)) as any,
  };
}

// Kept on globalThis so code reloads and separate bundles share one connection.
const shared = globalThis as unknown as { __andaazDb?: Promise<Pool> };
const pool = () => (shared.__andaazDb ??= connect().catch((e) => { shared.__andaazDb = undefined; throw e; }));

export const db: Db = async (sql, args) => (await pool()).query(sql, args);
export const tx = async <T>(fn: (q: Db) => Promise<T>) => (await pool()).tx(fn);
