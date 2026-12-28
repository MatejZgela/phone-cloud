import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { canonicalizeJson } from "./utils.js";

export function loadOrCreateSigningKeyPair(signingKeyPath, isMemoryDb) {
  if (isMemoryDb || signingKeyPath === ":memory:") {
    const pair = crypto.generateKeyPairSync("ed25519");
    const publicJwk = pair.publicKey.export({ format: "jwk" });
    const pubkeyFingerprint = crypto
      .createHash("sha256")
      .update(canonicalizeJson(publicJwk))
      .digest("hex")
      .slice(0, 16);
    return {
      privateKey: pair.privateKey,
      publicKey: pair.publicKey,
      publicJwk,
      pubkeyFingerprint,
      storage: "ephemeral",
    };
  }

  const targetPath = path.resolve(signingKeyPath);
  let privateKey;
  if (fs.existsSync(targetPath)) {
    const pem = fs.readFileSync(targetPath, "utf8");
    privateKey = crypto.createPrivateKey(pem);
  } else {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const pair = crypto.generateKeyPairSync("ed25519");
    const pem = pair.privateKey.export({ type: "pkcs8", format: "pem" });
    fs.writeFileSync(targetPath, pem, { encoding: "utf8", mode: 0o600 });
    privateKey = pair.privateKey;
  }

  const publicKey = crypto.createPublicKey(privateKey);
  const publicJwk = publicKey.export({ format: "jwk" });
  const pubkeyFingerprint = crypto
    .createHash("sha256")
    .update(canonicalizeJson(publicJwk))
    .digest("hex")
    .slice(0, 16);
  return {
    privateKey,
    publicKey,
    publicJwk,
    pubkeyFingerprint,
    storage: "file",
  };
}

