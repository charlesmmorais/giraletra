import { $, esc, connect, call, store, clock, sound, narrator, confetti, floatReaction, toast, pips } from './common.js';

const KEY = 'giraletra:tv';
const app = $('#app');
const socket = connect();
let session = store.get(KEY);
let state = null, tvHost = false, lastEvent = null, qr = null, lastCard = 0, lastSecond = -1;

socket.on('connect', async () => {
  $('#offline').hidden = true;
  const sala = new URLSearchParams(location.search).get('sala');
  let r;
  if (session?.code && (!sala || sala === session.code)) r = await call(socket, 'resume', { code: session.code, token: session.token, role: 'tv' });
  else if (sala) r = await call(socket, 'resume', { code: sala, role: 'tv' });
  if (!r || r.error) {
    if (r?.error) toast(r.error, 'bad');
    r = await call(socket, 'createTV', {});
    if (r.error) return toast(r.error, 'bad');
  }
  tvHost = r.tvHost;
  session = { code: r.code, token: r.token || (r.tvHost ? session?.token : null) };
  store.set(KEY, session);
  history.replaceState(null, '', '/tv?sala=' + r.code);
  state = r.state;
  clock.sync(state.now);
  if (lastEvent === null) lastEvent = state.events.at(-1)?.id || 0;
  loadQr();
  render();
});
socket.on('disconnect', () => { $('#offline').hidden = false; });
socket.on('state', s => { clock.sync(s.now); state = s; announce(); render(); });
socket.on('reaction', r => {
  const p = state?.players.find(x => x.id === r.playerId);
  floatReaction(r.emoji, p?.name, p?.color);
  sound.pop();
});

async function loadQr() {
  try { qr = await (await fetch('/api/qr?sala=' + state.code)).json(); render(); } catch { /* QR opcional */ }
}

const player = id => state.players.find(p => p.id === id);
const nameOf = id => player(id)?.name || '?';

// Eventos viram som, narração e efeitos.
function announce() {
  const fresh = state.events.filter(e => e.id > lastEvent);
  lastEvent = state.events.at(-1)?.id ?? lastEvent;
  for (const e of fresh) {
    const p = player(e.playerId);
    if (e.type === 'join') sound.pop();
    else if (e.type === 'card') { sound.card(); narrator.say(e.level > 1 ? `Prorrogação! ${Math.min(e.level, 20)} respostas por vez. Nova carta: ${e.category}.` : `Nova carta: ${e.category}.`, { interrupt: true }); }
    else if (e.type === 'play') { sound.lock(); if (p?.bot && e.words?.length) narrator.say(e.words.join(', ')); }
    else if (e.type === 'out') { sound.out(); toast(e.reason === 'time' ? `⏰ Tempo esgotado para ${p?.name}` : `🚪 ${p?.name} saiu da rodada`); }
    else if (e.type === 'veto') { sound.veto(); toast(`👎 Contestado! ${p?.name} está fora`, 'bad'); narrator.say(`Contestado! ${p?.name} está fora.`); }
    else if (e.type === 'win') { sound.win(); confetti(e.final ? 6000 : 3000); narrator.say(e.final ? `${p?.name} venceu o jogo!` : `${p?.name} leva ${e.cards === 1 ? 'a carta' : e.cards + ' cartas'}!`, { interrupt: true }); }
    else if (e.type === 'host') toast(`👑 ${p?.name} agora é o anfitrião`);
  }
}

app.addEventListener('click', e => {
  const b = e.target.closest('[data-do],[data-mode]');
  if (!b || b.disabled) return;
  if (b.dataset.mode) return call(socket, 'act', { type: 'mode', mode: b.dataset.mode }).then(r => r.error && toast(r.error, 'bad'));
  call(socket, 'act', { type: b.dataset.do }).then(r => r.error && toast(r.error, 'bad'));
});

