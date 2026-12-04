// public/shared/MessageProtocol.js
// Contrato de mensagens entre Cliente <-> Host.
// Usado pelo motor/host e pelo front (import relativo, sem servidor).

export const MessageType = Object.freeze({
  // Cliente -> Host
  JOIN_ROOM: 'JOIN_ROOM',
  SET_READY: 'SET_READY',
  START_GAME: 'START_GAME',
  PLAY_CARD: 'PLAY_CARD',
  PLAY_CHAIN: 'PLAY_CHAIN',
  DRAW_CARD: 'DRAW_CARD',
  CHOOSE_COLOR: 'CHOOSE_COLOR',
  UPDATE_RULES: 'UPDATE_RULES',
  UNO_RESPONSE: 'UNO_RESPONSE',
  REQUEST_NEW_MATCH: 'REQUEST_NEW_MATCH',
  PING: 'PING',

  // Host -> Cliente
  ROOM_STATE: 'ROOM_STATE',
  GAME_STATE: 'GAME_STATE',
  ERROR: 'ERROR',
  JOINED: 'JOINED',
  ROOM_FULL: 'ROOM_FULL',
  PLAYER_DISCONNECTED: 'PLAYER_DISCONNECTED',
  PLAYER_RECONNECTED: 'PLAYER_RECONNECTED',
  HOST_LEFT: 'HOST_LEFT',
  GAME_OVER: 'GAME_OVER',
  ANIMATION_EVENT: 'ANIMATION_EVENT',
  UNO_CHALLENGE: 'UNO_CHALLENGE',
  UNO_RESULT: 'UNO_RESULT',
  PONG: 'PONG'
});

// Limites da sala (fonte única). 1 baralho (108 cartas) a cada PLAYERS_PER_DECK jogadores.
export const MAX_PLAYERS = 8;
export const PLAYERS_PER_DECK = 4;
export const COMPACT_OPPONENTS_THRESHOLD = 4;

export function deckCountFor(playerCount) {
  return Math.max(1, Math.ceil(playerCount / PLAYERS_PER_DECK));
}

export const AnimationEvent = Object.freeze({
  CARD_PLAYED: 'CARD_PLAYED',
  CARD_DRAWN: 'CARD_DRAWN',
  CHAIN_PLAYED: 'CHAIN_PLAYED',
  DEBT_STACKED: 'DEBT_STACKED',
  MERCY_DRAW: 'MERCY_DRAW',
  TURN_CHANGED: 'TURN_CHANGED',
  COLOR_CHOSEN: 'COLOR_CHOSEN',
  UNO_CHALLENGE: 'UNO_CHALLENGE',
  UNO_RESULT: 'UNO_RESULT',
  CARD_DRAWN_PENALTY: 'CARD_DRAWN_PENALTY',
  VICTORY: 'VICTORY'
});

export const ErrorCode = Object.freeze({
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  HOST_UNREACHABLE: 'HOST_UNREACHABLE',
  ROOM_FULL: 'ROOM_FULL'
});

export const UnoOutcome = Object.freeze({
  SAFE: 'SAFE',
  PENALIZED: 'PENALIZED'
});

export const UnoReason = Object.freeze({
  TARGET_FASTEST: 'TARGET_FASTEST',
  CAUGHT: 'CAUGHT',
  TIE_FAVORS_TARGET: 'TIE_FAVORS_TARGET',
  NO_VALID_RESPONSE: 'NO_VALID_RESPONSE',
  CANCELLED: 'CANCELLED'
});

// Formatos (documentação):
// JOIN_ROOM (C->H): { ..., resume: boolean }
// ERROR (H->C): { message, code?: ErrorCode }
// UNO_CHALLENGE (H->C): { challengeId, targetId, participants:[id], delayMs,
//                         position:{x,y} (0.1-0.9), windowMs }
// UNO_RESPONSE (C->H): { challengeId, falseStart:boolean, reactionMs:number|null }
// UNO_RESULT (H->C): { challengeId, targetId, outcome:UnoOutcome, winnerId|null,
//                      reason:UnoReason, results:[{playerId, reactionMs|null, falseStart}] }
// CARD_PLAYED/CHAIN_PLAYED: payload inclui cards:[{type,color,number}], direction, nextPlayerId
