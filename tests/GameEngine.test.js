import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../public/engine/GameEngine.js';
import { buildStandardDeck, shuffle } from '../public/engine/Deck.js';
import { createNumberCard } from '../public/engine/Card.js';
import { advanceTurn } from '../public/engine/TurnManager.js';

test('baralho padrão possui 108 cartas', () => {
  assert.equal(buildStandardDeck().length, 108);
});

test('shuffle preserva a quantidade de cartas', () => {
  const deck = buildStandardDeck();
  const shuffled = shuffle(deck, () => 0.37);
  assert.equal(shuffled.length, deck.length);
});

test('sala rejeita o quinto jogador', () => {
  const engine = new GameEngine();
  engine.addPlayer('p1', 'P1');
  engine.addPlayer('p2', 'P2');
  engine.addPlayer('p3', 'P3');
  engine.addPlayer('p4', 'P4');
  assert.throws(() => engine.addPlayer('p5', 'P5'), /cheia/i);
});

test('início de partida distribui 7 cartas para cada jogador', () => {
  const engine = new GameEngine({}, () => 0.5);
  engine.addPlayer('p1', 'P1');
  engine.addPlayer('p2', 'P2');
  engine.start();
  engine.state.players.forEach((p) => assert.equal(p.hand.length, 7));
});

test('turno avança e reverse inverte a direção', () => {
  const players = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const state = { currentPlayerId: 'a', direction: 1 };

  advanceTurn(state, players, {});
  assert.equal(state.currentPlayerId, 'b');

  advanceTurn(state, players, { reverse: true });
  assert.equal(state.direction, -1);
  assert.equal(state.currentPlayerId, 'a');
});

test('reverse com 2 jogadores age como skip (mantém o mesmo jogador na vez)', () => {
  const players = [{ id: 'a' }, { id: 'b' }];
  const state = { currentPlayerId: 'a', direction: 1 };
  advanceTurn(state, players, { reverse: true });
  assert.equal(state.currentPlayerId, 'a');
});

test('a visão do jogador nunca inclui a mão dos adversários', () => {
  const engine = new GameEngine({}, () => 0.2);
  engine.addPlayer('p1', 'P1');
  engine.addPlayer('p2', 'P2');
  engine.start();

  const view = engine.createViewFor('p1');
  assert.ok(!('hand' in view.players[0]));
  assert.ok(view.players.every((p) => typeof p.cardCount === 'number'));
  assert.ok(Array.isArray(view.myHand));
});

test('vitória é declarada quando a mão fica vazia', () => {
  const engine = new GameEngine({}, () => 0.5);
  engine.addPlayer('p1', 'P1');
  engine.addPlayer('p2', 'P2');
  engine.start();

  const state = engine.state;
  const p1 = engine.getPlayer(state.currentPlayerId);
  const lastCard = createNumberCard('RED', 6);
  state.discardPile = [createNumberCard('RED', 1)];
  state.activeColor = 'RED';
  p1.hand = [lastCard];

  engine.playCard(p1.id, lastCard.id);

  assert.equal(state.status, 'FINISHED');
  assert.equal(state.winnerId, p1.id);
});

test('host não recebe vantagem de gameplay: mesma validação para todos', () => {
  const engine = new GameEngine({}, () => 0.5);
  engine.addPlayer('host', 'Host', { isHost: true });
  engine.addPlayer('p2', 'P2');
  engine.start();

  const state = engine.state;
  const nonCurrent = state.players.find((p) => p.id !== state.currentPlayerId);
  const card = createNumberCard('RED', 3);
  nonCurrent.hand.push(card);

  assert.throws(() => engine.playCard(nonCurrent.id, card.id), /vez/i);
});
