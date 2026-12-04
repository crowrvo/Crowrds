import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canPlayCard } from '../public/engine/CardValidator.js';
import { createCard, createNumberCard } from '../public/engine/Card.js';
import { createDefaultRules } from '../public/engine/RuleEngine.js';

function baseState(overrides = {}) {
  return {
    pendingDraw: 0,
    pendingDrawType: null,
    activeColor: null,
    ...overrides
  };
}

test('mesma cor é sempre jogável', () => {
  const top = createNumberCard('RED', 5);
  const card = createNumberCard('RED', 9);
  assert.equal(canPlayCard(card, top, baseState({ activeColor: 'RED' }), createDefaultRules()), true);
});

test('mesmo número, cor diferente é jogável', () => {
  const top = createNumberCard('RED', 5);
  const card = createNumberCard('BLUE', 5);
  assert.equal(canPlayCard(card, top, baseState({ activeColor: 'RED' }), createDefaultRules()), true);
});

test('cor e número diferentes não é jogável', () => {
  const top = createNumberCard('RED', 5);
  const card = createNumberCard('BLUE', 7);
  assert.equal(canPlayCard(card, top, baseState({ activeColor: 'RED' }), createDefaultRules()), false);
});

test('wild sempre pode ser jogado sem dívida pendente', () => {
  const top = createNumberCard('RED', 5);
  const wild = createCard({ type: 'WILD' });
  assert.equal(canPlayCard(wild, top, baseState({ activeColor: 'RED' }), createDefaultRules()), true);
});

test('com dívida pendente de +2, só +2 (ou +4 se permitido) é jogável', () => {
  const top = createCard({ type: 'DRAW_TWO', color: 'RED' });
  const rules = createDefaultRules();
  const state = baseState({ pendingDraw: 2, pendingDrawType: 'DRAW_TWO', activeColor: 'RED' });

  const sameColorDrawTwo = createCard({ type: 'DRAW_TWO', color: 'RED' });
  const otherColorDrawTwo = createCard({ type: 'DRAW_TWO', color: 'BLUE' });
  const numberCard = createNumberCard('RED', 5);
  const drawFour = createCard({ type: 'DRAW_FOUR' });

  assert.equal(canPlayCard(sameColorDrawTwo, top, state, rules), true);
  assert.equal(canPlayCard(otherColorDrawTwo, top, state, rules), false);
  assert.equal(canPlayCard(numberCard, top, state, rules), false);
  assert.equal(canPlayCard(drawFour, top, state, rules), rules.allowDrawFourOnDrawTwo);
});
