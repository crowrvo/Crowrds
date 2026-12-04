// public/src/host/HostRoom.js
// Sala autoritativa que roda no navegador do Host (ou em Node, nos testes).
// Não conhece rede, window, document nem PeerJS: recebe conexões abstratas
// ("conn": { send, close, onMessage, onClose, isLocal }) via attach().

import { GameEngine } from '../../engine/GameEngine.js';
import { GameError } from '../../engine/ActionResolver.js';
import {
  MessageType,
  MAX_PLAYERS,
  AnimationEvent,
  ErrorCode,
  UnoOutcome,
  UnoReason
} from '../../shared/MessageProtocol.js';

export const RECONNECT_GRACE_MS = 2 * 60 * 1000;
// Margem de rede além de delayMs + windowMs antes de forçar a decisão.
const NETWORK_GRACE_MS = 1500;

function defaultUuid() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function cardInfo(c) {
  return { type: c.type, color: c.color, number: c.number };
}

const defaultTimers = {
  setTimeout: (...a) => globalThis.setTimeout(...a),
  clearTimeout: (...a) => globalThis.clearTimeout(...a),
  now: () => Date.now()
};

// Tolerância (ms) entre o tempo mínimo plausível e o recebido (jitter de relógio).
const MIN_ELAPSED_SLACK_MS = 50;

export class HostRoom {
  constructor({
    code,
    inviteUrl = '',
    rng = Math.random,
    timers = defaultTimers,
    uuid = defaultUuid
  } = {}) {
    this.code = code;
    this.inviteUrl = inviteUrl;
    this.timers = timers;
    this.uuid = uuid;
    this.engine = new GameEngine({}, rng);
    this.hostId = null;
    this.entries = new Map(); // playerId -> { conn, token, disconnectTimer }
    this.pending = new Set(); // conns ainda sem JOIN_ROOM
    this.disposed = false;
    this._challengeTimer = null;
    this._challengeId = null;
    this._challengeOpenedAt = 0;
  }

  _now() {
    return this.timers.now ? this.timers.now() : Date.now();
  }

  // ---------- conexões ----------

  attach(conn) {
    if (this.disposed) {
      conn.close();
      return;
    }
    const ctx = { playerId: null };
    this.pending.add(conn);
    conn.onMessage((raw) => this._onRaw(conn, ctx, raw));
    conn.onClose(() => this._onConnClose(conn, ctx));
  }

  // closeConns=false: usado quando o host saiu; o Peer do host é destruído pelo
  // Client e fechar aqui descartaria o HOST_LEFT ainda em trânsito.
  dispose({ closeConns = true } = {}) {
    if (this.disposed) return;
    this.disposed = true;
    this._clearChallengeTimer();
    for (const entry of this.entries.values()) {
      if (entry.disconnectTimer) this.timers.clearTimeout(entry.disconnectTimer);
      if (closeConns) {
        try { entry.conn?.close(); } catch (_) { /* ignore */ }
      }
    }
    for (const conn of this.pending) {
      if (closeConns) {
        try { conn.close(); } catch (_) { /* ignore */ }
      }
    }
    this.entries.clear();
    this.pending.clear();
  }

  _send(conn, type, payload = {}) {
    if (!conn) return;
    try {
      conn.send({ type, payload });
    } catch (_) {
      // conexão pode já ter fechado
    }
  }

  _sendError(conn, message, code) {
    this._send(conn, MessageType.ERROR, code ? { message, code } : { message });
  }

  _broadcast(type, payload) {
    for (const entry of this.entries.values()) {
      if (entry.conn) this._send(entry.conn, type, payload);
    }
  }

  broadcastGameState() {
    for (const player of this.engine.state.players) {
      const entry = this.entries.get(player.id);
      if (!entry || !entry.conn) continue;
      this._send(entry.conn, MessageType.GAME_STATE, this.engine.createViewFor(player.id));
    }
  }

  broadcastAnimation(event, payload = {}) {
    this._broadcast(MessageType.ANIMATION_EVENT, { event, ...payload });
  }

