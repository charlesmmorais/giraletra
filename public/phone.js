import { $, esc, connect, call, store, clock, sound, preserveInputs, floatReaction, toast, pips, initialOf, normalize } from './common.js';

const KEY = 'giraletra:phone';
const REACTIONS = ['😂', '🔥', '😱', '👏', '🤔', '😈'];
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const canSpeak = Boolean(SR && window.isSecureContext);
const app = $('#app');
const params = new URLSearchParams(location.search);

// Endereço curto: na raiz, uma tela grande sem toque vira TV, a não ser que já exista
// uma TV aberta por perto. "?controle" força o modo celular e fica lembrado.
if (params.has('controle')) localStorage.setItem('giraletra:controle', '1');
if (params.has('tv')) localStorage.removeItem('giraletra:controle');
const bigScreen = innerWidth >= 1000 && navigator.maxTouchPoints === 0;
if (!store.get(KEY) && !params.get('sala') && !params.has('controle') && !localStorage.getItem('giraletra:controle') && (bigScreen || params.has('tv'))) {
  let nearCode = null;
  try { nearCode = (await (await fetch('/api/near')).json()).code; } catch { /* sem resposta: segue como TV */ }
  if (!nearCode || params.has('tv')) { location.replace('/tv'); await new Promise(() => {}); }
}

const socket = connect();
let session = store.get(KEY);
let me = null, state = null, lastEvent = 0;
let slots = [], slotKey = '', listening = false, recognition = null, heard = '';
let near = null, busy = false;

// ---------- conexão ----------
socket.on('connect', async () => {
  $('#offline').hidden = true;
  if (session?.code) {
    const r = await call(socket, 'resume', { code: session.code, token: session.token });
    if (r.error) { forget(); toast(r.error, 'bad'); render(); lookNear(); } else enter(r);
  } else { render(); lookNear(); }
});
socket.on('disconnect', () => { $('#offline').hidden = false; });
socket.on('state', s => { clock.sync(s.now); const prev = state; state = s; react(prev, s); render(); });
socket.on('reaction', r => {
  const p = state?.players.find(x => x.id === r.playerId);
  floatReaction(r.emoji, p?.name, p?.color);
});

function enter(r) {
  me = r.playerId;
  session = { code: r.code, token: r.token || session?.token };
  store.set(KEY, session);
  state = r.state;
  clock.sync(state.now);
  lastEvent = state.events.at(-1)?.id || 0;
  history.replaceState(null, '', '/?sala=' + r.code);
  render();
}
function forget() { store.del(KEY); session = null; state = null; me = null; history.replaceState(null, '', '/'); }

async function lookNear() {
  if (new URLSearchParams(location.search).get('sala')) return;
  try { near = await (await fetch('/api/near')).json(); if (near.code && !state) render(); } catch { /* sem TV por perto */ }
}

// ---------- reações a mudanças de estado ----------
const meP = () => state?.players.find(p => p.id === me);
const nameOf = id => state.players.find(p => p.id === id)?.name || '?';
const isHost = () => state && me && state.hostId === me;
const myTurn = () => state?.phase === 'playing' && state.turnId === me;

function react(prev, s) {
  for (const e of s.events.filter(e => e.id > lastEvent)) {
    if (e.type === 'veto' && e.playerId === me) { toast('Sua resposta foi contestada pelo grupo. Você saiu da rodada.', 'bad'); sound.veto(); }
    else if (e.type === 'veto') { toast(`${nameOf(e.playerId)} foi contestado e saiu!`); sound.veto(); }
    else if (e.type === 'out' && e.playerId === me && e.reason === 'time') { toast('⏰ Seu tempo acabou!', 'bad'); sound.out(); navigator.vibrate?.([80, 60, 80]); }
    else if (e.type === 'out') sound.out();
    else if (e.type === 'play') sound.lock();
    else if (e.type === 'host' && e.playerId === me) toast('👑 Agora você é o anfitrião.');
    else if (e.type === 'win') sound.win();
  }
  lastEvent = s.events.at(-1)?.id || lastEvent;
  if (s.phase === 'playing' && s.turnId === me && (!prev || prev.turnStart !== s.turnStart)) { sound.turn(); navigator.vibrate?.(120); }
  if (!s.players.some(p => p.id === me) && me) { forget(); toast('Você saiu da sala.'); }
}

