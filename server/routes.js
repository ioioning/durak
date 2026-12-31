const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./db');
const auth = require('./auth');
const rooms = require('./rooms');
const { sendToUser, onlineUserIds } = require('./ws');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const UPLOADS_DIR = path.join(__dirname, '..', 'data', 'uploads', 'avatars');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx < 0) return;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    out[k] = v;
  });
  return out;
}

function getToken(req) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  const cookies = parseCookies(req);
  if (cookies.session) return cookies.session;
  return '';
}

function getAuthUser(req) {
  return auth.getUserBySession(getToken(req));
}

function sendJson(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...headers });
  res.end(body);
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': contentType });
  res.end(text);
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > limit) { reject(new Error('Слишком большой запрос.')); req.destroy(); }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

async function readJson(req, limit) {
  const raw = await readBody(req, limit);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw new Error('Некорректный JSON.'); }
}

function setSessionCookie(res, token, expiresAt) {
  const expires = new Date(expiresAt).toUTCString();
  const cookie = `session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Expires=${expires}`;
  res.setHeader('Set-Cookie', cookie);
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'session=; HttpOnly; Path=/; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT');
}

function requireAuth(req, res) {
  const user = getAuthUser(req);
  if (!user) {
    sendJson(res, 401, { error: 'Требуется вход.' });
    return null;
  }
  return user;
}

function sanitizeBio(bio) {
  return String(bio || '').trim().slice(0, 160);
}

function ensureOwnDefaults(userId) {
  const defaults = ['avatar_caramel', 'frame_none', 'table_classic', 'back_classic'];
  const inv = db.prepare('INSERT OR IGNORE INTO inventory (user_id, item_id, equipped) VALUES (?, ?, 1)');
  const pur = db.prepare('INSERT OR IGNORE INTO purchases (user_id, item_id) VALUES (?, ?)');
  for (const itemId of defaults) { inv.run(userId, itemId); pur.run(userId, itemId); }
}

function getSettings(userId) {
  let s = db.prepare('SELECT * FROM settings WHERE user_id = ?').get(userId);
  if (!s) {
    db.prepare('INSERT OR IGNORE INTO settings (user_id) VALUES (?)').run(userId);
    s = db.prepare('SELECT * FROM settings WHERE user_id = ?').get(userId);
  }
  return {
    soundVolume: s.sound_volume,
    musicVolume: s.music_volume,
    animations: !!s.animations,
    language: s.language,
    notifyFriendRequests: !!s.notify_friend_requests,
    notifyInvites: !!s.notify_invites,
    notifyTournaments: !!s.notify_tournaments,
    tableTheme: s.table_theme,
  };
}

function notifForUser(userId, limit = 30) {
  return db.prepare('SELECT id, type, title, body, data_json, read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ?')
    .all(userId, limit)
    .map(n => ({ ...n, data: safeJson(n.data_json), read: !!n.read }));
}

function safeJson(s) { try { return JSON.parse(s || '{}'); } catch { return {}; } }

