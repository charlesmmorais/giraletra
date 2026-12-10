// Regras do Gira Letra, independentes de rede e de interface.
import { CATEGORIES, normalize, initialOf, isKnown } from './words.mjs';
import { botPlay, botDelay } from './bot.mjs';

export const LETTERS = 'ABCDEFGHIJLMNOPRSTUV'; // 20 letras: sem K, Q, W, X, Y, Z (raras no início de palavras em português)
export const MODES = {
  classico: { label: 'Clássico', seconds: 10, tag: 'c' },
  infantil: { label: 'Infantil', seconds: 15, tag: 'k' },
  desafio: { label: 'Desafio', seconds: 7, tag: 'd' },
};
export const MAX_PLAYERS = 8;
export const TARGET = 3;
export const VETO_MS = 6000;
const AVATARS = ['🦊', '🐼', '🐸', '🦁', '🐙', '🦄', '🐯', '🐵'];
const COLORS = ['#ffd166', '#5ad1ff', '#ff7aa8', '#7ee38f', '#b69cff', '#ff9a5a', '#4fe3d2', '#e6f07a'];
const BOT_NAMES = ['Robô Rita', 'Robô Tito', 'Robô Lia', 'Robô Beto', 'Robô Duda', 'Robô Gui', 'Robô Nina'];

export class GameError extends Error {}
const fail = message => { throw new GameError(message); };
const cleanText = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

export class Game {
  constructor({ code = 'TEST', mode = 'classico', clock = Date.now, rng = Math.random } = {}) {
    this.code = code;
    this.clock = clock;
    this.rng = rng;
    this.mode = MODES[mode] ? mode : 'classico';
    this.players = [];
    this.hostId = null;
    this.phase = 'lobby';
    this.round = 0;
    this.level = 1;
    this.category = null;
    this.cardEpoch = 0;
    this.deck = [];
    this.used = '';
    this.active = [];
    this.turnId = null;
    this.turnStart = 0;
    this.deadline = 0;
    this.botAt = 0;
    this.trail = [];
    this.lastPlay = null;
    this.winners = [];
    this.awards = null;
    this.events = [];
    this.seq = 0;
    this.nextId = 1;
  }

  log(type, data = {}) {
    this.events.push({ id: ++this.seq, type, at: this.clock(), ...data });
    if (this.events.length > 30) this.events.shift();
  }
  player(id) { return this.players.find(p => p.id === id); }
  get seconds() { return MODES[this.mode].seconds; }
  get need() { return Math.min(this.level, LETTERS.length - this.used.length); }
  get humans() { return this.players.filter(p => !p.bot); }

  addPlayer(name, { bot = false } = {}) {
    if (this.phase === 'playing') fail('A rodada está em andamento. Entre quando ela terminar.');
    if (this.players.length >= MAX_PLAYERS) fail('Sala cheia (máximo de 8).');
    const label = cleanText(name, 18);
    if (!label) fail('Digite seu nome.');
    if (this.players.some(p => normalize(p.name) === normalize(label))) fail('Já tem alguém com esse nome na sala.');
    const avatars = new Set(this.players.map(p => p.avatar));
    const colors = new Set(this.players.map(p => p.color));
    const p = {
      id: 'p' + this.nextId++, name: label, bot, score: 0, connected: bot,
      avatar: bot ? '🤖' : AVATARS.find(a => !avatars.has(a)) || '🙂',
      color: COLORS.find(c => !colors.has(c)) || '#ffffff',
      stats: { plays: 0, words: 0, totalMs: 0, fastest: null, vetoed: 0 },
    };
    this.players.push(p);
    if (!bot && !this.hostId) this.hostId = p.id;
    this.log('join', { playerId: p.id });
    return p;
  }

  addBot() {
    const taken = new Set(this.players.map(p => p.name));
    return this.addPlayer(BOT_NAMES.find(n => !taken.has(n)) || 'Robô ' + (this.players.length + 1), { bot: true });
  }

  removePlayer(id) {
    if (this.phase === 'playing') fail('Espere a rodada terminar.');
    const i = this.players.findIndex(p => p.id === id);
    if (i < 0) fail('Jogador não encontrado.');
    this.players.splice(i, 1);
    if (this.hostId === id) { this.hostId = null; this.reassignHost(); }
  }

  reassignHost() {
    const next = this.humans.find(p => p.connected && p.id !== this.hostId) || this.humans.find(p => p.id !== this.hostId);
    if (next) { this.hostId = next.id; this.log('host', { playerId: next.id }); }
  }

