// src/game/ActionResolver.js
// Aplica ações sobre o GameState. Toda a lógica de regras vive aqui e em
// CardValidator/TurnManager — nada disso depende de DOM ou rede.

import { CardType, isWildCard, drawValueOf } from './Card.js';
import { canPlayCard } from './CardValidator.js';
import { advanceTurn } from './TurnManager.js';
import { removeCardFromHand, findPlayer } from './Player.js';
import { replenishFromDiscard } from './Deck.js';

export class GameError extends Error {}

function ensureDeckHasCards(gameState, count, rng) {
  for (let i = 0; i < count; i += 1) {
    if (gameState.deck.length === 0) {
      const { deck, discardPile } = replenishFromDiscard(
        gameState.deck,
        gameState.discardPile,
        rng
      );
      gameState.deck = deck;
      gameState.discardPile = discardPile;
      if (gameState.deck.length === 0) break; // baralho esgotado, nada a fazer
    }
  }
}

export function drawCardsForPlayer(gameState, player, count, rng = Math.random) {
  const drawn = [];
  for (let i = 0; i < count; i += 1) {
    ensureDeckHasCards(gameState, 1, rng);
    if (gameState.deck.length === 0) break;
    const card = gameState.deck.pop();
    player.hand.push(card);
    drawn.push(card);
  }
  return drawn;
}

export function applySpecialEffects(card, gameState, players) {
  if (card.type === CardType.SKIP) {
    advanceTurn(gameState, players, { skip: true });
    return;
  }
  if (card.type === CardType.REVERSE) {
    advanceTurn(gameState, players, { reverse: true });
    return;
  }
  if (card.type === CardType.DRAW_TWO) {
    gameState.pendingDraw += 2;
    gameState.pendingDrawType = CardType.DRAW_TWO;
    advanceTurn(gameState, players, {});
    return;
  }
  if (card.type === CardType.DRAW_FOUR) {
    gameState.pendingDraw += 4;
    gameState.pendingDrawType = CardType.DRAW_FOUR;
    advanceTurn(gameState, players, {});
    return;
  }
  // NUMBER ou WILD (sem dívida) apenas avança o turno
  advanceTurn(gameState, players, {});
}

/**
 * Joga uma única carta para `player`. Retorna o estado atualizado.
 * Lança GameError se a jogada for inválida.
 */
export function playCard(gameState, players, player, card, { chosenColor = null } = {}) {
  const topCard = gameState.discardPile[gameState.discardPile.length - 1];

  if (!canPlayCard(card, topCard, gameState, gameState.rules)) {
    throw new GameError('Jogada inválida.');
  }

  const removed = removeCardFromHand(player, card.id);
  if (!removed) {
    throw new GameError('Carta não pertence ao jogador.');
  }

  gameState.discardPile.push(removed);

  if (isWildCard(removed)) {
    if (!chosenColor) {
      // aguarda escolha de cor; o turno só avança depois da escolha
      gameState.pendingColorChoice = player.id;
      gameState.activeColor = null;
      if (removed.type === CardType.DRAW_FOUR) {
        gameState.pendingDraw += 4;
        gameState.pendingDrawType = CardType.DRAW_FOUR;
      }
      return gameState;
    }
    removed.color = chosenColor;
    gameState.activeColor = chosenColor;
    if (removed.type === CardType.DRAW_FOUR) {
      gameState.pendingDraw += 4;
      gameState.pendingDrawType = CardType.DRAW_FOUR;
    }
    advanceTurn(gameState, players, {});
    return gameState;
  }

  gameState.activeColor = removed.color;
  applySpecialEffects(removed, gameState, players);
  return gameState;
}

/**
 * Resolve a escolha de cor pendente (Wild / Draw Four).
 */
export function chooseColor(gameState, players, playerId, color) {
  if (gameState.pendingColorChoice !== playerId) {
    throw new GameError('Nenhuma escolha de cor pendente para este jogador.');
  }
  const validColors = ['RED', 'BLUE', 'GREEN', 'YELLOW'];
  if (!validColors.includes(color)) {
    throw new GameError('Cor inválida.');
  }

  const topCard = gameState.discardPile[gameState.discardPile.length - 1];
  topCard.color = color;
  gameState.activeColor = color;
  gameState.pendingColorChoice = null;

  if (topCard.type === CardType.DRAW_FOUR) {
    advanceTurn(gameState, players, {});
  } else {
    advanceTurn(gameState, players, {});
  }
  return gameState;
}

