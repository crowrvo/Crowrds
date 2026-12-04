// src/game/Card.js
// Modelo de carta. Nenhuma dependência de DOM ou rede.

export const Color = Object.freeze({
  RED: 'RED',
  BLUE: 'BLUE',
  GREEN: 'GREEN',
  YELLOW: 'YELLOW'
});

export const CardType = Object.freeze({
  NUMBER: 'NUMBER',
  SKIP: 'SKIP',
  REVERSE: 'REVERSE',
  DRAW_TWO: 'DRAW_TWO',
  WILD: 'WILD',
  DRAW_FOUR: 'DRAW_FOUR'
});

let cardCounter = 0;

function nextId() {
  cardCounter += 1;
  return `card-${cardCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Cria uma carta.
 * @param {{type:string,color:?string,number:?number}} params
 */
export function createCard({ type, color = null, number = null }) {
  return {
    id: nextId(),
    type,
    color,
    number
  };
}

export function createNumberCard(color, number) {
  return createCard({ type: CardType.NUMBER, color, number });
}

export function isWildCard(card) {
  return card.type === CardType.WILD || card.type === CardType.DRAW_FOUR;
}

export function isDrawCard(card) {
  return card.type === CardType.DRAW_TWO || card.type === CardType.DRAW_FOUR;
}

export function drawValueOf(card) {
  if (card.type === CardType.DRAW_TWO) return 2;
  if (card.type === CardType.DRAW_FOUR) return 4;
  return 0;
}
