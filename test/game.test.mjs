import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, GameError, LETTERS, VETO_MS } from '../src/game.mjs';
import { initialOf, isKnown, CATEGORIES } from '../src/words.mjs';
import { botPlay } from '../src/bot.mjs';

function setup(n = 2, mode = 'classico') {
  let now = 1_000_000;
  const g = new Game({ mode, clock: () => now, rng: () => 0.5 });
  const ids = Array.from({ length: n }, (_, i) => g.addPlayer('J' + i).id);
  return { g, ids, advance: ms => { now += ms; } };
}
const freeLetters = (g, k) => [...LETTERS].filter(c => !g.used.includes(c)).slice(0, k).join('');

test('turno, letra travada e validação de palavra', () => {
  const { g, ids } = setup();
  g.start();
  assert.equal(g.phase, 'playing');
  assert.equal(g.turnId, ids[0]);
  assert.throws(() => g.play(ids[1], 'A'), GameError);
  g.play(ids[0], 'A', ['abacaxi']);
  assert.equal(g.used, 'A');
  assert.throws(() => g.play(ids[1], 'A'), /letra livre/);
  assert.throws(() => g.play(ids[1], 'B', ['caju']), /não começa com B/);
  g.play(ids[1], 'B', ['Banana']);
  assert.throws(() => g.play(ids[0], 'C', ['ábacaxi']), /não começa/);
  assert.throws(() => g.play(ids[0], 'D', ['BANANA']), /não começa/);
});

test('acentos contam pela letra base e palavras repetidas são recusadas', () => {
  assert.equal(initialOf('índia'), 'I');
  assert.equal(initialOf('Órgão'), 'O');
  assert.equal(initialOf('ônibus'), 'O');
  const { g, ids } = setup();
  g.start();
  g.play(ids[0], 'I', ['Índia']);
  g.play(ids[1], 'U', ['uva']);
  assert.throws(() => g.play(ids[0], 'J', ['Índia']), /não começa/);
});

test('tempo esgotado elimina e o último vence a carta', () => {
  const { g, ids, advance } = setup(3);
  g.start();
  advance(10_000);
  assert.ok(g.tick());
  assert.deepEqual(g.active, [ids[1], ids[2]]);
  assert.equal(g.turnId, ids[1]);
  g.pass(ids[1]);
  assert.equal(g.phase, 'between');
  assert.deepEqual(g.winners, [ids[2]]);
  assert.equal(g.player(ids[2]).score, 1);
});

test('prorrogação exige mais respostas e vale mais cartas', () => {
  const { g, ids } = setup();
  g.start();
  const first = g.category;
  for (let i = 0; i < LETTERS.length; i++) g.play(g.turnId, freeLetters(g, 1));
  assert.equal(g.level, 2);
  assert.notEqual(g.category, first);
  assert.equal(g.need, 2);
  assert.throws(() => g.play(g.turnId, 'AA'), GameError);
  g.play(g.turnId, 'AB');
  g.pass(g.turnId);
  assert.equal(g.player(g.winners[0]).score, 2);
});

test('última jogada da roda pede apenas as letras restantes', () => {
  const { g } = setup();
  g.start();
  for (let i = 0; i < LETTERS.length; i++) g.play(g.turnId, freeLetters(g, 1));
  for (let i = 0; i < 9; i++) g.play(g.turnId, freeLetters(g, 2));
  assert.equal(g.need, 2);
  g.play(g.turnId, freeLetters(g, 2));
  assert.equal(g.level, 3);
});

test('contestação da maioria derruba a jogada, libera a letra e elimina o autor', () => {
  const { g, ids, advance } = setup(3);
  g.start();
  g.play(ids[0], 'F', ['fusca']);
  assert.equal(g.lastPlay.playerId, ids[0]);
  assert.throws(() => g.veto(ids[0]), /não pode/);
  assert.equal(g.veto(ids[1]), false); // 1 de 2
  assert.equal(g.veto(ids[1]), false); // retirou o voto
  g.veto(ids[1]);
  assert.equal(g.veto(ids[2]), true);
  assert.equal(g.used, '');
  assert.deepEqual(g.active, [ids[1], ids[2]]);
  assert.equal(g.turnId, ids[1]);
  advance(VETO_MS + 1);
  g.play(ids[1], 'G', ['goiaba']);
  advance(VETO_MS + 1);
  assert.throws(() => g.veto(ids[2]), /Não há jogada/);
});

test('contestação com dois jogadores encerra a rodada', () => {
  const { g, ids } = setup(2);
  g.start();
  g.play(ids[0], 'A');
  g.veto(ids[1]);
  assert.equal(g.phase, 'between');
  assert.deepEqual(g.winners, [ids[1]]);
});

test('vitória com 3 cartas, prêmios e revanche', () => {
  const { g, ids } = setup();
  for (let r = 0; r < 3; r++) { g.start(); while (g.phase === 'playing') g.turnId === ids[0] ? g.play(ids[0], freeLetters(g, g.need)) : g.pass(g.turnId); }
  assert.equal(g.phase, 'finished');
  assert.equal(g.player(ids[0]).score, 3);
  assert.ok(g.awards.some(a => a.title === 'Dedo mais rápido'));
  g.start();
  assert.equal(g.round, 1);
  assert.deepEqual(g.players.map(p => p.score), [0, 0]);
});

test('anfitrião, nomes e limites da sala', () => {
  const { g, ids } = setup(2);
  assert.equal(g.hostId, ids[0]);
  assert.throws(() => g.addPlayer('j0'), /Já tem alguém/);
  g.addBot();
  assert.equal(g.players.at(-1).bot, true);
  g.removePlayer(ids[0]);
  assert.equal(g.hostId, ids[1]);
  while (g.players.length < 8) g.addBot();
  assert.throws(() => g.addPlayer('Zé'), /cheia/);
});

test('robô escolhe palavras reais da categoria com iniciais livres', () => {
  const { g } = setup(2);
  g.start();
  g.used = 'ABCDEFG';
  const move = botPlay(g);
  assert.ok(move);
  assert.equal(initialOf(move.words[0]), move.letters);
  assert.ok(!g.used.includes(move.letters));
  assert.ok(isKnown(g.category, move.words[0]));
});

test('todo modo tem categorias e todas as palavras começam com letras conhecidas', () => {
  for (const tag of 'kcd') assert.ok(CATEGORIES.filter(c => c.modes.includes(tag)).length >= 10);
  for (const c of CATEGORIES) for (const w of c.words) assert.match(initialOf(w), /^[A-Z]$/, `${c.name}: ${w}`);
  assert.ok(isKnown('Frutas', 'Bananas'));
  assert.ok(isKnown('Frutas', 'MAÇÃ'));
});