  _lobbyPayload() {
    return {
      code: this.code,
      players: this.engine.state.players.map((p) => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        ready: p.ready,
        connected: p.connected
      })),
      status: this.engine.state.status,
      rules: this.engine.state.rules
    };
  }

  broadcastLobby() {
    this._broadcast(MessageType.ROOM_STATE, this._lobbyPayload());
  }

  // ---------- recepção ----------

  _onRaw(conn, ctx, raw) {
    if (this.disposed) return;
    let message = raw;
    if (typeof raw === 'string') {
      try {
        message = JSON.parse(raw);
      } catch (_) {
        this._sendError(conn, 'Mensagem inválida.');
        return;
      }
    }
    if (!message || typeof message !== 'object') {
      this._sendError(conn, 'Mensagem inválida.');
      return;
    }
    try {
      this._handleMessage(conn, ctx, message);
    } catch (err) {
      if (err instanceof GameError) {
        this._sendError(conn, err.message, err.code);
      } else {
        console.error(err);
        this._sendError(conn, 'Erro interno do host.');
      }
    }
  }

  _requirePlayer(ctx) {
    if (!ctx.playerId || !this.entries.has(ctx.playerId)) {
      throw new GameError('Você ainda não entrou na sala.');
    }
    return ctx.playerId;
  }

  _requireHost(ctx) {
    if (this._requirePlayer(ctx) !== this.hostId) {
      throw new GameError('Apenas o Host pode executar esta ação.');
    }
  }

  _handleMessage(conn, ctx, message) {
    const { type, payload = {} } = message;
    const engine = this.engine;

    if (type === MessageType.PING) {
      this._send(conn, MessageType.PONG, {});
      return;
    }
    if (type === MessageType.JOIN_ROOM) {
      this._handleJoin(conn, ctx, payload);
      return;
    }

    const playerId = this._requirePlayer(ctx);

    switch (type) {
      case MessageType.SET_READY: {
        const player = engine.getPlayer(playerId);
        if (player) player.ready = !!payload.ready;
        this.broadcastLobby();
        return;
      }

      case MessageType.UPDATE_RULES: {
        this._requireHost(ctx);
        engine.updateRules(payload.rules || {});
        this.broadcastLobby();
        return;
      }

      case MessageType.START_GAME: {
        this._requireHost(ctx);
        if (engine.state.status !== 'WAITING') {
          throw new GameError('A partida já foi iniciada.');
        }
        const notReady = engine.state.players.filter((p) => !p.isHost && !p.ready);
        if (notReady.length > 0) {
          throw new GameError('Nem todos os jogadores estão prontos.');
        }
        engine.start();
        this.broadcastLobby();
        this.broadcastGameState();
        return;
      }

      case MessageType.PLAY_CARD: {
        const player = engine.getPlayer(playerId);
        const card = player?.hand.find((c) => c.id === payload.cardId);
        const prevDebt = engine.state.pendingDraw;
        engine.playCard(playerId, payload.cardId, payload.chosenColor || null);
        this._announcePlay(AnimationEvent.CARD_PLAYED, playerId, card ? [card] : [], prevDebt);
        if (payload.chosenColor) {
          this.broadcastAnimation(AnimationEvent.COLOR_CHOSEN, {
            playerId,
            color: engine.state.activeColor
          });
        }
        this._afterAction();
        return;
      }

      case MessageType.PLAY_CHAIN: {
        const player = engine.getPlayer(playerId);
        const ids = Array.isArray(payload.cardIds) ? payload.cardIds : [];
        const cards = ids.map((id) => player?.hand.find((c) => c.id === id)).filter(Boolean);
        const prevDebt = engine.state.pendingDraw;
        engine.playChain(playerId, ids);
        this._announcePlay(AnimationEvent.CHAIN_PLAYED, playerId, cards, prevDebt);
        this._afterAction();
        return;
      }

      case MessageType.CHOOSE_COLOR: {
        engine.chooseColor(playerId, payload.color);
        this.broadcastAnimation(AnimationEvent.COLOR_CHOSEN, {
          playerId,
          color: engine.state.activeColor,
          nextPlayerId: engine.state.currentPlayerId,
          direction: engine.state.direction
        });
        this._afterAction();
        return;
      }

      case MessageType.DRAW_CARD: {
        const handBefore = engine.getPlayer(playerId)?.hand.length ?? 0;
        const result = engine.drawCard(playerId);
        if (result.mercyGranted && result.drawnCard) {
          this.broadcastAnimation(AnimationEvent.MERCY_DRAW, {
            playerId,
            mercyGranted: true,
            cards: [cardInfo(result.drawnCard)],
            direction: engine.state.direction,
            nextPlayerId: engine.state.currentPlayerId
          });
        } else {
          const handAfter = engine.getPlayer(playerId)?.hand.length ?? handBefore;
          this.broadcastAnimation(AnimationEvent.CARD_DRAWN, {
            playerId,
            mercyGranted: false,
            count: Math.max(1, handAfter - handBefore)
          });
        }
        this._afterAction();
        return;
      }

      case MessageType.UNO_RESPONSE: {
        const ch = engine.unoChallenge;
        if (!ch || ch.id !== payload.challengeId) return; // resposta atrasada
        let falseStart = !!payload.falseStart;
        let reactionMs = typeof payload.reactionMs === 'number' ? payload.reactionMs : null;
        // Anti-trapaça: cliente legítimo só responde após delay + reação (+ latência).
        if (!falseStart && reactionMs !== null) {
          const elapsed = this._now() - this._challengeOpenedAt;
          if (elapsed < ch.delayMs + reactionMs - MIN_ELAPSED_SLACK_MS) {
            falseStart = true;
            reactionMs = null;
          }
        }
        const res = engine.submitUnoResponse(playerId, payload.challengeId, { falseStart, reactionMs });
        if (res && res.allResponded) this._resolveChallenge();
        return;
      }

      case MessageType.REQUEST_NEW_MATCH: {
        this._requireHost(ctx);
        this._clearChallengeTimer();
        this._challengeId = null;
        engine.resetForNewMatch();
        engine.state.status = 'WAITING';
        this.broadcastLobby();
        this.broadcastGameState();
        return;
      }

      default:
        this._sendError(conn, `Tipo de mensagem desconhecido: ${type}`);
    }
  }

  _announcePlay(event, playerId, cards, prevDebt) {
    const state = this.engine.state;
    this.broadcastAnimation(event, {
      playerId,
      cards: cards.map(cardInfo),
      direction: state.direction,
      nextPlayerId: state.currentPlayerId
    });
    if (state.pendingDraw > prevDebt) {
      this.broadcastAnimation(AnimationEvent.DEBT_STACKED, {
        playerId,
        pendingDraw: state.pendingDraw
      });
    }
  }

  // Fecha o ciclo de uma ação: abre desafio UNO (se o motor abriu), envia
  // GAME_STATE e anuncia vitória.
  _afterAction() {
    const state = this.engine.state;
    const ch = this.engine.unoChallenge;
    if (ch && ch.id !== this._challengeId) {
      this._openChallenge(ch);
    }
    this.broadcastGameState();
    if (state.status === 'FINISHED') {
      this.broadcastAnimation(AnimationEvent.VICTORY, { winnerId: state.winnerId });
      this._broadcast(MessageType.GAME_OVER, { winnerId: state.winnerId });
    }
  }

  // ---------- desafio UNO ----------

  _openChallenge(ch) {
    this._clearChallengeTimer();
    this._challengeId = ch.id;
    this._challengeOpenedAt = this._now();
    this._broadcast(MessageType.UNO_CHALLENGE, {
      challengeId: ch.id,
      targetId: ch.targetId,
      participants: [...ch.participants],
      delayMs: ch.delayMs,
      position: { ...ch.position },
      windowMs: ch.windowMs
    });
    this.broadcastAnimation(AnimationEvent.UNO_CHALLENGE, {
      challengeId: ch.id,
      targetId: ch.targetId
    });
    this._challengeTimer = this.timers.setTimeout(
      () => this._resolveChallenge(),
      ch.delayMs + ch.windowMs + NETWORK_GRACE_MS
    );
  }

  _clearChallengeTimer() {
    if (this._challengeTimer !== null) {
      this.timers.clearTimeout(this._challengeTimer);
      this._challengeTimer = null;
    }
  }

  _resolveChallenge() {
    this._clearChallengeTimer();
    const result = this.engine.resolveUnoChallenge();
    this._challengeId = null;
    if (!result) return;
    this._announceUnoResult(result);
  }

  _cancelChallenge() {
    const ch = this.engine.unoChallenge;
    if (!ch) return;
    this._clearChallengeTimer();
    const base = {
      challengeId: ch.id,
      targetId: ch.targetId,
      outcome: UnoOutcome.SAFE,
      winnerId: null,
      reason: UnoReason.CANCELLED,
      results: []
    };
    const ret = this.engine.cancelUnoChallenge();
    this._challengeId = null;
    this._announceUnoResult({ ...base, ...(ret && typeof ret === 'object' ? ret : {}) });
  }

  _announceUnoResult(result) {
    const payload = {
      challengeId: result.challengeId,
      targetId: result.targetId,
      outcome: result.outcome,
      winnerId: result.winnerId ?? null,
      reason: result.reason,
      results: result.results || []
    };
    this._broadcast(MessageType.UNO_RESULT, payload);
    this.broadcastAnimation(AnimationEvent.UNO_RESULT, payload);
    if (result.outcome === UnoOutcome.PENALIZED) {
      this.broadcastAnimation(AnimationEvent.CARD_DRAWN_PENALTY, {
        playerId: result.targetId,
        count: 2
      });
    }
    this.broadcastGameState();
  }

  // ---------- entrada/saída ----------

  _handleJoin(conn, ctx, payload) {
    if (ctx.playerId) return; // conexão já associada a um jogador
    const { code, name, isCreating, token, resume } = payload;
    const engine = this.engine;

    // Reconexão por token.
    if (token) {
      const found = [...this.entries].find(([, e]) => e.token === token);
      if (found && engine.getPlayer(found[0])) {
        this._reconnect(conn, ctx, found[0], found[1]);
        return;
      }
      if (resume) {
        this._sendError(conn, 'Sessão expirada.', ErrorCode.SESSION_EXPIRED);
        return;
      }
    } else if (resume) {
      this._sendError(conn, 'Sessão expirada.', ErrorCode.SESSION_EXPIRED);
      return;
    }

    if (isCreating) {
      if (!conn.isLocal || this.hostId) {
        this._sendError(conn, 'Apenas o Host pode criar a sala.');
        return;
      }
      const playerId = this.uuid();
      const newToken = this.uuid();
      engine.addPlayer(playerId, name || 'Host', { isHost: true });
      this.hostId = playerId;
      this._register(conn, ctx, playerId, newToken);
      return;
    }

    if (!this.hostId || (code && String(code).toUpperCase() !== this.code)) {
      this._sendError(conn, 'Sala não encontrada.', ErrorCode.ROOM_NOT_FOUND);
      return;
    }
    if (engine.state.players.length >= MAX_PLAYERS) {
      this._sendError(conn, `A sala está cheia. Limite máximo: ${MAX_PLAYERS} jogadores.`, ErrorCode.ROOM_FULL);
      return;
    }
    if (engine.state.status !== 'WAITING') {
      this._sendError(conn, 'A partida já foi iniciada.');
      return;
    }

    const playerId = this.uuid();
    const newToken = this.uuid();
    engine.addPlayer(playerId, name || 'Jogador', { isHost: false });
    this._register(conn, ctx, playerId, newToken);
  }

  _register(conn, ctx, playerId, token) {
    this.pending.delete(conn);
    ctx.playerId = playerId;
    this.entries.set(playerId, { conn, token, disconnectTimer: null });
    this._sendJoined(conn, playerId, token, false);
    this.broadcastLobby();
    this.broadcastGameState();
  }

  _sendJoined(conn, playerId, token, reconnected) {
    this._send(conn, MessageType.JOINED, {
      roomCode: this.code,
      playerId,
      token,
      isHost: playerId === this.hostId,
      inviteUrl: this.inviteUrl,
      reconnected
    });
  }

  _reconnect(conn, ctx, playerId, entry) {
    const old = entry.conn;
    entry.conn = conn; // antes de fechar, para o onClose antigo ser ignorado (B4)
    if (old && old !== conn) {
      try { old.close(); } catch (_) { /* ignore */ }
    }
    if (entry.disconnectTimer) {
      this.timers.clearTimeout(entry.disconnectTimer);
      entry.disconnectTimer = null;
    }
    this.pending.delete(conn);
    ctx.playerId = playerId;
    this.engine.setConnected(playerId, true);

    this._sendJoined(conn, playerId, entry.token, true);
    this._send(conn, MessageType.PLAYER_RECONNECTED, { playerId });
    this.broadcastLobby();
    this.broadcastGameState();
    if (this.engine.state.status === 'FINISHED') {
      this._send(conn, MessageType.GAME_OVER, { winnerId: this.engine.state.winnerId });
    }
  }

  _onConnClose(conn, ctx) {
    this.pending.delete(conn);
    if (this.disposed) return;
    const playerId = ctx.playerId;
    if (!playerId) return;
    const entry = this.entries.get(playerId);
    // Ignora o fechamento de uma conexão antiga já substituída (B4).
    if (!entry || entry.conn !== conn) return;

    if (playerId === this.hostId) {
      for (const [id, e] of this.entries) {
        if (id !== playerId && e.conn) this._send(e.conn, MessageType.HOST_LEFT, {});
      }
      this.dispose({ closeConns: false });
      return;
    }

    const player = this.engine.getPlayer(playerId);
    if (!player) return;
    entry.conn = null;
    player.connected = false;

    if (this.engine.unoChallenge && this.engine.unoChallenge.targetId === playerId) {
      this._cancelChallenge();
    } else if (this.engine.unoChallenge) {
      const res = this.engine.dropUnoParticipant(playerId);
      if (res && res.allResponded) this._resolveChallenge();
    }

    this.broadcastLobby();
    this.broadcastGameState();

    entry.disconnectTimer = this.timers.setTimeout(() => {
      if (this.disposed) return;
      if (this.engine.unoChallenge && this.engine.unoChallenge.targetId === playerId) {
        this._cancelChallenge();
      }
      this.engine.removePlayer(playerId);
      this.entries.delete(playerId);
      this.broadcastLobby();
      this.broadcastGameState();
    }, RECONNECT_GRACE_MS);
  }
}