export function initDatabase(dbPath) {
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS pings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sender TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS daily_salts (
      day TEXT PRIMARY KEY,
      salt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      path TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      returning_visitor_id TEXT,
      is_returning INTEGER DEFAULT 0,
      country TEXT,
      city TEXT,
      region TEXT,
      timezone TEXT,
      referer TEXT,
      ref_param TEXT,
      utm_source TEXT,
      utm_medium TEXT,
      utm_campaign TEXT,
      device_type TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_visits_created_at ON visits(created_at);
    CREATE INDEX IF NOT EXISTS idx_visits_vid ON visits(returning_visitor_id);

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      visitor_id TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      event_type TEXT NOT NULL,
      target TEXT,
      meta_json TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at);
  `);

  const pingColumns = new Set(
    db.prepare("PRAGMA table_info(pings)").all().map((col) => col.name),
  );
  const additivePingCols = [
    ["ping_id", "TEXT"],
    ["acked_at", "TEXT"],
    ["ack_reply", "TEXT"],
    ["prev_hash", "TEXT"],
    ["entry_hash", "TEXT"],
    ["receipt_json", "TEXT"],
    ["signature_b64", "TEXT"],
    ["ack_signature_b64", "TEXT"],
    ["edge_pop", "TEXT"],
  ];
  for (const [col, colType] of additivePingCols) {
    if (!pingColumns.has(col)) {
      db.exec(`ALTER TABLE pings ADD COLUMN ${col} ${colType};`);
    }
  }

  const visitColumns = new Set(
    db.prepare("PRAGMA table_info(visits)").all().map((col) => col.name),
  );
  const additiveVisitCols = [
    ["brief_code", "TEXT"],
    ["lens", "TEXT"],
  ];
  for (const [col, colType] of additiveVisitCols) {
    if (!visitColumns.has(col)) {
      db.exec(`ALTER TABLE visits ADD COLUMN ${col} ${colType};`);
    }
  }

  db.exec(`
    UPDATE pings
    SET ping_id = ping_id || '-' || id
    WHERE ping_id IS NOT NULL
      AND id NOT IN (
        SELECT MIN(id) FROM pings WHERE ping_id IS NOT NULL GROUP BY ping_id
      );
    DROP INDEX IF EXISTS idx_pings_ping_id;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_pings_ping_id_unique
      ON pings(ping_id) WHERE ping_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_visits_brief_code ON visits(brief_code);

    CREATE TABLE IF NOT EXISTS telemetry_samples (
      ts INTEGER PRIMARY KEY,
      load_1m REAL NOT NULL,
      mem_pct INTEGER NOT NULL,
      bat_pct INTEGER,
      bat_temp_c REAL
    );

    CREATE TABLE IF NOT EXISTS boot_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT DEFAULT CURRENT_TIMESTAMP,
      os_uptime_sec INTEGER NOT NULL,
      release TEXT,
      kind TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS node_records (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS hiring_briefs (
      code TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      role_lens TEXT NOT NULL,
      highlight_project TEXT,
      note TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      event_type TEXT NOT NULL,
      brief_code TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings(created_at);
  `);

  return db;
}

export function getNodeRecord(db, key, fallback = null) {
  try {
    const row = db
      .prepare("SELECT value_json FROM node_records WHERE key = ?")
      .get(key);
    if (!row?.value_json) return fallback;
    return JSON.parse(row.value_json);
  } catch {
    return fallback;
  }
}

export function setNodeRecord(db, key, value) {
  try {
    db.prepare(
      `INSERT INTO node_records (key, value_json, updated_at)
       VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = CURRENT_TIMESTAMP`,
    ).run(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function getActiveBrief(db, code) {
  const row = db
    .prepare(
      `SELECT code, label, role_lens AS roleLens, highlight_project AS highlightProject,
              note, created_at AS createdAt, expires_at AS expiresAt
       FROM hiring_briefs
       WHERE code = ? AND (expires_at IS NULL OR expires_at > datetime('now'))`,
    )
    .get(code);
  return row || null;
}

export function listBriefsWithFunnel(db) {
  return db
    .prepare(
      `SELECT b.code, b.label, b.role_lens AS roleLens,
              b.highlight_project AS highlightProject, b.note,
              b.created_at AS createdAt, b.expires_at AS expiresAt,
              (SELECT COUNT(*) FROM visits v
               WHERE v.brief_code = b.code AND v.created_at >= datetime('now', '-30 days')) AS visits30d,
              (SELECT COUNT(*) FROM bookings bk
               WHERE bk.brief_code = b.code AND bk.event_type = 'BOOKING_CREATED'
                 AND bk.created_at >= datetime('now', '-30 days')) AS bookings30d
       FROM hiring_briefs b
       ORDER BY b.created_at DESC
       LIMIT 50`,
    )
    .all()
    .map((row) => ({
      ...row,
      visits30d: Number(row.visits30d || 0),
      bookings30d: Number(row.bookings30d || 0),
    }));
}

export function pruneAnalyticsData(db, retentionDays) {
  const safeDays = Math.max(1, Math.floor(Number(retentionDays) || 90));
  const modifier = `-${safeDays} days`;
  const vRes = db
    .prepare("DELETE FROM visits WHERE created_at < datetime('now', ?)")
    .run(modifier);
  const eRes = db
    .prepare("DELETE FROM events WHERE created_at < datetime('now', ?)")
    .run(modifier);
  const bRes = db
    .prepare("DELETE FROM bookings WHERE created_at < datetime('now', ?)")
    .run(modifier);
  const pRes = db
    .prepare(
      `UPDATE pings
       SET sender = NULL, note = NULL, ack_reply = NULL
       WHERE created_at < datetime('now', ?)
         AND (sender IS NOT NULL OR note IS NOT NULL OR ack_reply IS NOT NULL)`,
    )
    .run(modifier);
  const sRes = db
    .prepare("DELETE FROM daily_salts WHERE day < date('now')")
    .run();
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const tRes = db
    .prepare("DELETE FROM telemetry_samples WHERE ts < ?")
    .run(sevenDaysAgoMs);
  return {
    deletedVisits: Number(vRes.changes || 0),
    deletedEvents: Number(eRes.changes || 0),
    deletedBookings: Number(bRes.changes || 0),
    scrubbedPings: Number(pRes.changes || 0),
    deletedSalts: Number(sRes.changes || 0),
    deletedSamples: Number(tRes.changes || 0),
  };
}
