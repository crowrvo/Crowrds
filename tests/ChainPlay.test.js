import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canPlayChain } from '../public/engine/ActionResolver.js';
import { createNumberCard } from '../public/engine/Card.js';
import { createDefaultRules } from '../public/engine/RuleEngine.js';
import { GameEngine } from '../public/engine/GameEngine.js';

test('cadeia válida: mesmo número, primeira carta jogável sobre o topo', () => {
  const top = createNumberCard('RED', 7);
  const cards = [
    createNumberCard('RED', 7),
    createNumberCard('BLUE', 7),
    createNumberCard('GREEN', 7)
  ];
  const state = { pendingDraw: 0, pendingDrawType: null, activeColor: 'RED' };
  assert.equal(canPlayChain(cards, top, state, createDefaultRules()), true);
});

test('cadeia inválida: números diferentes', () => {
  const top = createNumberCard('RED', 7);
  const cards = [createNumberCard('RED', 7), createNumberCard('BLUE', 8)];
  const state = { pendingDraw: 0, pendingDrawType: null, activeColor: 'RED' };
  assert.equal(canPlayChain(cards, top, state, createDefaultRules()), false);
});

test('cadeia inválida: primeira carta não jogável sobre o topo', () => {
  const top = createNumberCard('RED', 7);
  const cards = [createNumberCard('BLUE', 3), createNumberCard('GREEN', 3)];
  const state = { pendingDraw: 0, pendingDrawType: null, activeColor: 'RED' };
  assert.equal(canPlayChain(cards, top, state, createDefaultRules()), false);
});

test('GameEngine.playChain remove todas as cartas da mão e avança turnos', () => {
  const engine = new GameEngine({}, () => 0.1);
  engine.addPlayer('p1', 'P1');
  engine.addPlayer('p2', 'P2');
  engine.addPlayer('p3', 'P3');
  engine.addPlayer('p4', 'P4');
  engine.start();

  const state = engine.state;
  const p1 = engine.getPlayer(state.currentPlayerId);
  const c1 = createNumberCard('RED', 4);
  const c2 = createNumberCard('BLUE', 4);
  const c3 = createNumberCard('GREEN', 4);

  state.discardPile = [createNumberCard('RED', 1)];
  state.activeColor = 'RED';
  p1.hand = [c1, c2, c3, createNumberCard('YELLOW', 9)];

  engine.playChain(p1.id, [c1.id, c2.id, c3.id]);

  assert.equal(p1.hand.length, 1);
  assert.equal(state.discardPile.length, 4);
  // A cadeia é uma única ação: o turno deve avançar exatamente uma vez,
  // indo para o jogador imediatamente seguinte (não pulando vários).
  const p1Index = state.players.findIndex((p) => p.id === p1.id);
  const expectedNext = state.players[(p1Index + 1) % state.players.length];
  assert.equal(state.currentPlayerId, expectedNext.id);
});