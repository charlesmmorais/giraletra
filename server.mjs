import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import QRCode from 'qrcode';
import { Server } from 'socket.io';
import { Game, GameError, MODES } from './src/game.mjs';

const PORT = Number(process.env.PORT) || 3000;
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 8192, pingInterval: 10000, pingTimeout: 8000 });

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(compression());
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'microphone=(self), camera=()',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'none'",
  });
  next();
});
app.use(express.static(path.join(ROOT, 'public'), { maxAge: 0 }));
app.get('/tv', (req, res) => res.sendFile(path.join(ROOT, 'public', 'tv.html')));
app.get('/healthz', (req, res) => res.send('ok'));

// ---------- endereços ----------
function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  return 'localhost';
}
function baseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  const proto = req.protocol;
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host)) return `${proto}://${lanAddress()}:${host.split(':')[1] || PORT}`;
  return `${proto}://${host}`;
}
const clientIp = h => String(h.headers['fly-client-ip'] || h.headers['x-forwarded-for'] || h.address || h.ip || '').split(',')[0].trim().replace(/^::ffff:/, '');
const isPrivate = ip => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fe80:|fc|fd)/.test(ip);

app.get('/api/qr', async (req, res) => {
  const code = String(req.query.sala || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const url = `${baseUrl(req)}/?sala=${code}`;
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, color: { dark: '#0b1030', light: '#ffffff' } });
  res.json({ url, svg });
});

// TV aberta na mesma casa (mesmo IP público, ou rede local quando o servidor roda em casa).
app.get('/api/near', (req, res) => {
  const ip = clientIp({ headers: req.headers, ip: req.ip });
  const candidates = [...rooms.values()].filter(r => r.tvs > 0 && r.game.phase !== 'finished' && (r.ip === ip || (isPrivate(ip) && isPrivate(r.ip))));
  const room = candidates.sort((a, b) => b.created - a.created)[0];
  res.json(room ? { code: room.code, players: room.game.players.length } : {});
});

// ---------- salas ----------
const rooms = new Map();
const creations = new Map(); // ip -> horários de criação recentes

function newRoom(mode, ip) {
  const now = Date.now();
  const recent = (creations.get(ip) || []).filter(t => now - t < 600000);
  if (recent.length >= 30) throw new GameError('Muitas salas criadas. Aguarde alguns minutos.');
  creations.set(ip, [...recent, now]);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do code = Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join(''); while (rooms.has(code));
  const room = { code, game: new Game({ code, mode }), tokens: new Map(), tvToken: null, tvs: 0, ip, created: now, seen: now, hostTimer: null };
  rooms.set(code, room);
  return room;
}

const view = room => ({ ...room.game.toJSON(), tvs: room.tvs, tvHost: Boolean(room.tvToken), now: Date.now() });
const emit = room => io.to(room.code).emit('state', view(room));
const token = () => randomBytes(18).toString('base64url');
const findRoom = code => rooms.get(String(code || '').toUpperCase().trim()) || (() => { throw new GameError('Sala não encontrada. Confira o código.'); })();

function socketsOf(room, playerId) {
  return [...(io.sockets.adapter.rooms.get(room.code) || [])].filter(id => io.sockets.sockets.get(id)?.data.playerId === playerId);
}

function attach(socket, room, data) {
  socket.join(room.code);
  socket.data = { ...data, code: room.code };
  room.seen = Date.now();
  if (data.role === 'tv') room.tvs++;
  if (data.playerId) {
    const p = room.game.player(data.playerId);
    if (p) p.connected = true;
  }
  return { code: room.code, playerId: data.playerId || null, role: data.role, tvHost: Boolean(data.tvHost), state: view(room) };
}

