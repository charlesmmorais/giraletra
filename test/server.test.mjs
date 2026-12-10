// Ponta a ponta: sala, entrada, turno, contestação e reconexão via Socket.IO.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { io } from 'socket.io-client';

const PORT = 18391;
const URL = `http://localhost:${PORT}`;
const ask = (s, ev, data) => new Promise(res => s.emit(ev, data, res));
const nextState = (s, pred = () => true) => new Promise(res => { const f = st => { if (pred(st)) { s.off('state', f); res(st); } }; s.on('state', f); });

test('fluxo completo pela rede', async t => {
  const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(PORT) } });
  t.after(() => server.kill());
  await once(server.stdout, 'data');

  const page = await fetch(URL + '/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal((await fetch(URL + '/tv')).status, 200);
  const qr = await (await fetch(URL + '/api/qr?sala=ABCD')).json();
  assert.match(qr.url, /\?sala=ABCD$/);
  assert.doesNotMatch(qr.url, /localhost/);
  assert.match(qr.svg, /^<svg/);

  const a = io(URL, { transports: ['websocket'] }), b = io(URL, { transports: ['websocket'] }), tv = io(URL, { transports: ['websocket'] });
  t.after(() => { a.close(); b.close(); tv.close(); });
  const ra = await ask(a, 'create', { name: 'Ana' });
  assert.ok(ra.ok && /^[A-Z]{4}$/.test(ra.code));
  assert.match((await ask(b, 'join', { code: 'ZZZZ', name: 'Bia' })).error, /não encontrada/);
  const rb = await ask(b, 'join', { code: ra.code.toLowerCase(), name: 'Bia' });
  assert.ok(rb.ok);
  const rt = await ask(tv, 'resume', { code: ra.code, role: 'tv' });
  assert.equal(rt.role, 'tv');
  assert.equal(rt.tvHost, false);

  assert.match((await ask(b, 'act', { type: 'start' })).error, /anfitrião/);
  const started = nextState(tv, s => s.phase === 'playing');
  assert.ok((await ask(a, 'act', { type: 'start' })).ok);
  const s = await started;
  assert.equal(s.tvs, 1);
  assert.ok(!JSON.stringify(s).includes(ra.token), 'token vazou no estado público');

  const turn = s.turnId === ra.playerId ? a : b, other = turn === a ? b : a;
  assert.match((await ask(other, 'act', { type: 'play', letters: 'A' })).error, /sua vez/);
  assert.ok((await ask(turn, 'act', { type: 'play', letters: 'A', words: ['abacate'] })).ok);
  const over = nextState(tv, st => st.phase === 'between');
  assert.ok((await ask(other, 'act', { type: 'veto' })).ok);
  const end = await over;
  assert.equal(end.players.find(p => p.id === end.winners[0]).score, 1);

  // Reconexão com o token recupera o mesmo jogador.
  a.close();
  const a2 = io(URL, { transports: ['websocket'] });
  t.after(() => a2.close());
  const back = await ask(a2, 'resume', { code: ra.code, token: ra.token });
  assert.equal(back.playerId, ra.playerId);
  assert.match((await ask(a2, 'resume', { code: ra.code, token: 'falso' })).error, /expirou/);
});
