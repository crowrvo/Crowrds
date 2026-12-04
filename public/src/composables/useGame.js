// public/src/composables/useGame.js
const { reactive, ref } = Vue;

import { Client } from '../network/Client.js';
import { MessageType, ErrorCode, AnimationEvent } from '../../shared/MessageProtocol.js';

const UNO_RESULT_LINGER_MS = 3500;

/**
 * Estado reativo compartilhado por toda a aplicação Vue. Este módulo NÃO
 * contém regras de jogo — ele apenas espelha, de forma reativa, o que o
 * Host (autoridade) envia. Toda validação de jogadas fica no Host
 * (public/engine/*, via HostRoom).
 */
export function createGameStore() {
  const client = new Client();

  const screen = ref('start'); // start | lobby | game | victory
  const myPlayerId = ref(null);
  const isHost = ref(false);
  const roomCode = ref('');
  const inviteUrl = ref('');
  const startError = ref('');
  const lobbyError = ref('');
  const busy = ref(false);

  // Desafio UNO e efeitos (consumidos pelo GameScreen).
  const unoChallenge = ref(null);
  const unoResult = ref(null);
  const fxEvent = ref(null); // { seq, type, payload }
  let fxSeq = 0;
  let unoTimer = null;

  const lobby = reactive({
    players: [],
    status: 'WAITING',
    rules: {}
  });

  const game = reactive({
    status: 'WAITING',
    players: [],
    myHand: [],
    topCard: null,
    deckCount: 0,
    currentPlayerId: null,
    direction: 1,
    pendingDraw: 0,
    pendingDrawType: null,
    pendingColorChoice: null,
    activeColor: null,
    rules: {},
    winnerId: null
  });

  const toasts = reactive([]);
  let toastSeq = 0;

  function pushToast(message) {
    const id = toastSeq += 1;
    toasts.push({ id, message });
    setTimeout(() => {
      const idx = toasts.findIndex((t) => t.id === id);
      if (idx !== -1) toasts.splice(idx, 1);
    }, 2800);
  }

  function resetUno() {
    clearTimeout(unoTimer);
    unoChallenge.value = null;
    unoResult.value = null;
  }

  client.on(MessageType.JOINED, (payload) => {
    myPlayerId.value = payload.playerId;
    isHost.value = payload.isHost;
    roomCode.value = payload.roomCode;
    inviteUrl.value = payload.inviteUrl;
    screen.value = 'lobby';
    busy.value = false;
  });

  client.on(MessageType.ROOM_STATE, (payload) => {
    lobby.players = payload.players;
    lobby.status = payload.status;
    lobby.rules = payload.rules;
  });

  client.on(MessageType.GAME_STATE, (payload) => {
    Object.assign(game, payload);
    // UNO_RESULT perdido (ex.: reconexão): não deixa o desafio travado.
    if (!payload.unoChallenge && unoChallenge.value && !unoResult.value) resetUno();
    if (payload.status === 'PLAYING') {
      screen.value = 'game';
    } else if (payload.status === 'FINISHED') {
      game.winnerId = payload.winnerId;
      screen.value = 'victory';
    } else if (payload.status === 'WAITING' && screen.value !== 'start') {
      resetUno();
      screen.value = 'lobby';
    }
  });

  client.on(MessageType.ANIMATION_EVENT, (event) => {
    fxSeq += 1;
    fxEvent.value = { seq: fxSeq, type: event.event, payload: event };
    const nameOf = (id) => (game.players.find((p) => p.id === id) || {}).name || 'Alguém';
    if (event.event === AnimationEvent.CHAIN_PLAYED) pushToast(`${nameOf(event.playerId)} jogou uma cadeia de cartas!`);
    if (event.event === AnimationEvent.MERCY_DRAW && event.mercyGranted) pushToast(`✨ Misericórdia! ${nameOf(event.playerId)} se salvou.`);
  });

  client.on(MessageType.UNO_CHALLENGE, (payload) => {
    clearTimeout(unoTimer);
    unoChallenge.value = payload;
    unoResult.value = null;
  });

  client.on(MessageType.UNO_RESULT, (payload) => {
    clearTimeout(unoTimer);
    unoResult.value = payload;
    unoChallenge.value = null; // GameScreen segura o overlay (heldChallenge) durante o resultado
    const id = payload.challengeId;
    unoTimer = setTimeout(() => {
      if (unoResult.value && unoResult.value.challengeId === id) {
        unoResult.value = null;
      }
    }, UNO_RESULT_LINGER_MS);
  });

  client.on(MessageType.ERROR, (payload) => {
    busy.value = false;
    // Falha ao retomar sessão antiga: volta ao início sem alarde.
    if (screen.value === 'start' && payload.code === ErrorCode.SESSION_EXPIRED) return;
    if (screen.value === 'start') startError.value = payload.message;
    else if (screen.value === 'lobby') lobbyError.value = payload.message;
    else pushToast(payload.message);
  });

  client.on(MessageType.GAME_OVER, (payload) => {
    game.winnerId = payload.winnerId;
    screen.value = 'victory';
  });

  client.on('DISCONNECTED', () => {
    if (screen.value !== 'start' && !client.isHostRuntime) {
      pushToast('Conexão perdida. Tentando reconectar…');
    }
  });

  client.on(MessageType.HOST_LEFT, () => {
    pushToast('O Host encerrou a conexão. A partida foi encerrada.');
    client.clearSession();
    setTimeout(() => location.reload(), 1500);
  });

  async function connect(roomParam = '') {
    try {
      const s = client.session;
      if (s && roomParam && s.roomCode !== String(roomParam).toUpperCase()) client.clearSession();
      busy.value = !!(client.session && client.session.role === 'guest');
      await client.connect();
    } catch (err) {
      console.error(err);
      startError.value = 'Não foi possível conectar. Tente novamente.';
    } finally {
      busy.value = false;
    }
  }

  async function createRoom(name) {
    startError.value = '';
    busy.value = true;
    try {
      await client.createRoom(name || 'Host');
    } catch (err) {
      console.error(err);
      startError.value = 'Não foi possível criar a sala. Tente novamente.';
    } finally {
      busy.value = false;
    }
  }

  async function joinRoom(code, name) {
    startError.value = '';
    if (!code) {
      startError.value = 'Informe o código da sala.';
      return;
    }
    busy.value = true;
    try {
      await client.joinRoom(code, name || 'Jogador');
    } catch (err) {
      console.error(err);
      startError.value = 'Não foi possível entrar na sala. Tente novamente.';
    } finally {
      busy.value = false;
    }
  }

  function respondUno({ challengeId, falseStart, reactionMs }) {
    client.send(MessageType.UNO_RESPONSE, {
      challengeId,
      falseStart: !!falseStart,
      reactionMs: Number.isFinite(reactionMs) ? reactionMs : null
    });
  }

  async function backToStart() {
    client.leave();
    await new Promise((resolve) => setTimeout(resolve, 500)); // HOST_LEFT/peer.destroy completarem
    location.reload();
  }

  return {
    client,
    screen,
    myPlayerId,
    isHost,
    roomCode,
    inviteUrl,
    startError,
    lobbyError,
    busy,
    unoChallenge,
    unoResult,
    fxEvent,
    lobby,
    game,
    toasts,
    connect,
    createRoom,
    joinRoom,
    respondUno,
    backToStart
  };
}