// ---------- respostas do turno ----------
function ensureSlots() {
  const key = [state.cardEpoch, state.turnStart, state.need].join(':');
  if (key !== slotKey) { slotKey = key; slots = Array.from({ length: state.need }, () => ({ letter: '', word: '' })); heard = ''; stopListening(); }
}
function putLetter(c, word = '') {
  if (state.used.includes(c)) return toast(`A letra ${c} já está travada.`, 'bad');
  const at = slots.findIndex(s => s.letter === c);
  if (at >= 0) { slots[at] = word ? { letter: c, word } : { letter: '', word: '' }; return render(); }
  let i = slots.findIndex(s => !s.letter);
  if (i < 0) { if (slots.length !== 1) return toast('Toque numa resposta para trocá-la.'); i = 0; }
  slots[i] = { letter: c, word };
  sound.tap();
  render();
}
function putWord(raw) {
  const w = raw.replace(/\s+/g, ' ').trim();
  if (!w) return;
  const c = initialOf(w);
  if (!state.letters.includes(c)) return toast(`“${w}” começa com ${c || '?'}, que não está na roda.`, 'bad');
  if (state.trail.some(t => t.word && normalize(t.word) === normalize(w))) return toast(`“${w}” já foi dita nesta carta.`, 'bad');
  putLetter(c, w);
}

function listen() {
  if (listening) return stopListening();
  recognition = new SR();
  recognition.lang = 'pt-BR';
  recognition.interimResults = true;
  recognition.maxAlternatives = 5;
  recognition.onresult = ev => {
    const res = ev.results[ev.results.length - 1];
    heard = res[0].transcript;
    if (res.isFinal) {
      const taken = new Set(slots.map(s => s.letter));
      const alts = [...res].map(a => a.transcript.trim());
      const best = alts.find(a => { const c = initialOf(a); return state.letters.includes(c) && !state.used.includes(c) && !taken.has(c); }) || alts[0];
      heard = '';
      stopListening();
      putWord(best);
    } else render();
  };
  recognition.onerror = () => { stopListening(); toast('Não entendi. Tente de novo ou toque na letra.'); };
  recognition.onend = () => { listening = false; render(); };
  listening = true;
  heard = '';
  recognition.start();
  render();
}
function stopListening() { if (recognition) { try { recognition.abort(); } catch { /* ok */ } recognition = null; } listening = false; }

// ---------- ações ----------
async function act(type, extra = {}) {
  if (busy) return;
  busy = true;
  const r = await call(socket, 'act', { type, ...extra });
  busy = false;
  if (r.error) { toast(r.error, 'bad'); sound.veto(); }
  return r;
}

app.addEventListener('click', async e => {
  sound.unlock();
  const b = e.target.closest('[data-do],[data-letter],[data-slot],[data-mode],[data-react],[data-kick]');
  if (!b || b.disabled) return;
  if (b.dataset.letter) return putLetter(b.dataset.letter);
  if (b.dataset.slot) { slots[+b.dataset.slot] = { letter: '', word: '' }; return render(); }
  if (b.dataset.mode) return act('mode', { mode: b.dataset.mode });
  if (b.dataset.kick) return act('kick', { playerId: b.dataset.kick });
  if (b.dataset.react) { call(socket, 'react', { emoji: b.dataset.react }); return; }
  const what = b.dataset.do;
  if (what === 'create' || what === 'join' || what === 'near') {
    const name = $('#name')?.value.trim();
    localStorage.setItem('giraletra:name', name || '');
    const code = what === 'near' ? near.code : $('#code')?.value.trim().toUpperCase();
    if (what === 'join' && !/^[A-Z]{4}$/.test(code || '')) return toast('Digite o código de 4 letras.', 'bad');
    const r = await call(socket, what === 'create' ? 'create' : 'join', { name, code });
    if (r.error) return toast(r.error, 'bad');
    sound.pop();
    enter(r);
  } else if (what === 'share') {
    const url = `${location.origin}/?sala=${state.code}`;
    if (navigator.share) navigator.share({ title: 'Gira Letra', text: `Entra na minha sala do Gira Letra! Código ${state.code}`, url }).catch(() => {});
    else { await navigator.clipboard?.writeText(url); toast('Link copiado!'); }
  } else if (what === 'leave') {
    if (!confirm('Sair desta sala?')) return;
    await act('leave'); forget(); render();
  } else if (what === 'mic') listen();
  else if (what === 'type') { const input = $('#word'), v = input.value; input.value = ''; putWord(v); }
  else if (what === 'play') {
    const r = await act('play', { letters: slots.map(s => s.letter).join(''), words: slots.map(s => s.word) });
    if (r && !r.error) navigator.vibrate?.(30);
  } else if (what === 'pass') { if (confirm('Sair desta rodada?')) act('pass'); }
  else act(what);
});
app.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'word') { e.preventDefault(); const v = e.target.value; e.target.value = ''; putWord(v); }
  else if (e.target.id === 'code' || e.target.id === 'name') $('[data-do="join"]')?.click();
});
$('#mute').addEventListener('click', () => { sound.unlock(); $('#mute').textContent = sound.toggle() ? '🔇' : '🔊'; });
$('#mute').textContent = sound.muted ? '🔇' : '🔊';

