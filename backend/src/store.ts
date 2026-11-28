import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash, scrypt as rawScrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(rawScrypt);
export const digest = (s: string) => createHash('sha256').update(s).digest('hex');
export const token = () => randomBytes(32).toString('base64url');
export async function passwordHash(password: string, salt = token()) {
  const hash = await scrypt(password, salt, 64) as Buffer;
  return salt + ':' + hash.toString('hex');
}
export async function passwordMatches(password: string, stored: string) {
  const [salt, hex] = stored.split(':');
  const candidate = await passwordHash(password, salt!);
  return timingSafeEqual(Buffer.from(candidate.split(':')[1]!, 'hex'), Buffer.from(hex!, 'hex'));
}
export type User = { id: number; username: string; first: string; last: string; password: string };
export class Store {
  db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, first TEXT NOT NULL, last TEXT NOT NULL, password TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, csrf TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS backups(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, revision INTEGER NOT NULL, body TEXT NOT NULL, sha256 TEXT NOT NULL, updated INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS entitlements(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, issued INTEGER NOT NULL, expires INTEGER NOT NULL, months INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS codes(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, issued INTEGER NOT NULL, expires INTEGER NOT NULL, months INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
      PRAGMA user_version=1;`);
  }
  user(username: string) { return this.db.prepare('SELECT * FROM users WHERE username=?').get(username) as User | undefined; }
  session(raw: string) {
    return this.db.prepare(`SELECT u.*,s.csrf,s.expires AS session_expires FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>?`).get(digest(raw), Date.now()) as (User & {csrf: string; session_expires: number}) | undefined;
  }
  entitlement(id: number) {
    const row = this.db.prepare('SELECT * FROM entitlements WHERE user_id=?').get(id) as {issued: number; expires: number; months: number; revoked: number} | undefined;
    return row ? { active: !row.revoked && row.issued <= Date.now() && row.expires > Date.now(), reason: row.revoked ? 'revoked' : row.expires <= Date.now() ? 'expired' : row.issued > Date.now() ? 'future' : 'active', issuedAt: row.issued / 1000, expiresAt: row.expires / 1000, months: row.months } : {active: false, reason: 'missing'};
  }
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  close() { this.db.close(); }
}
export function calendarExpiry(issued: number, months: number) {
  const d = new Date(issued), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months);
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, end)); return d.getTime();
}
