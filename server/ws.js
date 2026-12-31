const { WebSocketServer } = require('ws');
const { getUserBySession, publicUser } = require('./auth');
const rooms = require('./rooms');
const { db } = require('./db');

const clients = new Map(); // userId -> Set<ws>
const socketUser = new WeakMap(); // ws -> userId

function send(ws, type, payload = {}) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify({ type, ...payload }));
  }
}

function sendToUser(userId, type, payload = {}) {
  const set = clients.get(userId);
  if (!set) return;
  for (const ws of set) send(ws, type, payload);
}

function broadcastRoom(roomId, type, payload = {}) {
  const room = rooms.getRoom(roomId);
  if (!room) return;
  for (const p of room.players) {
    sendToUser(p.id, type, payload);
  }
}

function broadcastRoomState(roomId) {
  const room = rooms.getRoom(roomId);
  if (!room) return;
  for (const p of room.players) {
    const state = rooms.getStateForUser(p.id);
    sendToUser(p.id, 'room_state', { state });
  }
}

function onlineUserIds() {
  return Array.from(clients.keys());
}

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

function getTokenFromReq(req) {
  try {
    const url = new URL(req.url, 'http://localhost');
    const q = url.searchParams.get('token');
    if (q) return q;
  } catch {}
  const cookies = parseCookies(req);
  if (cookies.session) return cookies.session;
  return '';
}

function attach(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const token = getTokenFromReq(req);
    const user = getUserBySession(token);
    if (!user) {
      send(ws, 'error', { message: 'Не авторизован.' });
      ws.close();
      return;
    }
    const userId = user.id;
    socketUser.set(ws, userId);
    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId).add(ws);

    send(ws, 'hello', { user: publicUser(user) });
    // if user is in a room, send state
    const state = rooms.getStateForUser(userId);
    if (state) send(ws, 'room_state', { state });

    // notify friends online? (lightweight)
    broadcastPresence(userId, true);

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      handleMessage(ws, userId, msg).catch(err => {
        console.error('ws handler error', err);
        send(ws, 'error', { message: 'Внутренняя ошибка.' });
      });
    });

    ws.on('close', () => {
      const set = clients.get(userId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          clients.delete(userId);
          broadcastPresence(userId, false);
        }
      }
    });
  });

  function broadcastPresence(userId, online) {
    // notify friends
    try {
      const friendRows = db.prepare('SELECT friend_id as id FROM friends WHERE user_id = ?').all(userId);
      for (const row of friendRows) {
        sendToUser(row.id, 'presence', { userId, online });
      }
    } catch {}
  }

  async function handleMessage(ws, userId, msg) {
    const type = msg.type;
    const { getUserById } = require('./auth');
    const user = getUserById(userId);
    if (!user) return send(ws, 'error', { message: 'Пользователь не найден.' });

    switch (type) {
      case 'ping':
        send(ws, 'pong', { t: Date.now() });
        return;

      case 'room_create': {
        const room = rooms.createRoom(user, msg.settings || {});
        send(ws, 'room_created', { room: rooms.roomSummary(room) });
        broadcastRoomState(room.id);
        return;
      }

      case 'room_join': {
        const res = rooms.joinRoomByCode(user, msg.code);
        if (!res.ok) return send(ws, 'error', { message: res.error });
        broadcastRoomState(res.room.id);
        return;
      }

      case 'room_leave': {
        const room = rooms.getRoomByUser(userId);
        const res = rooms.leaveRoom(userId);
        send(ws, 'room_left', { ok: true });
        if (room) broadcastRoomState(room.id);
        return;
      }

      case 'room_ready': {
        const res = rooms.setReady(userId, !!msg.ready);
        if (!res.ok) return send(ws, 'error', { message: res.error });
        broadcastRoomState(res.room.id);
        return;
      }

      case 'room_start': {
        const res = rooms.startGame(userId);
        if (!res.ok) return send(ws, 'error', { message: res.error });
        broadcastRoomState(res.room.id);
        return;
      }

      case 'game_action': {
        const res = rooms.applyAction(userId, msg.action || {});
        if (!res.ok) {
          send(ws, 'action_error', { message: res.error });
          // also send fresh state
          const st = rooms.getStateForUser(userId);
          if (st) send(ws, 'room_state', { state: st });
          return;
        }
        const room = rooms.getRoomByUser(userId);
        if (room) broadcastRoomState(room.id);
        return;
      }

      case 'quick_match': {
        const res = rooms.quickMatch(user, msg.prefs || {});
        if (!res.ok) return send(ws, 'error', { message: res.error });
        if (res.queued) {
          send(ws, 'quick_match_queued', { ok: true });
        } else if (res.room) {
          // notify both players
          broadcastRoomState(res.room.id);
          if (res.otherUserId) {
            const otherState = rooms.getStateForUser(res.otherUserId);
            if (otherState) sendToUser(res.otherUserId, 'room_state', { state: otherState });
          }
        }
        return;
      }

      case 'quick_match_cancel': {
        rooms.cancelQuickMatch(userId);
        send(ws, 'quick_match_cancelled', { ok: true });
        return;
      }

      case 'invite_friend': {
        const friendId = Number(msg.friendId);
        const room = rooms.getRoomByUser(userId);
        if (!room) return send(ws, 'error', { message: 'Сначала создайте комнату.' });
        if (!friendId) return send(ws, 'error', { message: 'Некорректный друг.' });
        // verify friendship
        const isFriend = db.prepare('SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?').get(userId, friendId);
        if (!isFriend) return send(ws, 'error', { message: 'Этот игрок не в вашем списке друзей.' });
        db.prepare('INSERT INTO notifications (user_id, type, title, body, data_json) VALUES (?, ?, ?, ?, ?)')
          .run(friendId, 'game_invite', 'Приглашение в игру', `${user.username} приглашает вас в комнату ${room.id}.`, JSON.stringify({ roomCode: room.id, fromUserId: userId, fromName: user.username }));
        sendToUser(friendId, 'notification', { notification: { type: 'game_invite', title: 'Приглашение в игру', body: `${user.username} приглашает вас в комнату ${room.id}.`, data: { roomCode: room.id } } });
        send(ws, 'invite_sent', { ok: true });
        return;
      }

      case 'sync': {
        const st = rooms.getStateForUser(userId);
        send(ws, 'room_state', { state: st });
        return;
      }

      default:
        send(ws, 'error', { message: 'Неизвестное сообщение.' });
    }
  }

  return { wss, sendToUser, broadcastRoom, broadcastRoomState, onlineUserIds };
}

module.exports = { attach, sendToUser, broadcastRoomState, onlineUserIds };
