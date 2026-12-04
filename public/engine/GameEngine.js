// src/game/GameEngine.js
// Orquestra GameState + Deck + Player + ActionResolver + TurnManager.
// Não conhece WebSocket, HTML ou qualquer detalhe de transporte/UI.

import { createGameState, createPlayerView } from './GameState.js';
import { createPlayer, findPlayer } from './Player.js';
import { buildStandardDeck, shuffle } from './Deck.js';
import { CardType, isWildCard } from './Card.js';
import { UnoOutcome, UnoReason, MAX_PLAYERS, deckCountFor } from '../shared/MessageProtocol.js';
import {
  createUnoChallenge,
  recordResponse,
  allResponded,
  decideUnoChallenge
} from './UnoChallenge.js';
import {
  GameError,
  playCard,
  playChain,
  chooseColor,
  drawSingleCard,
  resolveMercyDraw,
  drawCardsForPlayer,
  checkWinner
} from './ActionResolver.js';

const STARTING_HAND_SIZE = 7;
const UNO_PENALTY_CARDS = 2;

let historySeq = 0;
function nextHistoryId() {
  historySeq += 1;
  return `hist-${historySeq}`;
}

export class GameEngine {
  constructor(rulesOverrides = {}, rng = Math.random) {
    this.state = createGameState(rulesOverrides);
    this.rng = rng;
    // Guarda uma entrada de histórico ainda não fechada enquanto uma carta
    // Wild/Draw Four aguarda escolha de cor, para registrar a cor final.
    this._pendingHistoryEntry = null;
  }

  addPlayer(id, name, { isHost = false } = {}) {
    if (this.state.players.length >= MAX_PLAYERS) {
      throw new GameError(`A sala está cheia. Limite máximo: ${MAX_PLAYERS} jogadores.`);
    }
    if (findPlayer(this.state.players, id)) {
      throw new GameError('Jogador já está na sala.');
    }
    const player = createPlayer({ id, name, isHost });
    this.state.players.push(player);
    return player;
  }

  removePlayer(id) {
    const state = this.state;
    const oldIndex = state.players.findIndex((p) => p.id === id);
    if (oldIndex === -1) return;
    const wasCurrent = state.currentPlayerId === id;
    state.players = state.players.filter((p) => p.id !== id);

    if (state.unoChallenge && state.unoChallenge.targetId === id) {
      this.cancelUnoChallenge();
    } else if (state.unoChallenge) {
      state.unoChallenge.participants = state.unoChallenge.participants.filter((p) => p !== id);
    }

    if (state.pendingColorChoice === id) {
      state.pendingColorChoice = null;
      const top = state.discardPile[state.discardPile.length - 1];
      if (top && top.color) state.activeColor = top.color;
    }

    if (wasCurrent) {
      const len = state.players.length;
      if (len === 0) {
        state.currentPlayerId = null;
      } else {
        const idx = state.direction >= 0 ? oldIndex % len : (oldIndex - 1 + len) % len;
        state.currentPlayerId = state.players[idx].id;
      }
    }
  }

  setConnected(id, connected) {
    const player = findPlayer(this.state.players, id);
    if (player) player.connected = connected;
  }

  _resetRoundState() {
    const state = this.state;
    state.pendingDraw = 0;
    state.pendingDrawType = null;
    state.pendingColorChoice = null;
    state.direction = 1;
    state.winnerId = null;
    state.unoChallenge = null;
    state.lastUnoResult = null;
    state.history = [];
    this._pendingHistoryEntry = null;
    for (const p of state.players) {
      p.hand = [];
      p.ready = false;
      p.hasCalledUno = false;
    }
  }

  /** Volta ao lobby mantendo jogadores e regras. */
  resetForNewMatch() {
    this._resetRoundState();
    const state = this.state;
    state.status = 'WAITING';
    state.currentPlayerId = null;
    state.deck = [];
    state.discardPile = [];
    state.activeColor = null;
    return state;
  }