async function handleApi(req, res, url) {
  const method = req.method;
  const p = url.pathname;

  // --- Auth ---
  if (method === 'POST' && p === '/api/auth/register') {
    const body = await readJson(req);
    const username = auth.cleanUsername(body.username);
    const password = String(body.password || '');
    try {
      const userId = auth.createUser(username, password);
      ensureOwnDefaults(userId);
      const session = auth.createSession(userId);
      const user = auth.getUserById(userId);
      setSessionCookie(res, session.token, session.expiresAt);
      return sendJson(res, 200, { user: auth.publicUser(user), token: session.token });
    } catch (e) {
      return sendJson(res, 400, { error: e.message || 'Ошибка регистрации.' });
    }
  }

  if (method === 'POST' && p === '/api/auth/login') {
    const body = await readJson(req);
    const user = auth.authenticate(body.username, body.password);
    if (!user) return sendJson(res, 401, { error: 'Неверное имя или пароль.' });
    ensureOwnDefaults(user.id);
    const session = auth.createSession(user.id);
    setSessionCookie(res, session.token, session.expiresAt);
    return sendJson(res, 200, { user: auth.publicUser(user), token: session.token });
  }

  if (method === 'POST' && p === '/api/auth/logout') {
    const token = getToken(req);
    auth.deleteSession(token);
    clearSessionCookie(res);
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && p === '/api/me') {
    const user = getAuthUser(req);
    if (!user) return sendJson(res, 200, { user: null });
    ensureOwnDefaults(user.id);
    const settings = getSettings(user.id);
    const unread = db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0').get(user.id).c;
    return sendJson(res, 200, { user: auth.publicUser(user), settings, unreadNotifications: unread });
  }

  // --- Profile ---
  if (method === 'POST' && p === '/api/profile/update') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    const updates = {};
    if (body.username !== undefined) {
      const name = auth.cleanUsername(body.username);
      const err = auth.validateUsername(name);
      if (err) return sendJson(res, 400, { error: err });
      const taken = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id != ?').get(name, user.id);
      if (taken) return sendJson(res, 400, { error: 'Это имя уже занято.' });
      updates.username = name;
    }
    if (body.bio !== undefined) updates.bio = sanitizeBio(body.bio);
    if (body.avatarFrame !== undefined) {
      const frame = String(body.avatarFrame);
      const owned = db.prepare('SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?').get(user.id, frame);
      const isDefault = ['default','none','frame_none'].includes(frame);
      if (!owned && !isDefault) return sendJson(res, 400, { error: 'Рамка не куплена.' });
      updates.avatar_frame = frame === 'none' ? 'frame_none' : frame;
    }
    if (body.avatarItemId !== undefined) {
      const itemId = String(body.avatarItemId);
      const owned = db.prepare('SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?').get(user.id, itemId);
      if (!owned) return sendJson(res, 400, { error: 'Аватар не куплен.' });
      const item = db.prepare("SELECT * FROM shop_items WHERE id = ? AND category = 'avatar'").get(itemId);
      if (!item) return sendJson(res, 400, { error: 'Некорректный аватар.' });
      updates.avatar = `item:${item.asset}`;
    }

    const keys = Object.keys(updates);
    if (keys.length === 0) return sendJson(res, 200, { user: auth.publicUser(auth.getUserById(user.id)) });
    const sets = keys.map(k => `${k} = ?`).join(', ');
    const vals = keys.map(k => updates[k]);
    db.prepare(`UPDATE users SET ${sets} WHERE id = ?`).run(...vals, user.id);
    return sendJson(res, 200, { user: auth.publicUser(auth.getUserById(user.id)) });
  }

  if (method === 'POST' && p === '/api/profile/avatar-upload') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req, 3 * 1024 * 1024);
    const dataUrl = String(body.dataUrl || '');
    const m = dataUrl.match(/^data:(image\/(png|jpeg|webp));base64,(.+)$/);
    if (!m) return sendJson(res, 400, { error: 'Поддерживаются PNG, JPEG, WEBP.' });
    const mime = m[1];
    const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > 1024 * 1024) return sendJson(res, 400, { error: 'Максимальный размер файла 1 МБ.' });
    const name = `u${user.id}_${Date.now()}.${ext}`;
    const filePath = path.join(UPLOADS_DIR, name);
    fs.writeFileSync(filePath, buf);
    const avatarPath = `/uploads/avatars/${name}`;
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatarPath, user.id);
    return sendJson(res, 200, { user: auth.publicUser(auth.getUserById(user.id)), avatar: avatarPath });
  }

  if (method === 'GET' && p === '/api/profile') {
    const user = requireAuth(req, res); if (!user) return;
    const profile = auth.publicUser(auth.getUserById(user.id));
    const matches = db.prepare(`
      SELECT m.id, m.mode, m.deck_size, m.max_players, m.started_at, m.ended_at, mp.result, mp.rating_delta
      FROM match_players mp
      JOIN matches m ON m.id = mp.match_id
      WHERE mp.user_id = ?
      ORDER BY m.id DESC LIMIT 15
    `).all(user.id);
    const achievements = computeAchievements(user.id);
    return sendJson(res, 200, { profile, matches, achievements });
  }

  // Public profile
  if (method === 'GET' && p.startsWith('/api/profile/')) {
    const id = Number(p.split('/').pop());
    if (!id) return sendJson(res, 400, { error: 'Некорректный ID.' });
    const u = auth.getUserById(id);
    if (!u) return sendJson(res, 404, { error: 'Пользователь не найден.' });
    return sendJson(res, 200, { profile: auth.publicUser(u), achievements: computeAchievements(id) });
  }

  // --- Settings ---
  if (method === 'GET' && p === '/api/settings') {
    const user = requireAuth(req, res); if (!user) return;
    return sendJson(res, 200, { settings: getSettings(user.id) });
  }
  if (method === 'POST' && p === '/api/settings') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    const s = getSettings(user.id);
    const next = {
      sound_volume: clampInt(body.soundVolume, 0, 100, s.soundVolume),
      music_volume: clampInt(body.musicVolume, 0, 100, s.musicVolume),
      animations: body.animations === undefined ? (s.animations ? 1 : 0) : (body.animations ? 1 : 0),
      language: ['ru','en'].includes(body.language) ? body.language : s.language,
      notify_friend_requests: body.notifyFriendRequests === undefined ? (s.notifyFriendRequests ? 1 : 0) : (body.notifyFriendRequests ? 1 : 0),
      notify_invites: body.notifyInvites === undefined ? (s.notifyInvites ? 1 : 0) : (body.notifyInvites ? 1 : 0),
      notify_tournaments: body.notifyTournaments === undefined ? (s.notifyTournaments ? 1 : 0) : (body.notifyTournaments ? 1 : 0),
      table_theme: ['caramel','classic','turquoise','rose'].includes(body.tableTheme) ? body.tableTheme : s.tableTheme,
    };
    db.prepare(`UPDATE settings SET sound_volume=?, music_volume=?, animations=?, language=?, notify_friend_requests=?, notify_invites=?, notify_tournaments=?, table_theme=? WHERE user_id=?`)
      .run(next.sound_volume, next.music_volume, next.animations, next.language, next.notify_friend_requests, next.notify_invites, next.notify_tournaments, next.table_theme, user.id);
    // also sync equipped table theme
    const tableItem = { caramel: 'table_caramel', classic: 'table_classic', turquoise: 'table_turquoise', rose: 'table_rose' }[next.table_theme];
    if (tableItem) {
      const owned = db.prepare('SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?').get(user.id, tableItem);
      if (owned) {
        db.prepare("UPDATE inventory SET equipped = 0 WHERE user_id = ? AND item_id IN (SELECT id FROM shop_items WHERE category='table')").run(user.id);
        db.prepare('UPDATE inventory SET equipped = 1 WHERE user_id = ? AND item_id = ?').run(user.id, tableItem);
      }
    }
    return sendJson(res, 200, { settings: getSettings(user.id) });
  }

  // --- Friends ---
  if (method === 'GET' && p === '/api/friends') {
    const user = requireAuth(req, res); if (!user) return;
    return sendJson(res, 200, getFriendsPayload(user.id));
  }

  if (method === 'POST' && p === '/api/friends/request') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    const query = String(body.query || '').trim();
    if (!query) return sendJson(res, 400, { error: 'Введите имя или ID игрока.' });
    let target = db.prepare('SELECT * FROM users WHERE player_id = ? COLLATE NOCASE').get(query);
    if (!target) target = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(query);
    if (!target) return sendJson(res, 404, { error: 'Игрок не найден.' });
    if (target.id === user.id) return sendJson(res, 400, { error: 'Нельзя добавить себя.' });
    const already = db.prepare('SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?').get(user.id, target.id);
    if (already) return sendJson(res, 400, { error: 'Этот игрок уже у вас в друзьях.' });
    // if reverse pending exists, auto-accept
    const reverse = db.prepare("SELECT * FROM friend_requests WHERE from_id = ? AND to_id = ? AND status = 'pending'").get(target.id, user.id);
    if (reverse) {
      acceptFriendRequest(user.id, reverse.id);
      return sendJson(res, 200, { ok: true, accepted: true });
    }
    const existing = db.prepare('SELECT * FROM friend_requests WHERE from_id = ? AND to_id = ?').get(user.id, target.id);
    if (existing && existing.status === 'pending') return sendJson(res, 400, { error: 'Заявка уже отправлена.' });
    if (existing) {
      db.prepare("UPDATE friend_requests SET status='pending', created_at=datetime('now') WHERE id=?").run(existing.id);
    } else {
      db.prepare('INSERT INTO friend_requests (from_id, to_id, status) VALUES (?, ?, ?)').run(user.id, target.id, 'pending');
    }
    db.prepare('INSERT INTO notifications (user_id, type, title, body, data_json) VALUES (?, ?, ?, ?, ?)')
      .run(target.id, 'friend_request', 'Новая заявка в друзья', `${user.username} хочет добавить вас в друзья.`, JSON.stringify({ fromUserId: user.id, fromName: user.username }));
    sendToUser(target.id, 'notification', { notification: { type: 'friend_request', title: 'Новая заявка в друзья', body: `${user.username} хочет добавить вас в друзья.` } });
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'POST' && p === '/api/friends/respond') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    const requestId = Number(body.requestId);
    const accept = !!body.accept;
    const reqRow = db.prepare("SELECT * FROM friend_requests WHERE id = ? AND to_id = ? AND status = 'pending'").get(requestId, user.id);
    if (!reqRow) return sendJson(res, 404, { error: 'Заявка не найдена.' });
    if (accept) {
      acceptFriendRequest(user.id, requestId);
    } else {
      db.prepare("UPDATE friend_requests SET status='declined' WHERE id=?").run(requestId);
    }
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'POST' && p === '/api/friends/remove') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    const friendId = Number(body.friendId);
    db.prepare('DELETE FROM friends WHERE user_id = ? AND friend_id = ?').run(user.id, friendId);
    db.prepare('DELETE FROM friends WHERE user_id = ? AND friend_id = ?').run(friendId, user.id);
    return sendJson(res, 200, { ok: true });
  }

  // --- Leaderboard ---
  if (method === 'GET' && p === '/api/leaderboard') {
    const mode = url.searchParams.get('mode') || 'global';
    const period = url.searchParams.get('period') || 'all'; // all | weekly | monthly
    let rows;
    if (period === 'all') {
      const col = mode === 'perevodnoy' ? 's.rating_perevodnoy' : (mode === 'podkidnoy' ? 's.rating_podkidnoy' : 's.rating');
      rows = db.prepare(`
        SELECT u.id, u.username, u.player_id, u.avatar, u.avatar_frame, ${col} as rating, s.level, s.wins, s.losses, s.games_played
        FROM users u JOIN stats s ON s.user_id = u.id
        ORDER BY ${col} DESC, s.wins DESC
        LIMIT 50
      `).all();
    } else {
      // period-based: compute from recent matches
      const days = period === 'weekly' ? 7 : 30;
      const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0,19).replace('T',' ');
      const modeFilter = (mode === 'podkidnoy' || mode === 'perevodnoy') ? 'AND m.mode = ?' : '';
      const params = (mode === 'podkidnoy' || mode === 'perevodnoy') ? [since, mode] : [since];
      rows = db.prepare(`
        SELECT u.id, u.username, u.player_id, u.avatar, u.avatar_frame, s.rating, s.level,
               SUM(CASE WHEN mp.result='win' THEN 1 ELSE 0 END) as wins,
               SUM(CASE WHEN mp.result='loss' THEN 1 ELSE 0 END) as losses,
               COUNT(*) as games_played,
               COALESCE(SUM(mp.rating_delta),0) as period_delta
        FROM match_players mp
        JOIN matches m ON m.id = mp.match_id
        JOIN users u ON u.id = mp.user_id
        JOIN stats s ON s.user_id = u.id
        WHERE m.started_at >= ? ${modeFilter}
        GROUP BY u.id
        ORDER BY period_delta DESC, wins DESC
        LIMIT 50
      `).all(...params);
    }
    const me = getAuthUser(req);
    return sendJson(res, 200, { rows: rows.map((r, i) => ({ rank: i + 1, ...r, isMe: me ? me.id === r.id : false })), mode, period });
  }

  // --- Shop ---
  if (method === 'GET' && p === '/api/shop') {
    const user = requireAuth(req, res); if (!user) return;
    const items = db.prepare('SELECT * FROM shop_items ORDER BY category, price, id').all();
    const owned = new Set(db.prepare('SELECT item_id FROM purchases WHERE user_id = ?').all(user.id).map(r => r.item_id));
    const equipped = new Set(db.prepare('SELECT item_id FROM inventory WHERE user_id = ? AND equipped = 1').all(user.id).map(r => r.item_id));
    return sendJson(res, 200, {
      coins: auth.getUserById(user.id).coins,
      items: items.map(it => ({ ...it, owned: owned.has(it.id), equipped: equipped.has(it.id) })),
    });
  }

  if (method === 'POST' && p === '/api/shop/buy') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    const itemId = String(body.itemId || '');
    const item = db.prepare('SELECT * FROM shop_items WHERE id = ?').get(itemId);
    if (!item) return sendJson(res, 404, { error: 'Товар не найден.' });
    const owned = db.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND item_id = ?').get(user.id, itemId);
    if (owned) return sendJson(res, 400, { error: 'Уже куплено.' });
    const fresh = auth.getUserById(user.id);
    if (fresh.coins < item.price) return sendJson(res, 400, { error: 'Недостаточно монет.' });
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(item.price, user.id);
      db.prepare('INSERT INTO purchases (user_id, item_id) VALUES (?, ?)').run(user.id, itemId);
      db.prepare('INSERT OR IGNORE INTO inventory (user_id, item_id, equipped) VALUES (?, ?, 0)').run(user.id, itemId);
      db.prepare('INSERT INTO notifications (user_id, type, title, body, data_json) VALUES (?, ?, ?, ?, ?)')
        .run(user.id, 'purchase', 'Покупка оформлена', `Вы приобрели: ${item.name}.`, JSON.stringify({ itemId }));
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return sendJson(res, 200, { ok: true, coins: auth.getUserById(user.id).coins });
  }

  if (method === 'POST' && p === '/api/shop/equip') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    const itemId = String(body.itemId || '');
    const item = db.prepare('SELECT * FROM shop_items WHERE id = ?').get(itemId);
    if (!item) return sendJson(res, 404, { error: 'Товар не найден.' });
    const owned = db.prepare('SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?').get(user.id, itemId);
    if (!owned) return sendJson(res, 400, { error: 'Сначала купите этот предмет.' });
    db.exec('BEGIN');
    try {
      db.prepare("UPDATE inventory SET equipped = 0 WHERE user_id = ? AND item_id IN (SELECT id FROM shop_items WHERE category = ?)").run(user.id, item.category);
      db.prepare('UPDATE inventory SET equipped = 1 WHERE user_id = ? AND item_id = ?').run(user.id, itemId);
      // apply to profile where relevant
      if (item.category === 'avatar') {
        db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(`item:${item.asset}`, user.id);
      } else if (item.category === 'frame') {
        db.prepare('UPDATE users SET avatar_frame = ? WHERE id = ?').run(item.id, user.id);
      } else if (item.category === 'table') {
        db.prepare('UPDATE settings SET table_theme = ? WHERE user_id = ?').run(item.asset, user.id);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return sendJson(res, 200, { ok: true, user: auth.publicUser(auth.getUserById(user.id)), settings: getSettings(user.id) });
  }

  // --- Tournaments ---
  if (method === 'GET' && p === '/api/tournaments') {
    const user = getAuthUser(req);
    const list = db.prepare('SELECT * FROM tournaments ORDER BY start_at DESC LIMIT 30').all();
    const enriched = list.map(t => {
      const participants = db.prepare('SELECT tp.user_id, u.username, u.avatar FROM tournament_participants tp JOIN users u ON u.id = tp.user_id WHERE tp.tournament_id = ?').all(t.id);
      const joined = user ? participants.some(p => p.user_id === user.id) : false;
      const matches = db.prepare(`
        SELECT tm.*, u1.username as p1_name, u2.username as p2_name, uw.username as winner_name
        FROM tournament_matches tm
        LEFT JOIN users u1 ON u1.id = tm.player1_id
        LEFT JOIN users u2 ON u2.id = tm.player2_id
        LEFT JOIN users uw ON uw.id = tm.winner_id
        WHERE tm.tournament_id = ? ORDER BY tm.round, tm.id
      `).all(t.id);
      return { ...t, participants, participantCount: participants.length, joined, matches };
    });
    return sendJson(res, 200, { tournaments: enriched });
  }

  if (method === 'POST' && p === '/api/tournaments/join') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    const tid = Number(body.tournamentId);
    const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(tid);
    if (!t) return sendJson(res, 404, { error: 'Турнир не найден.' });
    if (t.status !== 'upcoming') return sendJson(res, 400, { error: 'Регистрация закрыта.' });
    const count = db.prepare('SELECT COUNT(*) as c FROM tournament_participants WHERE tournament_id = ?').get(tid).c;
    if (count >= t.max_players) return sendJson(res, 400, { error: 'Турнир заполнен.' });
    db.prepare('INSERT OR IGNORE INTO tournament_participants (tournament_id, user_id) VALUES (?, ?)').run(tid, user.id);
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'POST' && p === '/api/tournaments/leave') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    const tid = Number(body.tournamentId);
    const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(tid);
    if (!t) return sendJson(res, 404, { error: 'Турнир не найден.' });
    if (t.status !== 'upcoming') return sendJson(res, 400, { error: 'Нельзя покинуть активный турнир.' });
    db.prepare('DELETE FROM tournament_participants WHERE tournament_id = ? AND user_id = ?').run(tid, user.id);
    return sendJson(res, 200, { ok: true });
  }

  // --- Notifications ---
  if (method === 'GET' && p === '/api/notifications') {
    const user = requireAuth(req, res); if (!user) return;
    const items = notifForUser(user.id, 40);
    const unread = items.filter(n => !n.read).length;
    return sendJson(res, 200, { notifications: items, unread });
  }

  if (method === 'POST' && p === '/api/notifications/read') {
    const user = requireAuth(req, res); if (!user) return;
    const body = await readJson(req);
    if (body.all) {
      db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(user.id);
    } else if (body.id) {
      db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ? AND id = ?').run(user.id, Number(body.id));
    }
    return sendJson(res, 200, { ok: true });
  }

  // --- Rooms / matchmaking ---
  if (method === 'GET' && p === '/api/rooms') {
    const list = rooms.listPublicRooms();
    return sendJson(res, 200, { rooms: list });
  }

  if (method === 'GET' && p === '/api/rooms/current') {
    const user = requireAuth(req, res); if (!user) return;
    const state = rooms.getStateForUser(user.id);
    return sendJson(res, 200, { state });
  }

  // --- Match history / stats summary ---
  if (method === 'GET' && p === '/api/history') {
    const user = requireAuth(req, res); if (!user) return;
    const matches = db.prepare(`
      SELECT m.id, m.mode, m.deck_size, m.max_players, m.started_at, m.ended_at,
             mp.result, mp.rating_delta, mp.rating_before, mp.rating_after
      FROM match_players mp
      JOIN matches m ON m.id = mp.match_id
      WHERE mp.user_id = ?
      ORDER BY m.id DESC LIMIT 30
    `).all(user.id);
    return sendJson(res, 200, { matches });
  }

  // --- Home summary ---
  if (method === 'GET' && p === '/api/home') {
    const user = requireAuth(req, res); if (!user) return;
    const profile = auth.publicUser(auth.getUserById(user.id));
    const recentMatches = db.prepare(`
      SELECT m.id, m.mode, m.deck_size, m.started_at, mp.result, mp.rating_delta
      FROM match_players mp JOIN matches m ON m.id = mp.match_id
      WHERE mp.user_id = ? ORDER BY m.id DESC LIMIT 5
    `).all(user.id);
    const featuredTournaments = db.prepare("SELECT * FROM tournaments WHERE status IN ('upcoming','active') ORDER BY start_at ASC LIMIT 3").all();
    const friends = getFriendsPayload(user.id).friends.slice(0, 6);
    const unread = db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0').get(user.id).c;
    return sendJson(res, 200, { profile, recentMatches, featuredTournaments, friends, unreadNotifications: unread });
  }

  return sendJson(res, 404, { error: 'Не найдено.' });
}

