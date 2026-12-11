import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';

const DB_NAME = 'epos_db';
const sqlite = new SQLiteConnection(CapacitorSQLite);
let db = null;

export async function initDatabase() {
  if (!(Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')) {
    return { mode: 'web-localStorage' };
  }
  if (db) return { mode: 'sqlite-android' };
  const conn = await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
  await conn.open();
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS master_items (
      id TEXT PRIMARY KEY,
      sku TEXT,
      name TEXT NOT NULL,
      category TEXT DEFAULT 'Umum',
      price REAL DEFAULT 0,
      stock REAL DEFAULT 0,
      unit TEXT DEFAULT 'Pcs'
    );
    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY,
      item_id TEXT,
      item_name TEXT,
      type TEXT,
      qty REAL,
      note TEXT,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      total REAL,
      payment_method TEXT,
      items_json TEXT,
      created_at TEXT
    );
  `);
  db = conn;
  return { mode: 'sqlite-android' };
}