// ---------- telas ----------
function render() {
  $('#room-chip').innerHTML = state ? `<span class="chip">Sala <b>${esc(state.code)}</b></span>` : '';
  preserveInputs(app, () => {
    app.className = 'screen-' + (state?.phase || 'home');
    app.innerHTML = !state ? home() : state.phase === 'lobby' ? lobby() : state.phase === 'playing' ? playing() : results();
  });
  tickClock();
}

function home() {
  const code = new URLSearchParams(location.search).get('sala') || '';
  const name = esc(localStorage.getItem('giraletra:name') || '');
  return `<section class="card hero">
    <div class="mini-wheel" aria-hidden="true">${[...'GIRALETRA'].map((c, i) => `<b style="--i:${i}">${c}</b>`).join('')}</div>
    <h1>Fale rápido.<br><span class="grad">Trave a letra.</span></h1>
    <p class="lead">Jogo de palavras para 2 a 8 pessoas. O celular é o seu controle; a TV, o tabuleiro.</p>
    ${near?.code && !code ? `<button class="near" data-do="near">📺 TV encontrada aqui perto · entrar na sala <b>${esc(near.code)}</b></button>` : ''}
    <label>Seu nome<input id="name" maxlength="18" autocomplete="nickname" enterkeyhint="go" value="${name}" placeholder="Como te chamam?"></label>
    <label>Código da sala<input id="code" class="code-input" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" enterkeyhint="go" placeholder="ABCD" value="${esc(code)}"></label>
    <div class="row"><button class="primary" data-do="join">Entrar</button><button class="ghost" data-do="create">✨ Criar sala</button></div>
    <p class="hint">Tem TV ou computador por perto? Abra <b>${esc(location.host)}</b> nele e escaneie o QR code. <a href="/tv">Usar este aparelho como TV</a></p>
  </section>`;
}

function roster(withKick) {
  return `<ul class="roster">${state.players.map(p => `<li class="${p.connected ? '' : 'away'}" style="--c:${p.color}">
    <span class="av">${p.avatar}</span><span class="nm">${esc(p.name)}${p.id === me ? ' <em>(você)</em>' : ''}</span>
    ${p.id === state.hostId ? '<span title="Anfitrião">👑</span>' : ''}${p.bot ? '<span class="tag">robô</span>' : !p.connected ? '<span class="tag">offline</span>' : ''}
    ${withKick && p.id !== me ? `<button class="x" data-kick="${p.id}" aria-label="Remover ${esc(p.name)}">✕</button>` : ''}</li>`).join('')}</ul>`;
}

