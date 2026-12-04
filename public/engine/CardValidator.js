// src/game/CardValidator.js
// Função central de validação. Reutilizada por jogadas normais,
// jogadas em cadeia e pela Compra da Misericórdia. NÃO duplicar esta lógica.

import { CardType, isDrawCard } from './Card.js';

/**
 * Determina se `card` pode ser jogada sobre `topCard`, dado o estado da
 * partida (dívida pendente, cor ativa) e as regras da sala.
 */
export function canPlayCard(card, topCard, gameState, rules) {
  if (!card || !topCard) return false;

  const pendingDraw = gameState.pendingDraw || 0;
  const pendingType = gameState.pendingDrawType || null;

  // Se existe uma dívida pendente, em geral só cartas que continuam
  // (ou aumentam, conforme regra) a dívida podem ser jogadas.
  if (pendingDraw > 0 && pendingType) {
    if (!isDrawCard(card)) {
      return false;
    }

    if (pendingType === CardType.DRAW_TWO) {
      if (card.type === CardType.DRAW_TWO) {
        const referenceColor = gameState.activeColor || topCard.color;
        return rules.stackDrawTwo !== false && card.color === referenceColor;
      }
      if (card.type === CardType.DRAW_FOUR) {
        return rules.allowDrawFourOnDrawTwo === true;
      }
      return false;
    }

    if (pendingType === CardType.DRAW_FOUR) {
      if (card.type === CardType.DRAW_FOUR) {
        return rules.stackDrawFour !== false;
      }
      if (card.type === CardType.DRAW_TWO) {
        return rules.allowDrawTwoOnDrawFour === true;
      }
      return false;
    }

    return false;
  }

  // Sem dívida pendente: cartas coringa sempre podem ser jogadas.
  if (card.type === CardType.WILD || card.type === CardType.DRAW_FOUR) {
    return true;
  }

  const activeColor = gameState.activeColor || topCard.color;

  if (card.color && activeColor && card.color === activeColor) {
    return true;
  }

  if (card.type === CardType.NUMBER && topCard.type === CardType.NUMBER) {
    if (card.number === topCard.number) return true;
  }

  if (card.type !== CardType.NUMBER && card.type === topCard.type) {
    return true;
  }

  return false;
}