  setMode(mode) {
    if (this.phase === 'playing') fail('Espere a rodada terminar.');
    if (!MODES[mode]) fail('Modo inválido.');
    this.mode = mode;
    this.deck = [];
  }

  start() {
    if (this.phase === 'playing') fail('A rodada já está em andamento.');
    if (this.players.length < 2) fail('São necessários pelo menos dois jogadores.');
    if (this.phase === 'finished') {
      this.round = 0;
      this.awards = null;
      for (const p of this.players) { p.score = 0; p.stats = { plays: 0, words: 0, totalMs: 0, fastest: null, vetoed: 0 }; }
    }
    this.round++;
    this.level = 1;
    this.winners = [];
    this.lastPlay = null;
    this.active = this.players.map(p => p.id);
    this.phase = 'playing';
    this.log('round', { round: this.round });
    this.draw();
    this.beginTurn(this.players[(this.round - 1) % this.players.length].id);
  }

  draw() {
    const tag = MODES[this.mode].tag;
    if (!this.deck.length) this.deck = CATEGORIES.filter(c => c.modes.includes(tag)).map(c => c.name).filter(n => n !== this.category);
    this.category = this.deck.splice(Math.floor(this.rng() * this.deck.length), 1)[0];
    this.cardEpoch++;
    this.used = '';
    this.trail = [];
    this.log('card', { category: this.category, level: this.level });
  }

  beginTurn(id) {
    this.turnId = id;
    this.turnStart = this.clock();
    this.deadline = this.turnStart + this.seconds * 1000;
    this.botAt = this.player(id)?.bot ? this.turnStart + botDelay(this) : 0;
  }

  play(id, letters, words = []) {
    if (this.phase !== 'playing' || id !== this.turnId) fail('Não é a sua vez.');
    if (this.clock() >= this.deadline) fail('O tempo acabou.');
    const need = this.need;
    letters = String(letters || '').toUpperCase();
    if (letters.length !== need || new Set(letters).size !== need || [...letters].some(c => !LETTERS.includes(c) || this.used.includes(c)))
      fail(need === 1 ? 'Escolha uma letra livre.' : `Escolha ${need} letras livres e diferentes.`);
    words = (Array.isArray(words) ? words : []).slice(0, need).map(w => cleanText(w, 40));
    const said = new Set(this.trail.filter(t => t.word).map(t => normalize(t.word)));
    words.forEach((w, i) => {
      if (!w) return;
      if (initialOf(w) !== letters[i]) fail(`“${w}” não começa com ${letters[i]}.`);
      if (said.has(normalize(w))) fail(`“${w}” já foi dita nesta carta.`);
      said.add(normalize(w));
    });
    const p = this.player(id), ms = this.clock() - this.turnStart;
    Object.assign(p.stats, { plays: p.stats.plays + 1, words: p.stats.words + need, totalMs: p.stats.totalMs + ms, fastest: p.stats.fastest == null ? ms : Math.min(p.stats.fastest, ms) });
    const playId = ++this.seq;
    this.trail.push(...[...letters].map((letter, i) => ({ playId, playerId: id, letter, word: words[i] || '', known: words[i] ? isKnown(this.category, words[i]) : null })));
    this.used += letters;
    this.lastPlay = { id: playId, playerId: id, letters, words: words.filter(Boolean), until: this.clock() + VETO_MS, vetoes: [], epoch: this.cardEpoch, overturned: false };
    this.log('play', { playerId: id, letters, words: words.filter(Boolean), ms });
    if (this.used.length === LETTERS.length) {
      this.level++;
      this.log('overtime', { level: this.level });
      this.draw();
    }
    const idx = this.active.indexOf(id);
    this.beginTurn(this.active[(idx + 1) % this.active.length]);
  }

  pass(id) {
    if (this.phase !== 'playing' || id !== this.turnId) fail('Não é a sua vez.');
    this.log('out', { playerId: id, reason: 'pass' });
    this.eliminate(id);
  }

  vetoNeed(lp) {
    const voters = this.humans.filter(p => p.id !== lp.playerId).length;
    return Math.max(1, Math.floor(voters / 2) + 1);
  }