function lobby() {
  const host = isHost(), enough = state.players.length >= 2;
  const modes = Object.entries(state.modes).map(([k, m]) => `<button class="seg ${state.mode === k ? 'on' : ''}" data-mode="${k}" ${host ? '' : 'disabled'}>${m.label}<small>${m.seconds}s</small></button>`).join('');
  return `<section class="card">
    <div class="room-code"><div><small>Código da sala</small><strong>${esc(state.code)}</strong></div><button class="ghost" data-do="share">📤 Convidar</button></div>
    ${roster(host)}
    <h3>Modo</h3><div class="segs">${modes}</div>
    ${host ? `<div class="row"><button class="ghost" data-do="bot" ${state.players.length >= 8 ? 'disabled' : ''}>🤖 Adicionar robô</button>
      <button class="primary" data-do="start" ${enough ? '' : 'disabled'}>▶ Iniciar partida</button></div>
      ${enough ? '' : '<p class="hint">Chame mais alguém ou adicione um robô.</p>'}`
      : `<p class="waiting"><span class="dots"></span> Aguardando ${esc(nameOf(state.hostId))} iniciar…</p>`}
    ${state.tvs ? '<p class="hint">📺 TV conectada.</p>' : `<a class="tvlink" href="/tv?sala=${esc(state.code)}" target="_blank" rel="noopener">📺 Abrir o tabuleiro numa TV ou computador</a>`}
    <button class="link" data-do="leave">Sair da sala</button>
  </section>`;
}

function trailHtml(limit = 6) {
  const items = state.trail.slice().reverse().slice(0, limit);
  if (!items.length) return '';
  return `<ul class="trail">${items.map(t => {
    const p = state.players.find(x => x.id === t.playerId);
    return `<li style="--c:${p?.color}"><b>${t.letter}</b><span>${t.word ? esc(t.word) : '<i>falada em voz alta</i>'}</span>${t.known ? '<em title="Está no dicionário">✓</em>' : ''}<small>${esc(p?.name || '')}</small></li>`;
  }).join('')}</ul>`;
}

function vetoCard() {
  const lp = state.lastPlay;
  if (!lp || lp.overturned || lp.playerId === me || meP()?.bot || clock.now() > lp.until) return '';
  const mine = lp.vetoes.includes(me);
  const what = lp.words.length ? lp.words.map(w => `“${esc(w)}”`).join(' e ') : `a letra ${lp.letters.split('').join(', ')}`;
  return `<div class="veto" data-until="${lp.until}"><p><b>${esc(nameOf(lp.playerId))}</b> respondeu ${what}. Vale?</p>
    <button class="${mine ? 'danger' : 'ghost'}" data-do="veto">👎 ${mine ? 'Contestado' : 'Não vale'} · ${lp.vetoes.length}/${lp.needed}</button><i class="veto-bar"></i></div>`;
}

function playing() {
  ensureSlots();
  const mine = myTurn(), out = !state.active.includes(me);
  const level = state.level > 1 ? `<span class="badge hot">Prorrogação · ${state.level} cartas</span>` : '<span class="badge">1 carta em jogo</span>';
  const status = mine ? '<strong class="go">Sua vez!</strong>' : out ? 'Você saiu desta rodada. Torça e conteste!' : `Vez de <b>${esc(nameOf(state.turnId))}</b>`;
  const full = slots.every(s => s.letter);
  const grid = `<div class="keys ${mine ? '' : 'idle'}">${[...state.letters].map(c => {
    const used = state.used.includes(c), sel = slots.some(s => s.letter === c);
    const owner = used && state.players.find(p => p.id === state.trail.find(t => t.letter === c)?.playerId);
    return `<button class="key ${used ? 'locked' : ''} ${sel ? 'sel' : ''}" ${owner ? `style="--c:${owner.color}"` : ''} data-letter="${c}" aria-pressed="${sel}" ${!mine || used ? 'disabled' : ''}>${c}</button>`;
  }).join('')}</div>`;
  const answer = mine ? `<div class="slots">${slots.map((s, i) => `<button class="slot ${s.letter ? 'filled' : ''}" data-slot="${i}" ${s.letter ? '' : 'disabled'}>
      <b>${s.letter || '?'}</b><span>${s.word ? esc(s.word) : s.letter ? 'falada em voz alta' : state.need > 1 ? `resposta ${i + 1}` : 'sua resposta'}</span></button>`).join('')}</div>
    <div class="say">${canSpeak ? `<button class="mic ${listening ? 'on' : ''}" data-do="mic" aria-label="Falar a palavra">🎙️</button>` : ''}
      <input id="word" placeholder="${listening ? (esc(heard) || 'Ouvindo…') : canSpeak ? 'Fale ou digite (opcional)' : 'Digite a palavra (opcional)'}" autocomplete="off" enterkeyhint="done" maxlength="40">
      <button class="ghost sm" data-do="type">OK</button></div>` : '';
  return `<section class="play">
    <div class="topline"><div>${level}<h2 class="cat">${esc(state.category)}</h2></div>
      <div class="ring" data-ring><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="fg" cx="50" cy="50" r="44"/></svg><span data-clock></span></div></div>
    <p class="status">${status}${state.need > 1 && mine ? ` · <b>${state.need} respostas</b> com iniciais diferentes` : ''}</p>
    ${answer}${grid}
    ${mine ? `<div class="row"><button class="primary big" data-do="play" ${full ? '' : 'disabled'}>Travar ${slots.map(s => s.letter).join(' + ') || ''}</button><button class="ghost" data-do="pass">Sair</button></div>` : vetoCard()}
    ${trailHtml()}
    <div class="scores">${state.players.map(p => `<span class="${p.id === state.turnId ? 'now' : ''} ${state.active.includes(p.id) ? '' : 'gone'}" style="--c:${p.color}">${p.avatar} ${esc(p.name)} <span class="pips">${pips(p.score, state.target)}</span></span>`).join('')}</div>
    <div class="reactions">${REACTIONS.map(r => `<button data-react="${r}" aria-label="Reagir ${r}">${r}</button>`).join('')}</div>
  </section>`;
}

