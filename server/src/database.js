import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(path = './data/funmov.sqlite') {
  if (path !== ':memory:') mkdirSync(dirname(resolve(path)), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
      slug TEXT NOT NULL UNIQUE, port INTEGER NOT NULL UNIQUE, state TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'docker'
    ) STRICT;
  `);
  if (!db.prepare('PRAGMA table_info(games)').all().some(({ name }) => name === 'provider')) {
    db.exec("ALTER TABLE games ADD COLUMN provider TEXT NOT NULL DEFAULT 'docker'");
  }
  if (!db.prepare('PRAGMA table_info(users)').all().some(({ name }) => name === 'username')) {
    db.exec('ALTER TABLE users ADD COLUMN username TEXT');
  }
  const columns = db.prepare('PRAGMA table_info(games)').all();
  for (const [name, definition] of Object.entries({
    plan: "TEXT NOT NULL DEFAULT 'free'",
    checkout_id: 'TEXT',
    subscription_id: 'TEXT',
    customer_id: 'TEXT',
    billing_status: 'TEXT',
  })) {
    if (!columns.some((column) => column.name === name)) db.exec(`ALTER TABLE games ADD COLUMN ${name} ${definition}`);
  }
  if (db.prepare("SELECT sql FROM sqlite_master WHERE name = 'games'").get().sql.includes('user_id TEXT NOT NULL UNIQUE')) {
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE games_multi (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
        slug TEXT NOT NULL UNIQUE, port INTEGER NOT NULL UNIQUE, state TEXT NOT NULL,
        provider TEXT NOT NULL DEFAULT 'docker', plan TEXT NOT NULL DEFAULT 'free',
        checkout_id TEXT, subscription_id TEXT, customer_id TEXT, billing_status TEXT
      ) STRICT;
      INSERT INTO games_multi SELECT id,user_id,slug,port,state,provider,plan,checkout_id,subscription_id,customer_id,billing_status FROM games;
      DROP TABLE games;
      ALTER TABLE games_multi RENAME TO games;
      CREATE INDEX games_user_id ON games(user_id);
      COMMIT;
    `);
  }
  const gameColumns = db.prepare('PRAGMA table_info(games)').all();
  if (!gameColumns.some(({ name }) => name === 'payment_provider')) {
    db.exec("ALTER TABLE games ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'stripe'; ALTER TABLE games ADD COLUMN paid_until INTEGER");
  }
  // Added after the games_multi rebuild above, which copies a fixed column list.
  if (!gameColumns.some(({ name }) => name === 'kind')) {
    db.exec("ALTER TABLE games ADD COLUMN kind TEXT NOT NULL DEFAULT 'survival'");
  }
  // RAM (GB) and player limit chosen by the admin; NULL means "use the plan's".
  if (!gameColumns.some(({ name }) => name === 'ram')) {
    db.exec('ALTER TABLE games ADD COLUMN ram REAL; ALTER TABLE games ADD COLUMN players INTEGER');
  }
  return db;
}
