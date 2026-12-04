// src/game/GameState.js
import { createDefaultRules } from './RuleEngine.js';

export function createGameState(rulesOverrides = {}) {
  return {
    status: 'WAITING', // WAITING | PLAYING | FINISHED
    players: [],
    currentPlayerId: null,
    direction: 1,
    deck: [],
    discardPile: [],
    pendingDraw: 0,
    pendingDrawType: null,
    pendingColorChoice: null, // playerId aguardando escolha de cor
    activeColor: null,
    rules: createDefaultRules(rulesOverrides),
    winnerId: null,
    // Histórico público de jogadas (cada entrada pode conter várias cartas,
    // no caso de uma jogada em cadeia). Não expõe nenhuma informação
    // privada: reflete apenas o que já foi descartado publicamente.
    history: [],
    unoChallenge: null, // desafio UNO em andamento (ver UnoChallenge.js)
    lastUnoResult: null
  };
}

/**
 * Cria a visão do estado que é enviada a um jogador específico.
 * NUNCA inclui as mãos dos adversários nem o conteúdo do baralho.
 * Esta é a fronteira de privacidade entre Autoridade de Estado e
 * Visibilidade de Informações (ver seção 44 do documento de requisitos).
 */
export function createPlayerView(gameState, playerId) {
  const me = gameState.players.find((p) => p.id === playerId);

  return {
    status: gameState.status,
    players: gameState.players.map((player) => ({
      id: player.id,
      name: player.name,
      isHost: player.isHost,
      connected: player.connected,
      cardCount: player.hand.length,
      hasCalledUno: player.hasCalledUno
    })),
    myHand: me ? [...me.hand] : [],
    topCard: gameState.discardPile.length
      ? gameState.discardPile[gameState.discardPile.length - 1]
      : null,
    deckCount: gameState.deck.length,
    currentPlayerId: gameState.currentPlayerId,
    direction: gameState.direction,
    pendingDraw: gameState.pendingDraw,
    pendingDrawType: gameState.pendingDrawType,
    pendingColorChoice: gameState.pendingColorChoice,
    activeColor: gameState.activeColor,
    rules: gameState.rules,
    winnerId: gameState.winnerId,
    history: gameState.history.slice(-30),
    unoChallenge: gameState.unoChallenge
      ? {
          id: gameState.unoChallenge.id,
          targetId: gameState.unoChallenge.targetId,
          participants: [...gameState.unoChallenge.participants]
        }
      : null,
    lastUnoResult: gameState.lastUnoResult
  };
}