io.on('connection', socket => {
  const ip = clientIp({ headers: socket.handshake.headers, address: socket.handshake.address });
  let lastReaction = 0;
  const on = (event, fn) => socket.on(event, async (payload, ack) => {
    try {
      const result = await fn(payload && typeof payload === 'object' ? payload : {});
      if (typeof ack === 'function') ack({ ok: true, ...result });
    } catch (e) {
      if (!(e instanceof GameError)) console.error(e);
      if (typeof ack === 'function') ack({ error: e instanceof GameError ? e.message : 'Algo deu errado. Tente de novo.' });
    }
  });
  const leaveCurrent = () => { if (socket.data.code) { detach(socket); socket.leave(socket.data.code); socket.data = {}; } };

  on('create', ({ name, mode }) => {
    leaveCurrent();
    const room = newRoom(mode, ip);
    const p = room.game.addPlayer(name);
    const t = token();
    room.tokens.set(t, p.id);
    const res = attach(socket, room, { role: 'player', playerId: p.id });
    emit(room);
    return { ...res, token: t };
  });

  on('createTV', ({ mode }) => {
    leaveCurrent();
    const room = newRoom(mode, ip);
    room.tvToken = token();
    const res = attach(socket, room, { role: 'tv', tvHost: true });
    emit(room);
    return { ...res, token: room.tvToken };
  });

  on('join', ({ code, name }) => {
    leaveCurrent();
    const room = findRoom(code);
    const p = room.game.addPlayer(name);
    const t = token();
    room.tokens.set(t, p.id);
    const res = attach(socket, room, { role: 'player', playerId: p.id });
    emit(room);
    return { ...res, token: t };
  });

  // Volta à sala depois de recarregar a página, ou conecta uma TV como tela de exibição.
  on('resume', ({ code, token: t, role }) => {
    leaveCurrent();
    const room = findRoom(code);
    let data;
    if (t && t === room.tvToken) data = { role: 'tv', tvHost: true };
    else if (t && room.tokens.has(t) && room.game.player(room.tokens.get(t))) data = { role: 'player', playerId: room.tokens.get(t) };
    else if (role === 'tv') data = { role: 'tv', tvHost: false };
    else throw new GameError('Sua vaga nesta sala expirou. Entre de novo.');
    const res = attach(socket, room, data);
    emit(room);
    return res;
  });

  on('act', ({ type, letters, words, mode, playerId }) => {
    const room = findRoom(socket.data.code);
    const g = room.game, me = socket.data.playerId;
    const host = socket.data.tvHost || (me && me === g.hostId);
    const needHost = () => { if (!host) throw new GameError('Só o anfitrião pode fazer isso.'); };
    room.seen = Date.now();
    switch (type) {
      case 'start': needHost(); g.start(); break;
      case 'mode': needHost(); g.setMode(mode); break;
      case 'bot': needHost(); g.addBot(); break;
      case 'kick': needHost(); if (playerId === me) throw new GameError('Use “Sair da sala”.'); g.removePlayer(playerId); for (const [t, id] of room.tokens) if (id === playerId) room.tokens.delete(t); break;
      case 'leave': if (!me) throw new GameError('Você não está jogando.'); g.removePlayer(me); for (const [t, id] of room.tokens) if (id === me) room.tokens.delete(t); detach(socket); socket.leave(room.code); socket.data = {}; break;
      case 'play': g.play(me, letters, words); break;
      case 'pass': g.pass(me); break;
      case 'veto': g.veto(me); break;
      default: throw new GameError('Ação desconhecida.');
    }
    emit(room);
    return {};
  });

  on('react', ({ emoji }) => {
    const room = rooms.get(socket.data.code);
    if (!room || !['😂', '🔥', '😱', '👏', '🤔', '😈'].includes(emoji) || Date.now() - lastReaction < 600) return {};
    lastReaction = Date.now();
    io.to(room.code).emit('reaction', { playerId: socket.data.playerId || null, emoji });
    return {};
  });

  socket.on('disconnect', () => detach(socket));
});

function detach(socket) {
  const { code, playerId, role } = socket.data || {};
  const room = rooms.get(code);
  if (!room) return;
  if (role === 'tv') room.tvs = Math.max(0, room.tvs - 1);
  if (playerId && socketsOf(room, playerId).filter(id => id !== socket.id).length === 0) {
    const p = room.game.player(playerId);
    if (p) p.connected = false;
    // Anfitrião sumiu? Depois de 12 s, a coroa passa para outra pessoa conectada.
    if (room.game.hostId === playerId) {
      clearTimeout(room.hostTimer);
      room.hostTimer = setTimeout(() => {
        const host = room.game.player(room.game.hostId);
        if (host && !host.connected) { room.game.reassignHost(); emit(room); }
      }, 12000);
    }
  }
  emit(room);
}

// Relógio do jogo: tempo esgotado, robôs e limpeza de salas abandonadas.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const empty = !io.sockets.adapter.rooms.get(code)?.size;
    if (empty && now - room.seen > 2 * 3600 * 1000) { rooms.delete(code); continue; }
    if (empty) continue;
    room.seen = now;
    if (room.game.tick()) emit(room);
  }
}, 100).unref();

server.listen(PORT, '0.0.0.0', () => {
  const lan = lanAddress();
  console.log(`Gira Letra pronto!\n  TV e celulares: http://${lan}:${PORT}\n  Neste PC:       http://localhost:${PORT}\n  (forçar tabuleiro: /tv · forçar controle: /?controle)`);
  console.log('Modos:', Object.values(MODES).map(m => `${m.label} (${m.seconds}s)`).join(' · '));
});

export { server, rooms };
