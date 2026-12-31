const { DurakGame } = require('./game');
const { db } = require('./db');

const rooms = new Map(); // roomId -> room
const userRoom = new Map(); // userId -> roomId
const queues = []; // quick match queue entries {userId, mode, deckSize, playersWanted, ts}

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function makeRoomId() {
  for (let i = 0; i < 20; i++) {
    const id = genCode();
    if (!rooms.has(id)) return id;
  }
  return genCode() + Date.now().toString(36).slice(-2);
}

function defaultSettings() {
  return {
    mode: 'podkidnoy', // podkidnoy | perevodnoy
    deckSize: 36,
    maxPlayers: 4,
    bet: 0,
    transfer: true,
    throwInLimit: 'standard',
    allowSpectators: false,
    private: false,
  };
}

function normalizeSettings(input = {}) {
  const s = { ...defaultSettings() };
  if (['podkidnoy', 'perevodnoy'].includes(input.mode)) s.mode = input.mode;
  if ([24, 36, 52].includes(Number(input.deckSize))) s.deckSize = Number(input.deckSize);
  const mp = Number(input.maxPlayers);
  if ([2,3,4,5,6].includes(mp)) s.maxPlayers = mp;
  s.private = !!input.private;
  if (input.throwInLimit === 'standard' || input.throwInLimit === 'neighbor') s.throwInLimit = input.throwInLimit;
  // transfer only meaningful for perevodnoy
  s.transfer = s.mode === 'perevodnoy';
  return s;
}

function roomSummary(room) {
  return {
    id: room.id,
    code: room.id,
    hostId: room.hostId,
    settings: room.settings,
    status: room.status, // lobby | playing | finished
    players: room.players.map(p => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      avatarFrame: p.avatarFrame,
      ready: !!p.ready,
      connected: !!p.connected,
    })),
    createdAt: room.createdAt,
  };
}

function createRoom(hostUser, settingsInput = {}) {
  // leave existing room
  leaveRoom(hostUser.id);
  const settings = normalizeSettings(settingsInput);
  const room = {
    id: makeRoomId(),
    hostId: hostUser.id,
    settings,
    status: 'lobby',
    players: [],
    game: null,
    createdAt: Date.now(),
    matchDbId: null,
    rematchVotes: new Set(),
  };
  rooms.set(room.id, room);
  joinRoomInternal(room, hostUser);
  return room;
}

function joinRoomInternal(room, user) {
  if (room.players.find(p => p.id === user.id)) {
    // reconnect
    const p = room.players.find(p => p.id === user.id);
    p.connected = true;
    p.name = user.username;
    p.avatar = user.avatar || '';
    p.avatarFrame = user.avatar_frame || 'default';
    userRoom.set(user.id, room.id);
    return { ok: true, room, reconnected: true };
  }
  if (room.status !== 'lobby') return { ok: false, error: 'Игра уже началась.' };
  if (room.players.length >= room.settings.maxPlayers) return { ok: false, error: 'Комната заполнена.' };
  room.players.push({
    id: user.id,
    name: user.username,
    avatar: user.avatar || '',
    avatarFrame: user.avatar_frame || 'default',
    ready: user.id === room.hostId,
    connected: true,
  });
  userRoom.set(user.id, room.id);
  return { ok: true, room };
}

function joinRoomByCode(user, code) {
  const room = rooms.get(String(code || '').trim().toUpperCase());
  if (!room) return { ok: false, error: 'Комната не найдена.' };
  // leave other room
  const current = userRoom.get(user.id);
  if (current && current !== room.id) leaveRoom(user.id);
  return joinRoomInternal(room, user);
}

function leaveRoom(userId) {
  const roomId = userRoom.get(userId);
  if (!roomId) return { ok: true };
  const room = rooms.get(roomId);
  userRoom.delete(userId);
  if (!room) return { ok: true };
  const p = room.players.find(x => x.id === userId);
  if (p) {
    if (room.status === 'lobby') {
      room.players = room.players.filter(x => x.id !== userId);
    } else {
      // mark disconnected; keep in game for reconnect
      p.connected = false;
    }
  }
  if (room.players.length === 0 || room.players.every(x => !x.connected && room.status === 'lobby')) {
    rooms.delete(roomId);
    return { ok: true, deleted: true };
  }
  if (room.hostId === userId) {
    const next = room.players.find(x => x.connected) || room.players[0];
    if (next) room.hostId = next.id;
  }
  // if lobby became empty of connected
  if (room.status === 'lobby' && room.players.length === 0) rooms.delete(roomId);
  return { ok: true, room };
}