function results() {
  const champ = state.players.find(p => p.id === state.winners[0]);
  const final = state.phase === 'finished';
  const ranked = state.players.slice().sort((a, b) => b.score - a.score);
  return `<section class="card result">
    <div class="trophy">${final ? '🏆' : '🃏'}</div>
    <h1>${champ ? `${esc(champ.name)} ${final ? 'venceu o jogo!' : `leva ${state.level === 1 ? 'a carta' : state.level + ' cartas'}!`}` : 'Rodada encerrada'}</h1>
    <ol class="rank">${ranked.map(p => `<li style="--c:${p.color}"><span class="av">${p.avatar}</span>${esc(p.name)}<span class="pips">${pips(p.score, state.target)}</span></li>`).join('')}</ol>
    ${final && state.awards?.length ? `<div class="awards">${state.awards.map(a => `<div><span>${a.icon}</span><b>${esc(a.title)}</b><small>${esc(nameOf(a.playerId))} · ${esc(a.detail)}</small></div>`).join('')}</div>` : ''}
    ${isHost() ? `<div class="row">${final ? '<button class="ghost" data-do="bot">🤖 + Robô</button>' : ''}<button class="primary big" data-do="start">${final ? '🔁 Jogar de novo' : '▶ Próxima rodada'}</button></div>` : `<p class="waiting"><span class="dots"></span> Aguardando ${esc(nameOf(state.hostId))}…</p>`}
    <div class="reactions">${REACTIONS.map(r => `<button data-react="${r}">${r}</button>`).join('')}</div>
  </section>`;
}

// ---------- relógio ----------
let lastSecond = -1;
function tickClock() {
  if (state?.phase !== 'playing') return;
  const left = Math.max(0, state.deadline - clock.now());
  const sec = Math.ceil(left / 1000);
  const ring = $('[data-ring]');
  if (ring) {
    ring.style.setProperty('--p', (left / (state.seconds * 1000)).toFixed(4));
    ring.classList.toggle('urgent', sec <= 3);
    $('[data-clock]').textContent = sec;
  }
  const veto = $('.veto');
  if (veto) {
    const rest = +veto.dataset.until - clock.now();
    if (rest <= 0) veto.remove(); else veto.style.setProperty('--v', (rest / 6000).toFixed(3));
  }
  if (sec !== lastSecond) { lastSecond = sec; if (myTurn() && sec <= 3 && sec > 0) { sound.tick(true); navigator.vibrate?.(25); } }
}
(function loop() { tickClock(); requestAnimationFrame(loop); })();