  start() {
    if (this.state.players.length < 2) {
      throw new GameError('É necessário pelo menos 2 jogadores para iniciar.');
    }
    this._resetRoundState();

    let deck = shuffle(buildStandardDeck(deckCountFor(this.state.players.length)), this.rng);

    for (const player of this.state.players) {
      player.hand = deck.splice(0, STARTING_HAND_SIZE);
    }

    // primeira carta do descarte: descarta cartas de ação especiais até
    // encontrar uma numérica, para simplificar o início da partida.
    let firstCard = deck.pop();
    const buffer = [];
    while (firstCard && firstCard.type !== CardType.NUMBER) {
      buffer.push(firstCard);
      firstCard = deck.pop();
    }
    deck = [...deck, ...shuffle(buffer, this.rng)];

    this.state.deck = deck;
    this.state.discardPile = firstCard ? [firstCard] : [];
    this.state.activeColor = firstCard ? firstCard.color : null;
    this.state.status = 'PLAYING';
    this.state.currentPlayerId = this.state.players[0].id;
    this.state.history = [];

    return this.state;
  }

  getPlayer(id) {
    return findPlayer(this.state.players, id);
  }

  assertTurn(playerId) {
    if (this.state.status !== 'PLAYING') {
      throw new GameError('A partida não está em andamento.');
    }
    if (this.state.currentPlayerId !== playerId) {
      throw new GameError('Não é a vez deste jogador.');
    }
    if (this.state.pendingColorChoice) {
      throw new GameError('Aguardando escolha de cor.');
    }
    if (this.state.unoChallenge) {
      throw new GameError('Aguardando desafio UNO.');
    }
  }

  get unoChallenge() {
    return this.state.unoChallenge;
  }

  /** Abre desafio UNO se o jogador ficou com 1 carta (e o jogo segue). */
  _maybeOpenUnoChallenge(player) {
    const state = this.state;
    if (state.status !== 'PLAYING' || state.pendingColorChoice) return null;
    if (state.unoChallenge || player.hand.length !== 1) return null;
    player.hasCalledUno = false;
    const participants = state.players.filter((p) => p.connected).map((p) => p.id);
    if (!participants.includes(player.id)) participants.push(player.id);
    if (participants.length <= 1) {
      player.hasCalledUno = true;
      state.lastUnoResult = {
        challengeId: null,
        targetId: player.id,
        outcome: UnoOutcome.SAFE,
        winnerId: null,
        reason: UnoReason.NO_VALID_RESPONSE,
        results: []
      };
      return null;
    }
    state.unoChallenge = createUnoChallenge({
      targetId: player.id,
      participants,
      rng: this.rng
    });
    return state.unoChallenge;
  }

  submitUnoResponse(playerId, challengeId, resp = {}) {
    const ch = this.state.unoChallenge;
    if (!ch || ch.id !== challengeId) return { accepted: false, allResponded: false };
    const accepted = recordResponse(ch, playerId, resp);
    return { accepted, allResponded: allResponded(ch) };
  }

  /** Remove um participante (não-alvo) do desafio aberto, p.ex. ao desconectar. */
  dropUnoParticipant(playerId) {
    const ch = this.state.unoChallenge;
    if (!ch || ch.targetId === playerId) return null;
    ch.participants = ch.participants.filter((p) => p !== playerId);
    delete ch.responses[playerId];
    return { allResponded: allResponded(ch) };
  }

  /** Resolve o desafio aberto (idempotente: null se não há desafio). */
  resolveUnoChallenge() {
    const ch = this.state.unoChallenge;
    if (!ch) return null;
    const decision = decideUnoChallenge(ch);
    const target = this.getPlayer(ch.targetId);
    if (target) {
      if (decision.outcome === UnoOutcome.PENALIZED) {
        drawCardsForPlayer(this.state, target, UNO_PENALTY_CARDS, this.rng);
        target.hasCalledUno = false;
      } else {
        target.hasCalledUno = true;
      }
    }
    const result = { challengeId: ch.id, targetId: ch.targetId, ...decision };
    this.state.unoChallenge = null;
    this.state.lastUnoResult = result;
    return result;
  }