/**
 * Valida e joga uma cadeia de cartas do mesmo número em uma única ação.
 */
export function canPlayChain(cards, topCard, gameState, rules) {
  if (!cards.length) return false;

  const number = cards[0].number;
  const allSameNumber = cards.every((card) => card.number === number && card.type === 'NUMBER');
  if (!allSameNumber) return false;

  return canPlayCard(cards[0], topCard, gameState, rules);
}

export function playChain(gameState, players, player, cards) {
  const topCard = gameState.discardPile[gameState.discardPile.length - 1];

  if (!gameState.rules.chainPlay) {
    throw new GameError('Jogada em cadeia desabilitada nesta sala.');
  }

  if (!canPlayChain(cards, topCard, gameState, gameState.rules)) {
    throw new GameError('Cadeia inválida.');
  }

  const removedCards = [];
  for (const card of cards) {
    const removed = removeCardFromHand(player, card.id);
    if (!removed) {
      // desfaz remoções já feitas para manter consistência
      removedCards.forEach((c) => player.hand.push(c));
      throw new GameError('Carta da cadeia não pertence ao jogador.');
    }
    removedCards.push(removed);
  }

  removedCards.forEach((c) => gameState.discardPile.push(c));
  gameState.activeColor = removedCards[removedCards.length - 1].color;

  // A cadeia é uma única ação: o turno avança apenas uma vez ao final,
  // independentemente de quantas cartas foram jogadas (ver seção 30).
  advanceTurn(gameState, players, {});

  return gameState;
}

/**
 * Compra da Misericórdia: reaproveita EXATAMENTE canPlayCard.
 * Ver seções 22-27 e 45 do documento de requisitos.
 */
export function resolveMercyDraw(gameState, players, player, rng = Math.random) {
  if (!gameState.rules.mercyDraw) {
    return resolveFullDebtDraw(gameState, players, player, rng);
  }

  ensureDeckHasCards(gameState, 1, rng);
  if (gameState.deck.length === 0) {
    return resolveFullDebtDraw(gameState, players, player, rng);
  }

  const drawnCard = gameState.deck.pop();
  const topCard = gameState.discardPile[gameState.discardPile.length - 1];

  const isValid = canPlayCard(drawnCard, topCard, gameState, gameState.rules);

  if (isValid) {
    gameState.discardPile.push(drawnCard);
    gameState.pendingDraw += drawValueOf(drawnCard);
    gameState.pendingDrawType = drawnCard.type;

    if (isWildCard(drawnCard)) {
      gameState.pendingColorChoice = player.id;
      gameState.activeColor = null;
      return { gameState, mercyGranted: true, drawnCard, needsColorChoice: true };
    }

    gameState.activeColor = drawnCard.color;
    advanceTurn(gameState, players, {});
    return { gameState, mercyGranted: true, drawnCard, needsColorChoice: false };
  }

  player.hand.push(drawnCard);
  const remaining = gameState.pendingDraw - 1; // já comprou 1 carta
  if (remaining > 0) {
    drawCardsForPlayer(gameState, player, remaining, rng);
  }
  gameState.pendingDraw = 0;
  gameState.pendingDrawType = null;
  advanceTurn(gameState, players, {});

  return { gameState, mercyGranted: false, drawnCard, needsColorChoice: false };
}

function resolveFullDebtDraw(gameState, players, player, rng) {
  const debt = gameState.pendingDraw || 1;
  drawCardsForPlayer(gameState, player, debt, rng);
  gameState.pendingDraw = 0;
  gameState.pendingDrawType = null;
  advanceTurn(gameState, players, {});
  return { gameState, mercyGranted: false, drawnCard: null, needsColorChoice: false };
}

/**
 * Compra normal (sem dívida pendente): compra 1 carta e passa o turno se
 * a carta comprada não puder ser jogada (regra simples de MVP).
 */
export function drawSingleCard(gameState, players, player, rng = Math.random) {
  ensureDeckHasCards(gameState, 1, rng);
  if (gameState.deck.length === 0) {
    advanceTurn(gameState, players, {});
    return { gameState, drawnCard: null };
  }
  const drawnCard = gameState.deck.pop();
  player.hand.push(drawnCard);
  advanceTurn(gameState, players, {});
  return { gameState, drawnCard };
}

export function checkWinner(gameState, player) {
  if (player.hand.length === 0) {
    gameState.status = 'FINISHED';
    gameState.winnerId = player.id;
    return true;
  }
  return false;
}