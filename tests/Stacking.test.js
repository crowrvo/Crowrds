import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../public/engine/GameEngine.js';
import { createCard, createNumberCard } from '../public/engine/Card.js';

function seededEngine() {
  const engine = new GameEngine({}, () => 0.42);
  engine.addPlayer('p1', 'Player 1');
  engine.addPlayer('p2', 'Player 2');
  engine.start();
  return engine;
}

test('acumula +2 sobre +2 corretamente', () => {
  const engine = seededEngine();
  const state = engine.state;

  // força uma carta de descarte conhecida e a mão do jogador atual
  const p1 = engine.getPlayer(state.currentPlayerId);
  const otherId = state.players.find((p) => p.id !== p1.id).id;
  const p2 = engine.getPlayer(otherId);

  const drawTwoRed1 = createCard({ type: 'DRAW_TWO', color: 'RED' });
  const drawTwoRed2 = createCard({ type: 'DRAW_TWO', color: 'RED' });

  state.discardPile = [createNumberCard('RED', 1)];
  state.activeColor = 'RED';
  p1.hand = [drawTwoRed1, createNumberCard('YELLOW', 9), createNumberCard('YELLOW', 8)];
  p2.hand = [drawTwoRed2, createNumberCard('GREEN', 3)];

  engine.playCard(p1.id, drawTwoRed1.id);
  assert.equal(state.pendingDraw, 2);
  assert.equal(state.pendingDrawType, 'DRAW_TWO');
  assert.equal(state.currentPlayerId, p2.id);

  engine.playCard(p2.id, drawTwoRed2.id);
  assert.equal(state.pendingDraw, 4);
});

test('bloqueia carta inválida quando há dívida pendente', () => {
  const engine = seededEngine();
  const state = engine.state;
  const p1 = engine.getPlayer(state.currentPlayerId);
  const otherId = state.players.find((p) => p.id !== p1.id).id;
  const p2 = engine.getPlayer(otherId);

  const drawTwoRed = createCard({ type: 'DRAW_TWO', color: 'RED' });
  const numberCard = createNumberCard('GREEN', 3);

  state.discardPile = [createNumberCard('RED', 1)];
  state.activeColor = 'RED';
  p1.hand = [drawTwoRed, createNumberCard('YELLOW', 9), createNumberCard('YELLOW', 8)];
  p2.hand = [numberCard];

  engine.playCard(p1.id, drawTwoRed.id);

  assert.throws(() => engine.playCard(p2.id, numberCard.id), /Jogada inválida/);
});
