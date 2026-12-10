// Simula centenas de partidas só de robôs para checar que as regras sempre terminam bem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, MODES, TARGET } from '../src/game.mjs';

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

test('500 partidas de robôs terminam com um campeão', () => {
  const modes = Object.keys(MODES);
  const stats = { overtime: 0, rounds: 0 };
  for (let n = 0; n < 500; n++) {
    let now = 0;
    const rng = seeded(n + 1);
    const g = new Game({ mode: modes[n % modes.length], clock: () => now, rng });
    const players = 2 + (n % 7);
    for (let i = 0; i < players; i++) g.addBot();
    let guard = 0;
    while (g.phase !== 'finished') {
      g.start();
      stats.rounds++;
      while (g.phase === 'playing') {
        now += 100;
        g.tick();
        assert.ok(g.used.length <= 20 && new Set(g.used).size === g.used.length, 'letras duplicadas');
        assert.ok(g.active.includes(g.turnId) || g.phase !== 'playing', 'turno de jogador eliminado');
        if (++guard > 200000) assert.fail('partida não terminou');
      }
      if (g.level > 1) stats.overtime++;
    }
    const champ = g.player(g.winners[0]);
    assert.ok(champ.score >= TARGET);
    assert.ok(g.awards.length >= 1);
  }
  assert.ok(stats.overtime > 0, 'a prorrogação deveria acontecer em alguma partida');
});