function setReady(userId, ready) {
  const room = getRoomByUser(userId);
  if (!room) return { ok: false, error: 'Вы не в комнате.' };
  if (room.status !== 'lobby') return { ok: false, error: 'Игра уже идёт.' };
  const p = room.players.find(x => x.id === userId);
  if (!p) return { ok: false, error: 'Игрок не найден.' };
  p.ready = !!ready;
  return { ok: true, room };
}

function getRoomByUser(userId) {
  const roomId = userRoom.get(userId);
  if (!roomId) return null;
  return rooms.get(roomId) || null;
}

function getRoom(roomId) {
  return rooms.get(roomId) || null;
}

function listPublicRooms() {
  const out = [];
  for (const room of rooms.values()) {
    if (room.status === 'lobby' && !room.settings.private) {
      out.push(roomSummary(room));
    }
  }
  out.sort((a, b) => b.createdAt - a.createdAt);
  return out.slice(0, 30);
}

function canStart(room) {
  if (!room || room.status !== 'lobby') return false;
  if (room.players.length < 2) return false;
  // host can start; other players should be ready (or at least present). We'll require all ready.
  return room.players.every(p => p.ready);
}

function startGame(userId) {
  const room = getRoomByUser(userId);
  if (!room) return { ok: false, error: 'Вы не в комнате.' };
  if (room.hostId !== userId) return { ok: false, error: 'Только хост может начать игру.' };
  if (room.players.length < 2) return { ok: false, error: 'Нужно минимум 2 игрока.' };
  if (!room.players.every(p => p.ready)) return { ok: false, error: 'Не все игроки готовы.' };
  return startRoomGame(room);
}

function startRoomGame(room) {
  const players = room.players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, avatarFrame: p.avatarFrame }));
  const game = new DurakGame({
    mode: room.settings.mode,
    deckSize: room.settings.deckSize,
    players,
    settings: { maxPlayers: room.settings.maxPlayers, throwInLimit: room.settings.throwInLimit },
  });
  game.start();
  room.game = game;
  room.status = 'playing';
  room.rematchVotes = new Set();

  // persist match
  try {
    const info = db.prepare('INSERT INTO matches (mode, deck_size, max_players, settings_json) VALUES (?, ?, ?, ?)')
      .run(room.settings.mode, room.settings.deckSize, room.players.length, JSON.stringify(room.settings));
    room.matchDbId = Number(info.lastInsertRowid);
    const ins = db.prepare('INSERT OR IGNORE INTO match_players (match_id, user_id) VALUES (?, ?)');
    for (const p of room.players) ins.run(room.matchDbId, p.id);
  } catch (e) {
    console.error('match create error', e);
  }

  return { ok: true, room };
}

function applyAction(userId, action) {
  const room = getRoomByUser(userId);
  if (!room) return { ok: false, error: 'Вы не в комнате.' };
  if (room.status !== 'playing' || !room.game) return { ok: false, error: 'Игра не запущена.' };
  const game = room.game;
  let res;
  try {
    switch (action.type) {
      case 'attack':
        res = game.playAttack(userId, action.cardId);
        break;
      case 'defend':
        res = game.playDefend(userId, action.attackCardId, action.defendCardId);
        break;
      case 'transfer':
        res = game.playTransfer(userId, action.cardId);
        break;
      case 'take':
        res = game.takeCards(userId);
        break;
      case 'pass':
        res = game.passTurn(userId);
        break;
      default:
        res = { ok: false, error: 'Неизвестное действие.' };
    }
  } catch (e) {
    return { ok: false, error: e.message || 'Ошибка действия.' };
  }

  if (res && res.ok) {
    // auto-pass convenience: if all defended and no attacker can throw in, auto finish round
    autoResolve(room);
    if (game.phase === 'finished') {
      finalizeMatch(room);
    }
  }
  return { ...res, room };
}

function autoResolve(room) {
  const game = room.game;
  if (!game || game.phase !== 'playing') return;
  // if table is defended fully, and no attacker has any legal throw-in, auto end round
  if (game.table.length > 0 && game.allDefended()) {
    const anyLegal = game.players.some((p, idx) => {
      if (idx === game.defenderIndex || p.out) return false;
      return game.legalAttacksFor(p.id).length > 0;
    });
    if (!anyLegal) {
      // mark all attackers passed and end
      for (const p of game.players) {
        if (game.getPlayerIndex(p.id) !== game.defenderIndex) p.saidPass = true;
      }
      game.endRoundSuccess();
      // after endRoundSuccess, game might be finished
      // also there might be chain? no, new round starts fresh
      // but check if new state is finished
      if (game.phase !== 'finished') {
        // no-op
      }
    }
  }
  // if defender is out of cards (successful defense used last cards) but table not fully defended? not possible
  // Also if after draws game ended
  if (game.phase !== 'finished') {
    game.checkGameEnd();
  }
}