// Som só começa após um gesto (regra dos navegadores).
const gate = $('#sound-gate');
function unlockSound() { if (sound.unlock()) gate.hidden = true; }
gate.hidden = false;
gate.addEventListener('click', unlockSound);
addEventListener('pointerdown', unlockSound);
addEventListener('keydown', e => {
  unlockSound();
  const k = e.key.toLowerCase();
  if (k === 'm') toast(sound.toggle() ? '🔇 Som desligado' : '🔊 Som ligado');
  else if (k === 'n') toast(narrator.toggle() ? '🗣️ Narrador ligado' : '🤐 Narrador desligado');
  else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  else if (k === 'enter' && tvHost && state && state.phase !== 'playing' && state.players.length >= 2) call(socket, 'act', { type: 'start' });
});

// ---------- telas ----------
function render() {
  if (!state) return;
  app.className = 'tv-' + state.phase;
  app.innerHTML = state.phase === 'lobby' ? lobby() : state.phase === 'playing' ? board() : results();
  if (state.phase === 'playing') frame();
}

function lobby() {
  const modes = Object.entries(state.modes).map(([k, m]) => `<button class="seg ${state.mode === k ? 'on' : ''}" data-mode="${k}" ${tvHost ? '' : 'disabled'}>${m.label}<small>${m.seconds}s</small></button>`).join('');
  return `<section class="tv-lobby">
    <div class="tv-intro">
      <h1 class="logo">Gira<span>Letra</span></h1>
      <p class="lead">Uma categoria. Uma roda de letras. Fale uma palavra, trave a inicial e passe a vez antes que o tempo acabe.</p>
      <ol class="steps"><li>Aponte a câmera do celular para o QR code</li><li>Digite seu nome</li><li>O anfitrião 👑 inicia a partida</li></ol>
      <h3>Modo</h3><div class="segs">${modes}</div>
      ${tvHost ? `<div class="row"><button class="ghost" data-do="bot" ${state.players.length >= 8 ? 'disabled' : ''}>🤖 Adicionar robô</button><button class="primary" data-do="start" ${state.players.length >= 2 ? '' : 'disabled'}>▶ Iniciar (Enter)</button></div>` : ''}
    </div>
    <div class="tv-join card">
      <div class="qr">${qr?.svg || '<div class="qr-wait"></div>'}</div>
      <p class="join-url">ou abra no celular <b>${esc((qr?.url || '').replace(/^https?:\/\//, '').replace(/\/?\?sala=.*/, ''))}</b></p>
      <p class="join-code">código <strong>${esc(state.code)}</strong></p>
      <ul class="tv-roster">${state.players.map(p => `<li style="--c:${p.color}" class="${p.connected ? '' : 'away'}"><span class="av">${p.avatar}</span>${esc(p.name)}${p.id === state.hostId ? ' 👑' : ''}</li>`).join('') || '<li class="empty">Esperando jogadores…</li>'}</ul>
    </div>
  </section>`;
}

function wheel() {
  const n = state.letters.length;
  return [...state.letters].map((c, i) => {
    const a = (i / n) * 2 * Math.PI;
    const t = state.trail.find(x => x.letter === c);
    const owner = t && player(t.playerId);
    const fresh = state.lastPlay && !state.lastPlay.overturned && state.lastPlay.letters.includes(c) && t?.playId === state.lastPlay.id;
    return `<b class="${t ? 'locked' : ''} ${fresh ? 'fresh' : ''}" style="left:${50 + 41 * Math.sin(a)}%;top:${50 - 41 * Math.cos(a)}%;${owner ? `--c:${owner.color}` : ''}">${c}</b>`;
  }).join('');
}