  // Contestação: a maioria das pessoas (exceto o autor) derruba a jogada em até 6 s.
  veto(voterId) {
    const lp = this.lastPlay;
    if (this.phase !== 'playing' || !lp || lp.overturned || this.clock() > lp.until) fail('Não há jogada para contestar agora.');
    const voter = this.player(voterId);
    if (!voter || voter.bot || voterId === lp.playerId) fail('Você não pode contestar esta jogada.');
    const i = lp.vetoes.indexOf(voterId);
    if (i >= 0) { lp.vetoes.splice(i, 1); return false; }
    lp.vetoes.push(voterId);
    if (lp.vetoes.length < this.vetoNeed(lp)) return false;
    lp.overturned = true;
    if (lp.epoch === this.cardEpoch) {
      this.used = [...this.used].filter(c => !lp.letters.includes(c)).join('');
      this.trail = this.trail.filter(t => t.playId !== lp.id);
    }
    this.player(lp.playerId).stats.vetoed++;
    this.log('veto', { playerId: lp.playerId, letters: lp.letters, words: lp.words });
    this.eliminate(lp.playerId);
    return true;
  }

  eliminate(id) {
    const idx = this.active.indexOf(id);
    if (idx < 0) return;
    const wasTurn = this.turnId === id;
    this.active.splice(idx, 1);
    if (this.active.length <= 1) return this.endRound();
    if (wasTurn) this.beginTurn(this.active[idx % this.active.length]);
  }

  endRound() {
    this.winners = [...this.active];
    for (const id of this.winners) this.player(id).score += this.level;
    const champion = this.player(this.winners[0]);
    this.phase = champion && champion.score >= TARGET ? 'finished' : 'between';
    this.turnId = null;
    this.botAt = 0;
    this.log('win', { playerId: champion?.id, cards: this.level, final: this.phase === 'finished' });
    if (this.phase === 'finished') this.awards = this.computeAwards();
  }

  computeAwards() {
    const played = this.players.filter(p => p.stats.plays);
    const best = (list, key, dir = 1) => list.slice().sort((a, b) => dir * (key(a) - key(b)))[0];
    const awards = [];
    const fast = best(played, p => p.stats.fastest);
    if (fast) awards.push({ icon: '⚡', title: 'Dedo mais rápido', playerId: fast.id, detail: (fast.stats.fastest / 1000).toFixed(1) + ' s' });
    const words = best(played, p => p.stats.words, -1);
    if (words) awards.push({ icon: '📚', title: 'Vocabulário de ouro', playerId: words.id, detail: words.stats.words + ' respostas' });
    const calm = best(played.filter(p => p.stats.plays >= 2), p => p.stats.totalMs / p.stats.plays);
    if (calm) awards.push({ icon: '🧊', title: 'Sangue-frio', playerId: calm.id, detail: 'média de ' + (calm.stats.totalMs / calm.stats.plays / 1000).toFixed(1) + ' s' });
    const vetoed = best(this.players.filter(p => p.stats.vetoed), p => p.stats.vetoed, -1);
    if (vetoed) awards.push({ icon: '🙈', title: 'Criatividade suspeita', playerId: vetoed.id, detail: vetoed.stats.vetoed + ' contestada(s)' });
    return awards;
  }

  // Avança o relógio: tempo esgotado e jogadas dos robôs. Retorna true se algo mudou.
  tick() {
    if (this.phase !== 'playing') return false;
    const now = this.clock();
    if (now >= this.deadline) {
      this.log('out', { playerId: this.turnId, reason: 'time' });
      this.eliminate(this.turnId);
      return true;
    }
    if (this.botAt && now >= this.botAt) {
      const move = botPlay(this);
      if (move) this.play(this.turnId, move.letters, move.words);
      else this.pass(this.turnId);
      return true;
    }
    return false;
  }

  toJSON() {
    const lp = this.lastPlay;
    return {
      code: this.code, mode: this.mode, modes: MODES, phase: this.phase, round: this.round, level: this.level, target: TARGET,
      category: this.category, cardEpoch: this.cardEpoch, letters: LETTERS, used: this.used, need: this.need,
      active: this.active, turnId: this.turnId, turnStart: this.turnStart, deadline: this.deadline, seconds: this.seconds,
      hostId: this.hostId, winners: this.winners, awards: this.awards, trail: this.trail, events: this.events.slice(-12),
      lastPlay: lp && { id: lp.id, playerId: lp.playerId, letters: lp.letters, words: lp.words, until: lp.until, vetoes: lp.vetoes, needed: this.vetoNeed(lp), overturned: lp.overturned },
      players: this.players.map(({ id, name, bot, score, avatar, color, connected, stats }) => ({ id, name, bot, score, avatar, color, connected, stats })),
    };
  }
}