  cancelUnoChallenge() {
    const ch = this.state.unoChallenge;
    if (!ch) return null;
    const result = {
      challengeId: ch.id,
      targetId: ch.targetId,
      outcome: UnoOutcome.SAFE,
      winnerId: null,
      reason: UnoReason.CANCELLED,
      results: ch.participants.map((playerId) => ({ playerId, reactionMs: null, falseStart: false }))
    };
    this.state.unoChallenge = null;
    this.state.lastUnoResult = result;
    return result;
  }

  _logPlay(playerId, type, cards) {
    const player = this.getPlayer(playerId);
    const entry = {
      id: nextHistoryId(),
      type, // 'PLAY' | 'CHAIN' | 'MERCY'
      playerId,
      playerName: player ? player.name : '?',
      cards: cards.map((c) => ({ id: c.id, type: c.type, color: c.color, number: c.number })),
      timestamp: Date.now()
    };
    this.state.history.push(entry);
    return entry;
  }

  playCard(playerId, cardId, chosenColor = null) {
    this.assertTurn(playerId);
    const player = this.getPlayer(playerId);
    if (!player) throw new GameError('Jogador não encontrado.');

    const card = player.hand.find((c) => c.id === cardId);
    if (!card) throw new GameError('Carta não encontrada na mão do jogador.');

    playCard(this.state, this.state.players, player, card, { chosenColor });

    if (isWildCard(card) && !chosenColor) {
      // aguarda escolha de cor; o histórico é fechado em chooseColor()
      this._pendingHistoryEntry = { playerId, cards: [card] };
    } else {
      this._logPlay(playerId, 'PLAY', [card]);
    }

    if (player.hand.length !== 1) {
      player.hasCalledUno = false;
    }

    if (!checkWinner(this.state, player)) this._maybeOpenUnoChallenge(player);
    return this.state;
  }

  playChain(playerId, cardIds) {
    this.assertTurn(playerId);
    const player = this.getPlayer(playerId);
    if (!player) throw new GameError('Jogador não encontrado.');

    const cards = cardIds.map((id) => player.hand.find((c) => c.id === id));
    if (cards.some((c) => !c)) {
      throw new GameError('Uma ou mais cartas da cadeia não pertencem ao jogador.');
    }

    playChain(this.state, this.state.players, player, cards);
    this._logPlay(playerId, 'CHAIN', cards);

    if (player.hand.length !== 1) {
      player.hasCalledUno = false;
    }

    if (!checkWinner(this.state, player)) this._maybeOpenUnoChallenge(player);
    return this.state;
  }

  chooseColor(playerId, color) {
    const player = this.getPlayer(playerId);
    if (!player) throw new GameError('Jogador não encontrado.');
    chooseColor(this.state, this.state.players, playerId, color);

    if (this._pendingHistoryEntry && this._pendingHistoryEntry.playerId === playerId) {
      this._logPlay(playerId, 'PLAY', this._pendingHistoryEntry.cards);
      this._pendingHistoryEntry = null;
    }

    this._maybeOpenUnoChallenge(player);
    return this.state;
  }

  drawCard(playerId) {
    this.assertTurn(playerId);
    const player = this.getPlayer(playerId);
    if (!player) throw new GameError('Jogador não encontrado.');

    let result;
    if (this.state.pendingDraw > 0) {
      result = resolveMercyDraw(this.state, this.state.players, player, this.rng);
    } else {
      result = drawSingleCard(this.state, this.state.players, player, this.rng);
    }

    if (result.mercyGranted && result.drawnCard) {
      if (result.needsColorChoice) {
        this._pendingHistoryEntry = { playerId, cards: [result.drawnCard] };
      } else {
        this._logPlay(playerId, 'MERCY', [result.drawnCard]);
      }
    }

    if (player.hand.length !== 1) {
      player.hasCalledUno = false;
    }

    return result;
  }

  updateRules(rulesOverrides) {
    if (this.state.status !== 'WAITING') {
      throw new GameError('As regras só podem ser alteradas antes do início da partida.');
    }
    this.state.rules = { ...this.state.rules, ...rulesOverrides };
    return this.state;
  }

  createViewFor(playerId) {
    return createPlayerView(this.state, playerId);
  }
}