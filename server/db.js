const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'durak.db');
const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  player_id TEXT NOT NULL UNIQUE,
  avatar TEXT DEFAULT '',
  avatar_frame TEXT DEFAULT 'default',
  bio TEXT DEFAULT '',
  coins INTEGER NOT NULL DEFAULT 500,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stats (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL DEFAULT 1000,
  rating_podkidnoy INTEGER NOT NULL DEFAULT 1000,
  rating_perevodnoy INTEGER NOT NULL DEFAULT 1000,
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  games_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS friends (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, friend_id)
);

CREATE TABLE IF NOT EXISTS friend_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, accepted, declined
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(from_id, to_id)
);

CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode TEXT NOT NULL,
  deck_size INTEGER NOT NULL,
  max_players INTEGER NOT NULL,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at TEXT,
  loser_id INTEGER REFERENCES users(id),
  settings_json TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS match_players (
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  result TEXT, -- win, loss, draw
  rating_before INTEGER,
  rating_after INTEGER,
  rating_delta INTEGER DEFAULT 0,
  placement INTEGER,
  PRIMARY KEY (match_id, user_id)
);

CREATE TABLE IF NOT EXISTS shop_items (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price INTEGER NOT NULL,
  asset TEXT NOT NULL,
  rarity TEXT DEFAULT 'common'
);

CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES shop_items(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, item_id)
);

CREATE TABLE IF NOT EXISTS inventory (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES shop_items(id),
  equipped INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data_json TEXT DEFAULT '{}',
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tournaments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  mode TEXT NOT NULL,
  deck_size INTEGER NOT NULL DEFAULT 36,
  max_players INTEGER NOT NULL DEFAULT 8,
  status TEXT NOT NULL DEFAULT 'upcoming', -- upcoming, active, completed
  start_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  winner_id INTEGER REFERENCES users(id),
  prize_coins INTEGER NOT NULL DEFAULT 200
);

CREATE TABLE IF NOT EXISTS tournament_participants (
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'registered', -- registered, eliminated, winner
  seed INTEGER,
  PRIMARY KEY (tournament_id, user_id)
);

CREATE TABLE IF NOT EXISTS tournament_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  player1_id INTEGER REFERENCES users(id),
  player2_id INTEGER REFERENCES users(id),
  winner_id INTEGER REFERENCES users(id),
  match_id INTEGER REFERENCES matches(id),
  status TEXT NOT NULL DEFAULT 'pending' -- pending, active, done
);

CREATE TABLE IF NOT EXISTS settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sound_volume INTEGER NOT NULL DEFAULT 70,
  music_volume INTEGER NOT NULL DEFAULT 40,
  animations INTEGER NOT NULL DEFAULT 1,
  language TEXT NOT NULL DEFAULT 'ru',
  notify_friend_requests INTEGER NOT NULL DEFAULT 1,
  notify_invites INTEGER NOT NULL DEFAULT 1,
  notify_tournaments INTEGER NOT NULL DEFAULT 1,
  table_theme TEXT NOT NULL DEFAULT 'caramel'
);
`);

function seedShop() {
  const count = db.prepare('SELECT COUNT(*) as c FROM shop_items').get().c;
  if (count > 0) return;
  const items = [
    ['avatar_caramel', 'avatar', 'Карамельный лис', 'Тёплый аватар с характером.', 0, 'fox', 'common'],
    ['avatar_mocha', 'avatar', 'Мокка-кот', 'Спокойный и уверенный.', 150, 'cat', 'common'],
    ['avatar_berry', 'avatar', 'Ягодный зайчик', 'Мягкий пастельный стиль.', 150, 'bunny', 'common'],
    ['avatar_owl', 'avatar', 'Мудрая сова', 'Для спокойных стратегов.', 200, 'owl', 'rare'],
    ['avatar_crown', 'avatar', 'Золотая корона', 'Премиальный статус.', 400, 'crown', 'epic'],
    ['frame_none', 'frame', 'Без рамки', 'Минимализм по умолчанию.', 0, 'none', 'common'],
    ['frame_caramel', 'frame', 'Карамельная рамка', 'Тёплый акцент.', 120, 'caramel', 'common'],
    ['frame_turquoise', 'frame', 'Бирюзовая рамка', 'Свежий мягкий контур.', 120, 'turquoise', 'common'],
    ['frame_gold', 'frame', 'Золотая рамка', 'Премиальный блеск.', 300, 'gold', 'epic'],
    ['table_classic', 'table', 'Молочная классика', 'Базовый стол.', 0, 'classic', 'common'],
    ['table_caramel', 'table', 'Карамельный стол', 'Насыщенный тёплый тон.', 200, 'caramel', 'common'],
    ['table_turquoise', 'table', 'Бирюзовый стол', 'Свежая атмосфера.', 200, 'turquoise', 'rare'],
    ['table_rose', 'table', 'Розовый вечер', 'Мягкий пудровый стиль.', 250, 'rose', 'rare'],
    ['back_classic', 'card_back', 'Классическая рубашка', 'Чистый молочный стиль.', 0, 'classic', 'common'],
    ['back_caramel', 'card_back', 'Карамельный узор', 'Тёплый геометрический узор.', 150, 'caramel', 'common'],
    ['back_turquoise', 'card_back', 'Бирюзовая волна', 'Спокойный узор.', 150, 'turquoise', 'common'],
    ['back_premium', 'card_back', 'Премиум узор', 'Элегантная рубашка.', 350, 'premium', 'epic']
  ];
  const stmt = db.prepare('INSERT INTO shop_items (id, category, name, description, price, asset, rarity) VALUES (?, ?, ?, ?, ?, ?, ?)');
  db.exec('BEGIN');
  try {
    for (const it of items) stmt.run(...it);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function seedTournaments() {
  const count = db.prepare('SELECT COUNT(*) as c FROM tournaments').get().c;
  if (count > 0) return;
  const now = Date.now();
  const fmt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const stmt = db.prepare(`INSERT INTO tournaments (name, mode, deck_size, max_players, status, start_at, prize_coins) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  stmt.run('Вечерний подкидной', 'podkidnoy', 36, 8, 'upcoming', fmt(now + 3600_000), 300);
  stmt.run('Карамельный кубок', 'perevodnoy', 36, 16, 'upcoming', fmt(now + 7200_000), 500);
  stmt.run('Быстрая колода 24', 'podkidnoy', 24, 8, 'active', fmt(now - 1800_000), 200);
  stmt.run('Весенний турнир', 'perevodnoy', 52, 8, 'completed', fmt(now - 86400_000 * 2), 400);
}

seedShop();
seedTournaments();

module.exports = { db, dbPath };