function board() {
  const turn = player(state.turnId);
  const newCard = state.cardEpoch !== lastCard;
  lastCard = state.cardEpoch;
  const lp = state.lastPlay;
  const veto = lp && !lp.overturned && clock.now() < lp.until && lp.vetoes.length ? `<div class="tv-veto">👎 ${lp.vetoes.length}/${lp.needed} contestaram ${esc(nameOf(lp.playerId))}</div>` : '';
  return `<section class="tv-board">
    <aside class="tv-left">
      <div class="cat-card ${newCard ? 'flip' : ''}"><small>Rodada ${state.round} · ${state.level > 1 ? `<b class="hot">Prorrogação ×${state.level}</b>` : '1 carta'}</small><h2>${esc(state.category)}</h2>
        <p>${state.need > 1 ? `${state.need} respostas por vez, com iniciais diferentes` : 'Uma resposta por vez'}</p></div>
      <ul class="tv-players">${state.players.map(p => `<li class="${p.id === state.turnId ? 'now' : ''} ${state.active.includes(p.id) ? '' : 'gone'}" style="--c:${p.color}">
        <span class="av">${p.avatar}</span><span class="nm">${esc(p.name)}</span><span class="pips">${pips(p.score, state.target)}</span></li>`).join('')}</ul>
    </aside>
    <div class="tv-wheel-wrap"><div class="tv-wheel">${wheel()}
      <div class="hub" style="--c:${turn?.color || '#fff'}"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/><circle class="fg" cx="50" cy="50" r="46"/></svg>
        <div class="hub-in"><span class="hub-av">${turn?.avatar || ''}</span><strong data-clock></strong><small>${esc(turn?.name || '')}</small></div></div>
    </div>${veto}</div>
    <aside class="tv-right"><h3>Trilha da carta</h3>
      <ul class="tv-trail">${state.trail.slice().reverse().slice(0, 12).map(t => { const p = player(t.playerId); return `<li style="--c:${p?.color}"><b>${t.letter}</b><span>${t.word ? esc(t.word) : '<i>em voz alta</i>'}</span>${t.known ? '<em title="no dicionário">✓</em>' : ''}<small>${p?.avatar || ''}</small></li>`; }).join('') || '<li class="empty">Nenhuma letra travada ainda</li>'}</ul>
      <p class="free">${state.letters.length - state.used.length} letras livres</p>
    </aside>
  </section>`;
}

function results() {
  const champ = player(state.winners[0]);
  const final = state.phase === 'finished';
  const ranked = state.players.slice().sort((a, b) => b.score - a.score);
  return `<section class="tv-results">
    <div class="spot" style="--c:${champ?.color || '#fff'}"><span class="big-av">${champ?.avatar || '🃏'}</span>
      <h1>${champ ? `${esc(champ.name)} ${final ? 'venceu o jogo!' : `leva ${state.level === 1 ? 'a carta' : state.level + ' cartas'}!`}` : 'Rodada encerrada'}</h1>
      <p class="lead">${final ? 'Fim de jogo' : `Primeiro a ${state.target} cartas vence`}</p></div>
    <ol class="tv-rank">${ranked.map((p, i) => `<li style="--c:${p.color};--i:${i}"><span class="pos">${i + 1}º</span><span class="av">${p.avatar}</span><span class="nm">${esc(p.name)}</span><span class="pips">${pips(p.score, state.target)}</span></li>`).join('')}</ol>
    ${final && state.awards?.length ? `<div class="awards tv-awards">${state.awards.map(a => `<div><span>${a.icon}</span><b>${esc(a.title)}</b><small>${esc(nameOf(a.playerId))} · ${esc(a.detail)}</small></div>`).join('')}</div>` : ''}
    <p class="hint">${tvHost ? 'Enter para continuar · ' : ''}${esc(nameOf(state.hostId))} 👑 continua pelo celular</p>
  </section>`;
}

// ---------- animação do relógio ----------
function frame() {
  if (state?.phase !== 'playing') return;
  const left = Math.max(0, state.deadline - clock.now());
  const sec = Math.ceil(left / 1000);
  const hub = $('.hub');
  if (hub) {
    hub.style.setProperty('--p', (left / (state.seconds * 1000)).toFixed(4));
    hub.classList.toggle('urgent', sec <= 3);
    $('[data-clock]').textContent = sec;
  }
  if (sec !== lastSecond) { lastSecond = sec; if (sec <= 3 && sec > 0) sound.tick(sec === 1); }
}
(function loop() { frame(); requestAnimationFrame(loop); })();
