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
  return db;
}
