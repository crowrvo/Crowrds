// src/game/Deck.js
import { Color, CardType, createCard, createNumberCard } from './Card.js';

/**
 * Constrói `deckCount` baralhos padrão de 108 cartas (estilo UNO). Ids são únicos
 * entre baralhos (contador global + sufixo aleatório em Card.js).
 */
export function buildStandardDeck(deckCount = 1) {
  const cards = [];
  for (let d = 0; d < deckCount; d += 1) cards.push(...buildSingleDeck());
  return cards;
}

function buildSingleDeck() {
  const cards = [];
  const colors = Object.values(Color);

  for (const color of colors) {
    // um único "0" por cor
    cards.push(createNumberCard(color, 0));

    // dois de cada número 1-9
    for (let n = 1; n <= 9; n += 1) {
      cards.push(createNumberCard(color, n));
      cards.push(createNumberCard(color, n));
    }

    // duas de cada carta de ação colorida
    for (let i = 0; i < 2; i += 1) {
      cards.push(createCard({ type: CardType.SKIP, color }));
      cards.push(createCard({ type: CardType.REVERSE, color }));
      cards.push(createCard({ type: CardType.DRAW_TWO, color }));
    }
  }

  // 4 wild e 4 wild draw four
  for (let i = 0; i < 4; i += 1) {
    cards.push(createCard({ type: CardType.WILD, color: null }));
    cards.push(createCard({ type: CardType.DRAW_FOUR, color: null }));
  }

  return cards;
}

export function shuffle(cards, rng = Math.random) {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Repõe o baralho de compra usando a pilha de descarte,
 * mantendo apenas a carta do topo no descarte.
 */
export function replenishFromDiscard(deck, discardPile, rng = Math.random) {
  if (deck.length > 0) return { deck, discardPile };
  if (discardPile.length <= 1) return { deck, discardPile };

  const top = discardPile[discardPile.length - 1];
  const rest = discardPile.slice(0, discardPile.length - 1);

  const replenished = shuffle(rest, rng);
  return { deck: replenished, discardPile: [top] };
}