function calcEloDelta(ratingA, ratingB, scoreA) {
  const expected = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  const k = 24;
  return Math.round(k * (scoreA - expected));
}

function finalizeMatch(room) {
  const game = room.game;
  if (!game || !game.finished || room._finalized) return;
  room._finalized = true;
  room.status = 'finished';

  const loserId = game.loserId;
  const playerIds = game.players.map(p => p.id);
  const winnerIds = playerIds.filter(id => id !== loserId);

  // ratings
  const statsRows = db.prepare(`SELECT user_id, rating, rating_podkidnoy, rating_perevodnoy, level, xp, games_played, wins, losses FROM stats WHERE user_id IN (${playerIds.map(()=>'?').join(',')})`).all(...playerIds);
  const statsMap = new Map(statsRows.map(r => [r.user_id, r]));

  const modeCol = room.settings.mode === 'perevodnoy' ? 'rating_perevodnoy' : 'rating_podkidnoy';
  const deltas = new Map();
  for (const id of playerIds) deltas.set(id, 0);

  if (loserId && winnerIds.length > 0) {
    // each winner compared against loser
    for (const wid of winnerIds) {
      const w = statsMap.get(wid);
      const l = statsMap.get(loserId);
      if (!w || !l) continue;
      const wRating = w[modeCol] || w.rating;
      const lRating = l[modeCol] || l.rating;
      const dW = calcEloDelta(wRating, lRating, 1);
      const dL = calcEloDelta(lRating, wRating, 0);
      deltas.set(wid, (deltas.get(wid) || 0) + dW);
      deltas.set(loserId, (deltas.get(loserId) || 0) + dL);
    }
  }
  // For 3+ players winners share; normalize a bit
  if (winnerIds.length > 1) {
    for (const wid of winnerIds) {
      deltas.set(wid, Math.round((deltas.get(wid) || 0) / winnerIds.length));
    }
    // loser loses against average - already accumulated, scale down
    if (loserId) deltas.set(loserId, Math.round((deltas.get(loserId) || 0) / winnerIds.length));
  }

  const now = new Date().toISOString().slice(0,19).replace('T',' ');
  const upd = db.prepare(`UPDATE stats SET rating = ?, ${modeCol} = ?, level = ?, xp = ?, games_played = ?, wins = ?, losses = ? WHERE user_id = ?`);
  const updMatch = db.prepare('UPDATE match_players SET result = ?, rating_before = ?, rating_after = ?, rating_delta = ?, placement = ? WHERE match_id = ? AND user_id = ?');
  const insNotif = db.prepare('INSERT INTO notifications (user_id, type, title, body, data_json) VALUES (?, ?, ?, ?, ?)');

  db.exec('BEGIN');
  try {
    for (const id of playerIds) {
      const s = statsMap.get(id);
      if (!s) continue;
      const isWinner = id !== loserId;
      const isDraw = !loserId;
      const delta = deltas.get(id) || 0;
      const beforeMode = s[modeCol] || s.rating;
      const afterMode = Math.max(100, beforeMode + delta);
      const globalBefore = s.rating;
      const globalAfter = Math.max(100, globalBefore + delta);
      const gamesPlayed = s.games_played + 1;
      const wins = s.wins + (isWinner && !isDraw ? 1 : 0);
      const losses = s.losses + (!isWinner && !isDraw ? 1 : 0);
      const xpGain = isDraw ? 10 : (isWinner ? 30 : 10);
      let xp = s.xp + xpGain;
      let level = s.level;
      const xpNeed = () => 100 + (level - 1) * 50;
      while (xp >= xpNeed()) { xp -= xpNeed(); level++; }
      // coins reward
      const coinGain = isDraw ? 10 : (isWinner ? 40 : 10);
      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(coinGain, id);
      upd.run(globalAfter, afterMode, level, xp, gamesPlayed, wins, losses, id);

      if (room.matchDbId) {
        const placement = isDraw ? 1 : (isWinner ? 1 : 2);
        updMatch.run(isDraw ? 'draw' : (isWinner ? 'win' : 'loss'), beforeMode, afterMode, delta, placement, room.matchDbId, id);
      }

      const title = isDraw ? 'Ничья' : (isWinner ? 'Победа!' : 'Поражение');
      const body = isDraw
        ? `Матч завершился ничьей. +${xpGain} XP, +${coinGain} монет.`
        : (isWinner
          ? `Вы выиграли матч. Рейтинг ${delta >= 0 ? '+' : ''}${delta}, +${xpGain} XP, +${coinGain} монет.`
          : `Вы проиграли матч. Рейтинг ${delta}, +${xpGain} XP, +${coinGain} монет.`);
      insNotif.run(id, 'match_result', title, body, JSON.stringify({ roomId: room.id, matchId: room.matchDbId, delta, xpGain, coinGain }));
    }
    if (room.matchDbId) {
      db.prepare('UPDATE matches SET ended_at = ?, loser_id = ? WHERE id = ?').run(now, loserId || null, room.matchDbId);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function getStateForUser(userId) {
  const room = getRoomByUser(userId);
  if (!room) return null;
  const base = {
    room: roomSummary(room),
  };
  if (room.game) {
    base.game = room.game.getStateForPlayer(userId);
    base.game.legalAttacks = room.game.legalAttacksFor(userId);
    base.game.legalTransfers = room.game.legalTransfersFor(userId);
    // legal defenses per undefended card
    const defenses = {};
    for (const pair of room.game.table) {
      if (pair.attack && !pair.defend) {
        defenses[pair.attack.id] = room.game.legalDefensesFor(userId, pair.attack.id);
      }
    }
    base.game.legalDefenses = defenses;
  }
  return base;
}

function quickMatch(user, prefs = {}) {
  const mode = ['podkidnoy', 'perevodnoy'].includes(prefs.mode) ? prefs.mode : 'podkidnoy';
  const deckSize = [24,36,52].includes(Number(prefs.deckSize)) ? Number(prefs.deckSize) : 36;
  const playersWanted = [2,3,4,5,6].includes(Number(prefs.playersWanted)) ? Number(prefs.playersWanted) : 2;

  // remove stale queue entries
  const now = Date.now();
  for (let i = queues.length - 1; i >= 0; i--) {
    if (now - queues[i].ts > 120000) queues.splice(i, 1);
  }
  // already in queue?
  const existingIdx = queues.findIndex(q => q.userId === user.id);
  if (existingIdx >= 0) queues.splice(existingIdx, 1);

  // find matching room in lobby
  for (const room of rooms.values()) {
    if (room.status === 'lobby' && !room.settings.private &&
        room.settings.mode === mode && room.settings.deckSize === deckSize &&
        room.settings.maxPlayers === playersWanted && room.players.length < room.settings.maxPlayers) {
      const res = joinRoomByCode(user, room.id);
      if (res.ok) {
        // auto ready
        const p = room.players.find(x => x.id === user.id);
        if (p) p.ready = true;
        // auto start if full
        if (room.players.length >= room.settings.maxPlayers && room.players.every(x => x.ready)) {
          startRoomGame(room);
        }
        return { ok: true, room, matched: true };
      }
    }
  }

  // find matching queue entry
  const matchIdx = queues.findIndex(q => q.userId !== user.id && q.mode === mode && q.deckSize === deckSize && q.playersWanted === playersWanted);
  if (matchIdx >= 0) {
    const other = queues.splice(matchIdx, 1)[0];
    // create room for both
    const room = createRoom({ id: other.userId, username: other.name, avatar: other.avatar, avatar_frame: other.avatarFrame }, { mode, deckSize, maxPlayers: playersWanted, private: false });
    // host is other user; mark ready
    const hostP = room.players.find(p => p.id === other.userId);
    if (hostP) hostP.ready = true;
    // join current user
    const joinRes = joinRoomInternal(room, user);
    if (joinRes.ok) {
      const p = room.players.find(x => x.id === user.id);
      if (p) p.ready = true;
      if (room.players.length >= room.settings.maxPlayers) {
        startRoomGame(room);
      }
      return { ok: true, room, matched: true, otherUserId: other.userId };
    }
  }

  // add to queue
  queues.push({ userId: user.id, name: user.username, avatar: user.avatar || '', avatarFrame: user.avatar_frame || 'default', mode, deckSize, playersWanted, ts: Date.now() });
  return { ok: true, queued: true };
}

function cancelQuickMatch(userId) {
  const idx = queues.findIndex(q => q.userId === userId);
  if (idx >= 0) queues.splice(idx, 1);
  return { ok: true };
}

function getQueueEntry(userId) {
  return queues.find(q => q.userId === userId) || null;
}

module.exports = {
  createRoom, joinRoomByCode, leaveRoom, setReady, startGame, applyAction,
  getRoomByUser, getRoom, getStateForUser, listPublicRooms, roomSummary,
  quickMatch, cancelQuickMatch, getQueueEntry,
};
