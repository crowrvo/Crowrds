// public/src/network/Client.js
// Cliente P2P. O Host roda a HostRoom no próprio navegador (conexão loopback);
// convidados conectam ao Host via PeerJS (WebRTC).
import { MessageType, ErrorCode } from '../../shared/MessageProtocol.js';
import { HostRoom } from '../host/HostRoom.js';
import {
  createPeer,
  peerIdFor,
  wrapDataConnection,
  createLoopbackPair
} from './transports.js';

const STORAGE_KEY = 'uno-session';
// Sem caracteres ambíguos (0/O, 1/I/L).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const CREATE_ATTEMPTS = 6;
const CONNECT_TIMEOUT_MS = 15000;
const RECONNECT_DELAYS_MS = [1000, 2000, 4000];
const HOST_PEER_DESTROY_DELAY_MS = 500;

function generateCode() {
  const bytes = new Uint8Array(CODE_LENGTH);
  const c = globalThis.crypto;
  if (c && c.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < CODE_LENGTH; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

// Converte erros do PeerJS em { code, message } amigáveis.
function friendlyError(err) {
  if (err && err.code && err.message && !err.type) return err;
  const type = err && err.type;
  if (type === 'peer-unavailable') {
    return { code: ErrorCode.ROOM_NOT_FOUND, message: 'Sala não encontrada. Confira o código.' };
  }
  if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') {
    return {
      code: ErrorCode.HOST_UNREACHABLE,
      message: 'Não foi possível conectar ao serviço de conexão. Verifique sua internet e tente novamente.'
    };
  }
  if (type === 'webrtc' || type === 'browser-incompatible') {
    return { code: ErrorCode.HOST_UNREACHABLE, message: 'Falha na conexão direta com o Host (WebRTC). Tente novamente.' };
  }
  if (type === 'unavailable-id') {
    return { code: undefined, message: 'Não foi possível reservar o código da sala. Tente novamente.' };
  }
  return {
    code: ErrorCode.HOST_UNREACHABLE,
    message: (err && err.message) || 'Não foi possível conectar. Tente novamente.'
  };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Client {
  constructor() {
    this.listeners = new Map();
    this.session = this._loadSession();
    this.conn = null; // formato conn: send/close/onMessage/onClose
    this.peer = null;
    this.room = null; // HostRoom (somente no Host)
    this.role = null; // 'host' | 'guest'
    this._leaving = false;
    this._hostLeft = false;
    this._reconnecting = false;
    this._connGen = 0;
    this._unloadBound = false;
  }

  get isHostRuntime() {
    return this.role === 'host';
  }

  // ---------- sessão ----------

  _loadSession() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  _saveSession(session) {
    this.session = session;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch { /* storage indisponível */ }
  }

  clearSession() {
    this.session = null;
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch { /* ignore */ }
  }

  // ---------- eventos ----------

  on(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(callback);
    return () => this.listeners.get(type)?.delete(callback);
  }

  _emit(type, payload) {
    [...(this.listeners.get(type) || [])].forEach((cb) => {
      try {
        cb(payload);
      } catch (err) {
        console.error(err);
      }
    });
  }

  _emitError(err) {
    const { code, message } = friendlyError(err);
    this._emit(MessageType.ERROR, code ? { message, code } : { message });
  }

  // ---------- API pública ----------

  /** Só tenta retomar uma sessão de convidado; nunca lança. */
  async connect() {
    if (!this.session) return;
    if (this.session.role !== 'guest') {
      // Host recarregou: a sala morreu junto com a aba.
      this.clearSession();
      return;
    }
    await this.tryResumeSession();
  }

  send(type, payload = {}) {
    if (!this.conn) return;
    try {
      this.conn.send({ type, payload });
    } catch (err) {
      console.error('Falha ao enviar mensagem', err);
    }
  }

  async createRoom(name) {
    this._resetTransport();
    this.role = 'host';
    this._hostLeft = false;
    this._bindUnload();
    let peer = null;
    let code = null;
    try {
      for (let i = 0; i < CREATE_ATTEMPTS && !peer; i += 1) {
        const candidate = generateCode();
        try {
          peer = await createPeer(peerIdFor(candidate));
          code = candidate;
        } catch (err) {
          if (!(err && err.type === 'unavailable-id')) throw err;
        }
      }
      if (!peer) throw { type: 'unavailable-id' };
    } catch (err) {
      this.role = null;
      this._emitError(err);
      return;
    }

    this.peer = peer;
    const inviteUrl = `${location.origin}${location.pathname}?room=${code}`;
    const room = new HostRoom({ code, inviteUrl });
    this.room = room;

    peer.on('connection', (dc) => room.attach(wrapDataConnection(dc)));
    peer.on('disconnected', () => {
      if (peer.destroyed || this._leaving) return;
      try { peer.reconnect(); } catch { /* ignore */ }
    });
    peer.on('error', (err) => console.warn('PeerJS (host):', err));

    const { clientEnd, hostEnd } = createLoopbackPair();
    room.attach(hostEnd);
    this._useConn(clientEnd, 'host');
    this.send(MessageType.JOIN_ROOM, { isCreating: true, name, code });
  }

  async joinRoom(code, name) {
    this._resetTransport();
    this.role = 'guest';
    this._hostLeft = false;
    const roomCode = String(code || '').trim().toUpperCase();
    try {
      await this._openGuestConnection(roomCode);
    } catch (err) {
      this._teardownPeer();
      this.role = null;
      this._emitError(err);
      return;
    }
    this.send(MessageType.JOIN_ROOM, { code: roomCode, name, resume: false });
  }

  /** Retoma a sessão de convidado salva. Retorna true se tentou. */
  async tryResumeSession() {
    const s = this.session;
    if (!s || s.role !== 'guest') return false;
    this._resetTransport();
    this.role = 'guest';
    this._hostLeft = false;
    try {
      await this._openGuestConnection(s.roomCode);
    } catch (err) {
      this._teardownPeer();
      this.role = null;
      const f = friendlyError(err);
      if (f.code === ErrorCode.ROOM_NOT_FOUND) this.clearSession();
      this._emitError(err);
      return true;
    }
    this.send(MessageType.JOIN_ROOM, {
      code: s.roomCode,
      name: 'Reconectando',
      token: s.token,
      resume: true
    });
    return true;
  }

  /** Saída voluntária (botão "voltar"/reload). */
  leave() {
    this._leaving = true;
    if (this.role === 'host') {
      const peer = this.peer;
      this.peer = null;
      this.conn?.close(); // HostRoom envia HOST_LEFT aos convidados
      setTimeout(() => {
        try { peer?.destroy(); } catch { /* ignore */ }
      }, HOST_PEER_DESTROY_DELAY_MS);
    } else {
      this._closeTransportQuietly();
    }
    this.clearSession();
  }

  // ---------- transporte ----------

  _bindUnload() {
    if (this._unloadBound || typeof window === 'undefined') return;
    this._unloadBound = true;
    const bye = () => {
      if (this.role === 'host' && this.conn) {
        this._leaving = true;
        try { this.conn.close(); } catch { /* ignore */ }
      }
    };
    window.addEventListener('beforeunload', bye);
    window.addEventListener('pagehide', bye);
  }

  _resetTransport() {
    this._leaving = false;
    this._reconnecting = false;
    this._connGen += 1;
    this.conn = null;
    this._teardownPeer();
    if (this.room) {
      this.room.dispose();
      this.room = null;
    }
  }

  _teardownPeer() {
    if (this.peer) {
      try { this.peer.destroy(); } catch { /* ignore */ }
      this.peer = null;
    }
  }

  _closeTransportQuietly() {
    this._connGen += 1;
    try { this.conn?.close(); } catch { /* ignore */ }
    this.conn = null;
    this._teardownPeer();
  }

  _useConn(conn, role) {
    const gen = ++this._connGen;
    this.conn = conn;
    conn.onMessage((msg) => {
      if (gen === this._connGen) this._handleIncoming(msg);
    });
    conn.onClose(() => {
      if (gen === this._connGen) this._onTransportClosed(role);
    });
  }

  _handleIncoming(msg) {
    if (!msg || typeof msg !== 'object') return;
    const { type, payload } = msg;
    if (type === MessageType.JOINED) {
      this._saveSession({
        roomCode: payload.roomCode,
        playerId: payload.playerId,
        token: payload.token,
        role: this.role
      });
      this._reconnecting = false;
    } else if (type === MessageType.HOST_LEFT) {
      this._hostLeft = true;
      this.clearSession();
    } else if (type === MessageType.ERROR && this._reconnecting) {
      const code = payload && payload.code;
      if (code === ErrorCode.SESSION_EXPIRED || code === ErrorCode.ROOM_NOT_FOUND) {
        this.clearSession();
        this._reconnecting = false;
        this._emit(MessageType.HOST_LEFT, {});
        return;
      }
    }
    if (
      type === MessageType.ERROR && payload &&
      (payload.code === ErrorCode.SESSION_EXPIRED || payload.code === ErrorCode.ROOM_NOT_FOUND)
    ) {
      this.clearSession();
    }
    this._emit(type, payload);
  }

  _onTransportClosed(role) {
    if (this._leaving) return;
    if (role === 'host') {
      // HostRoom já enviou HOST_LEFT; destrói o Peer depois, para o envio sair.
      const peer = this.peer;
      this.peer = null;
      setTimeout(() => {
        try { peer?.destroy(); } catch { /* ignore */ }
      }, HOST_PEER_DESTROY_DELAY_MS);
      this._emit('DISCONNECTED', {});
      return;
    }
    this._emit('DISCONNECTED', {});
    if (this._hostLeft) return;
    this._reconnectGuest();
  }

  async _reconnectGuest() {
    const s = this.session;
    if (!s || this._reconnecting) {
      if (!s) this._emit(MessageType.HOST_LEFT, {});
      return;
    }
    this._reconnecting = true;
    const gen = this._connGen;
    this._teardownPeer();
    for (const delay of RECONNECT_DELAYS_MS) {
      await wait(delay);
      if (this._leaving || this._hostLeft || gen !== this._connGen) {
        this._reconnecting = false;
        return;
      }
      try {
        await this._openGuestConnection(s.roomCode);
        this.send(MessageType.JOIN_ROOM, {
          code: s.roomCode,
          name: 'Reconectando',
          token: s.token,
          resume: true
        });
        return; // JOINED zera _reconnecting; ERROR de sessão tratado em _handleIncoming
      } catch {
        this._teardownPeer();
        if (gen !== this._connGen) return;
      }
    }
    this._reconnecting = false;
    this._emit(MessageType.HOST_LEFT, {});
  }

  /** Cria Peer, conecta ao Host e instala this.conn. Rejeita com erro do PeerJS. */
  async _openGuestConnection(code) {
    const peer = await createPeer();
    this.peer = peer;
    let dc;
    await new Promise((resolve, reject) => {
      let timer = null;
      const cleanup = () => {
        clearTimeout(timer);
        peer.off('error', onPeerError);
      };
      const onPeerError = (err) => {
        cleanup();
        reject(err);
      };
      peer.on('error', onPeerError);
      timer = setTimeout(() => {
        cleanup();
        reject({ type: 'network', message: 'Tempo esgotado ao conectar com o Host.' });
      }, CONNECT_TIMEOUT_MS);
      try {
        dc = peer.connect(peerIdFor(code), { reliable: true, serialization: 'json' });
      } catch (err) {
        cleanup();
        reject(err);
        return;
      }
      dc.on('open', () => {
        cleanup();
        resolve();
      });
      dc.on('error', (err) => {
        cleanup();
        reject(err);
      });
      dc.on('close', () => {
        cleanup();
        reject({ type: 'peer-unavailable' });
      });
    });
    peer.on('error', (err) => console.warn('PeerJS (convidado):', err));
    this._useConn(wrapDataConnection(dc), 'guest');
  }
}
