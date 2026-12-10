// Inteligência dos robôs: escolhem palavras reais da categoria, evitam repetições
// e ficam mais lentos e falíveis quando sobram poucas letras.
import { wordsFor, normalize, initialOf } from './words.mjs';

const PROFILE = {
  infantil: { think: [3000, 7500], slip: 0.12 },
  classico: { think: [1800, 5200], slip: 0.07 },
  desafio: { think: [1200, 3600], slip: 0.04 },
};

function shuffle(list, rng) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function botDelay(game) {
  const { think: [min, max] } = PROFILE[game.mode];
  const scarcity = game.used.length / 20; // mais difícil com a roda cheia
  const ms = min + game.rng() * (max - min) + scarcity * 1500 + (game.need - 1) * 900;
  return Math.min(ms, game.seconds * 1000 - 500);
}

export function botPlay(game) {
  const need = game.need;
  const said = new Set(game.trail.map(t => normalize(t.word)));
  const free = new Set([...game.letters ?? 'ABCDEFGHIJLMNOPRSTUV'].filter(c => !game.used.includes(c)));
  const picks = [], taken = new Set();
  for (const word of shuffle(wordsFor(game.category), game.rng)) {
    const c = initialOf(word);
    if (!free.has(c) || taken.has(c) || said.has(normalize(word))) continue;
    picks.push({ word, c });
    taken.add(c);
    if (picks.length === need) break;
  }
  const options = new Set(wordsFor(game.category).map(initialOf).filter(c => free.has(c))).size;
  const slip = PROFILE[game.mode].slip * need + (options <= 2 ? 0.25 : 0);
  if (picks.length < need || game.rng() < slip) return null;
  return { letters: picks.map(p => p.c).join(''), words: picks.map(p => p.word) };
}