function getFriendsPayload(userId) {
  const online = new Set(onlineUserIds ? onlineUserIds() : []);
  const friends = db.prepare(`
    SELECT u.id, u.username, u.player_id, u.avatar, u.avatar_frame, s.rating, s.level
    FROM friends f
    JOIN users u ON u.id = f.friend_id
    JOIN stats s ON s.user_id = u.id
    WHERE f.user_id = ?
    ORDER BY u.username COLLATE NOCASE
  `).all(userId).map(r => ({ ...r, online: online.has(r.id) }));

  const incoming = db.prepare(`
    SELECT fr.id, fr.created_at, u.id as user_id, u.username, u.player_id, u.avatar, u.avatar_frame
    FROM friend_requests fr JOIN users u ON u.id = fr.from_id
    WHERE fr.to_id = ? AND fr.status = 'pending'
    ORDER BY fr.id DESC
  `).all(userId);

  const outgoing = db.prepare(`
    SELECT fr.id, fr.created_at, u.id as user_id, u.username, u.player_id, u.avatar, u.avatar_frame
    FROM friend_requests fr JOIN users u ON u.id = fr.to_id
    WHERE fr.from_id = ? AND fr.status = 'pending'
    ORDER BY fr.id DESC
  `).all(userId);

  return { friends, incoming, outgoing };
}

