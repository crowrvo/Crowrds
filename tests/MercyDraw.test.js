import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../public/engine/GameState.js';
import { createPlayer } from '../public/engine/Player.js';
import { createCard, createNumberCard } from '../public/engine/Card.js';
import { resolveMercyDraw } from '../public/engine/ActionResolver.js';

function setup(topCard, deckTopCard, pendingDraw, pendingDrawType) {
  const state = createGameState();
  const p1 = createPlayer({ id: 'p1', name: 'P1' });
  const p2 = createPlayer({ id: 'p2', name: 'P2' });
  state.players = [p1, p2];
  state.discardPile = [topCard];
  state.activeColor = topCard.color;
  state.pendingDraw = pendingDraw;
  state.pendingDrawType = pendingDrawType;
  // deck.pop() retira o último elemento, então colocamos a carta desejada
  // no final; o restante são cartas de enchimento suficientes para
  // qualquer cenário de compra total da dívida usado nestes testes.
  const filler = Array.from({ length: 10 }, (_, i) => createNumberCard('GREEN', i % 10));
  state.deck = [...filler, deckTopCard];
  return { state, p1, p2 };
}

test('mesa +2 vermelho, compra +2 vermelho: misericórdia concedida, dívida = 8', () => {
  const top = createCard({ type: 'DRAW_TWO', color: 'RED' });
  const drawn = createCard({ type: 'DRAW_TWO', color: 'RED' });
  const { state, p1 } = setup(top, drawn, 6, 'DRAW_TWO');

  const result = resolveMercyDraw(state, state.players, p1, () => 0);

  assert.equal(result.mercyGranted, true);
  assert.equal(state.pendingDraw, 8);
  assert.equal(p1.hand.length, 0);
});

test('mesa +2 vermelho, compra +4 vermelho válida quando permitido: dívida = 10', () => {
  const top = createCard({ type: 'DRAW_TWO', color: 'RED' });
  const drawn = createCard({ type: 'DRAW_FOUR', color: null });
  const { state, p1 } = setup(top, drawn, 6, 'DRAW_TWO');
  state.rules.allowDrawFourOnDrawTwo = true;

  const result = resolveMercyDraw(state, state.players, p1, () => 0);

  assert.equal(result.mercyGranted, true);
  assert.equal(state.pendingDraw, 10);
});

test('mesa +2 vermelho, compra +2 azul inválida: jogador compra as 6 cartas', () => {
  const top = createCard({ type: 'DRAW_TWO', color: 'RED' });
  const drawn = createCard({ type: 'DRAW_TWO', color: 'BLUE' });
  const { state, p1 } = setup(top, drawn, 6, 'DRAW_TWO');

  const result = resolveMercyDraw(state, state.players, p1, () => 0);

  assert.equal(result.mercyGranted, false);
  assert.equal(state.pendingDraw, 0);
  assert.equal(p1.hand.length, 6);
});

test('dívida zerada após compra completa', () => {
  const top = createCard({ type: 'DRAW_TWO', color: 'RED' });
  const drawn = createNumberCard('GREEN', 9); // não jogável sobre +2
  const { state, p1 } = setup(top, drawn, 6, 'DRAW_TWO');

  const result = resolveMercyDraw(state, state.players, p1, () => 0);

  assert.equal(result.mercyGranted, false);
  assert.equal(state.pendingDraw, 0);
  assert.equal(state.pendingDrawType, null);
  assert.equal(p1.hand.length, 6);
});
