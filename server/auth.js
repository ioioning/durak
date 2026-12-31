const crypto = require('node:crypto');
const { db } = require('./db');

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password, salt, expected) {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function makeToken() {
  return crypto.randomBytes(32).toString('hex');
}

function makePlayerId() {
  // Short readable public ID
  const n = crypto.randomInt(100000, 999999);
  return `D${n}`;
}

function cleanUsername(name) {
  return String(name || '').trim();
}

function validateUsername(name) {
  if (name.length < 3 || name.length > 20) return 'Имя должно быть от 3 до 20 символов.';
  if (!/^[a-zA-Z0-9а-яА-ЯёЁ_ -]+$/.test(name)) return 'Имя содержит недопустимые символы.';
  return null;
}

function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 6 || pw.length > 72) return 'Пароль должен быть от 6 до 72 символов.';
  return null;
}

function publicUser(userRow) {
  if (!userRow) return null;
  const stats = db.prepare('SELECT * FROM stats WHERE user_id = ?').get(userRow.id);
  return {
    id: userRow.id,
    playerId: userRow.player_id,
    username: userRow.username,
    avatar: userRow.avatar || '',
    avatarFrame: userRow.avatar_frame || 'default',
    bio: userRow.bio || '',
    coins: userRow.coins,
    createdAt: userRow.created_at,
    stats: stats ? {
      rating: stats.rating,
      ratingPodkidnoy: stats.rating_podkidnoy,
      ratingPerevodnoy: stats.rating_perevodnoy,
      level: stats.level,
      xp: stats.xp,
      gamesPlayed: stats.games_played,
      wins: stats.wins,
      losses: stats.losses,
      winRate: stats.games_played ? Math.round((stats.wins / stats.games_played) * 100) : 0,
    } : null,
  };
}

function createUser(username, password) {
  const uErr = validateUsername(username);
  if (uErr) throw new Error(uErr);
  const pErr = validatePassword(password);
  if (pErr) throw new Error(pErr);
  const existing = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username);
  if (existing) throw new Error('Это имя уже занято.');

  const { hash, salt } = hashPassword(password);
  let playerId = makePlayerId();
  // ensure unique
  for (let i = 0; i < 10; i++) {
    const taken = db.prepare('SELECT 1 FROM users WHERE player_id = ?').get(playerId);
    if (!taken) break;
    playerId = makePlayerId();
  }

  const info = db.prepare(
    'INSERT INTO users (username, password_hash, salt, player_id) VALUES (?, ?, ?, ?)'
  ).run(username, hash, salt, playerId);
  const userId = Number(info.lastInsertRowid);
  db.prepare('INSERT INTO stats (user_id) VALUES (?)').run(userId);
  db.prepare('INSERT INTO settings (user_id) VALUES (?)').run(userId);
  // give default inventory
  const defaults = ['avatar_caramel', 'frame_none', 'table_classic', 'back_classic'];
  const inv = db.prepare('INSERT OR IGNORE INTO inventory (user_id, item_id, equipped) VALUES (?, ?, 1)');
  const pur = db.prepare('INSERT OR IGNORE INTO purchases (user_id, item_id) VALUES (?, ?)');
  for (const itemId of defaults) { inv.run(userId, itemId); pur.run(userId, itemId); }
  return userId;
}

function createSession(userId) {
  const token = makeToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString().slice(0, 19).replace('T', ' ');
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
  return { token, expiresAt };
}

function getUserBySession(token) {
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.* FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > datetime('now')
  `).get(token);
  return row || null;
}

function deleteSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function authenticate(username, password) {
  const row = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(cleanUsername(username));
  if (!row) return null;
  if (!verifyPassword(password, row.salt, row.password_hash)) return null;
  return row;
}

function getUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) || null;
}

function getUserByPlayerId(playerId) {
  return db.prepare('SELECT * FROM users WHERE player_id = ? COLLATE NOCASE').get(String(playerId || '').trim()) || null;
}

module.exports = {
  createUser, createSession, getUserBySession, deleteSession, authenticate,
  publicUser, getUserById, getUserByPlayerId, validateUsername, validatePassword, cleanUsername,
};