function acceptFriendRequest(userId, requestId) {
  const reqRow = db.prepare("SELECT * FROM friend_requests WHERE id = ? AND to_id = ? AND status = 'pending'").get(requestId, userId);
  if (!reqRow) return false;
  db.exec('BEGIN');
  try {
    db.prepare("UPDATE friend_requests SET status='accepted' WHERE id=?").run(requestId);
    db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(reqRow.from_id, reqRow.to_id);
    db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(reqRow.to_id, reqRow.from_id);
    const me = auth.getUserById(userId);
    db.prepare('INSERT INTO notifications (user_id, type, title, body, data_json) VALUES (?, ?, ?, ?, ?)')
      .run(reqRow.from_id, 'friend_accept', 'Заявка принята', `${me.username} принял(а) вашу заявку в друзья.`, JSON.stringify({ userId }));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  sendToUser(reqRow.from_id, 'notification', { notification: { type: 'friend_accept', title: 'Заявка принята', body: 'Вашу заявку в друзья приняли.' } });
  return true;
}

function computeAchievements(userId) {
  const s = db.prepare('SELECT * FROM stats WHERE user_id = ?').get(userId);
  if (!s) return [];
  const list = [
    { id: 'first_game', name: 'Первая игра', desc: 'Сыграйте первую партию.', unlocked: s.games_played >= 1 },
    { id: 'ten_games', name: 'Опытный игрок', desc: 'Сыграйте 10 партий.', unlocked: s.games_played >= 10 },
    { id: 'first_win', name: 'Первая победа', desc: 'Выиграйте партию.', unlocked: s.wins >= 1 },
    { id: 'five_wins', name: 'Победная серия', desc: 'Выиграйте 5 партий.', unlocked: s.wins >= 5 },
    { id: 'rating_1200', name: 'Рейтинг 1200', desc: 'Достигните рейтинга 1200.', unlocked: s.rating >= 1200 },
    { id: 'rating_1500', name: 'Мастер стола', desc: 'Достигните рейтинга 1500.', unlocked: s.rating >= 1500 },
  ];
  return list;
}

function clampInt(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ({
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
  })[ext] || 'application/octet-stream';
}

function setCors(req, res) {
  const origin = process.env.CORS_ORIGIN || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
}

async function handleRequest(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      setCors(req, res);
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
      }
    }
    if (url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }

    // static uploads
    if (url.pathname.startsWith('/uploads/')) {
      const safe = path.normalize(url.pathname).replace(/^\/+/, '');
      const filePath = path.join(__dirname, '..', 'data', safe.replace(/^data\//, ''));
      // actually uploads are in data/uploads
      const up = path.join(__dirname, '..', 'data', url.pathname.replace(/^\/+/, ''));
      const resolved = path.resolve(up);
      const base = path.resolve(path.join(__dirname, '..', 'data', 'uploads'));
      if (!resolved.startsWith(base)) return sendText(res, 403, 'Forbidden');
      if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) return sendText(res, 404, 'Not found');
      const buf = fs.readFileSync(resolved);
      res.writeHead(200, { 'Content-Type': contentTypeFor(resolved), 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=86400' });
      return res.end(buf);
    }

    // static public
    let filePath = path.join(PUBLIC_DIR, url.pathname === '/' ? '/index.html' : url.pathname);
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(PUBLIC_DIR))) return sendText(res, 403, 'Forbidden');
    if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      // SPA fallback
      filePath = path.join(PUBLIC_DIR, 'index.html');
    }
    const buf = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentTypeFor(filePath), 'Content-Length': buf.length, 'Cache-Control': 'no-cache' });
    return res.end(buf);
  } catch (e) {
    console.error('Request error', e);
    if (!res.headersSent) sendJson(res, 500, { error: 'Внутренняя ошибка сервера.' });
  }
}

module.exports = { handleRequest };
