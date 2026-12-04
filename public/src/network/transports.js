// public/src/network/transports.js
// Adaptadores de transporte. Todos expõem o formato de "conn" usado pelo
// HostRoom: { send(obj), close(), onMessage(fn), onClose(fn), isLocal }.
// O acesso ao PeerJS (global carregado por vendor/peerjs.min.js) é preguiçoso
// e só acontece aqui, para que o resto do código rode também em Node.

export const PEER_PREFIX = 'unogame-v1-';

let iceServers = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' }
];

/** Permite configurar STUN/TURN (ex.: adicionar um servidor TURN). */
export function configureIceServers(servers) {
  if (Array.isArray(servers)) iceServers = servers;
}

export function getIceServers() {
  return iceServers;
}

export function peerIdFor(code) {
  return PEER_PREFIX + String(code).toUpperCase();
}

function getPeerClass() {
  const P = globalThis.Peer ?? globalThis.peerjs?.Peer;
  if (!P) throw new Error('PeerJS não está carregado.');
  return P;
}

/** Cria um Peer; resolve quando conectado ao broker, rejeita no 1º erro. */
export function createPeer(id) {
  return new Promise((resolve, reject) => {
    let peer;
    try {
      const P = getPeerClass();
      const options = { config: { iceServers } };
      peer = id ? new P(id, options) : new P(options);
    } catch (err) {
      reject(err);
      return;
    }
    const onOpen = () => {
      peer.off('error', onError);
      resolve(peer);
    };
    const onError = (err) => {
      peer.off('open', onOpen);
      try { peer.destroy(); } catch (_) { /* ignore */ }
      reject(err);
    };
    peer.once('open', onOpen);
    peer.once('error', onError);
  });
}

/** Adapta um DataConnection do PeerJS ao formato conn. */
export function wrapDataConnection(dc) {
  let closed = false;
  const closeHandlers = [];
  const fireClose = () => {
    if (closed) return;
    closed = true;
    closeHandlers.forEach((fn) => fn());
  };
  dc.on('close', fireClose);
  dc.on('error', fireClose);
  return {
    isLocal: false,
    send(obj) {
      dc.send(obj);
    },
    close() {
      try { dc.close(); } catch (_) { /* ignore */ }
      fireClose();
    },
    onMessage(fn) {
      dc.on('data', (data) => {
        if (typeof data === 'string') {
          try { fn(JSON.parse(data)); } catch (_) { /* ignore */ }
        } else {
          fn(data);
        }
      });
    },
    onClose(fn) {
      if (closed) fn();
      else closeHandlers.push(fn);
    }
  };
}

/**
 * Par de conexões em memória (jogador local <-> HostRoom, e testes).
 * Entrega assíncrona e sempre uma CÓPIA JSON dos dados, como numa rede real,
 * para que host e cliente nunca compartilhem referências a objetos.
 */
export function createLoopbackPair({ isLocal = true } = {}) {
  const make = () => ({ handlers: [], closeHandlers: [], closed: false, other: null });
  const a = make();
  const b = make();
  a.other = b;
  b.other = a;

  const fireClose = (side) => {
    if (side.closed) return;
    side.closed = true;
    queueMicrotask(() => side.closeHandlers.forEach((fn) => fn()));
  };

  const endFor = (side) => ({
    isLocal,
    send(obj) {
      if (side.closed || side.other.closed) return;
      const copy = JSON.parse(JSON.stringify(obj));
      queueMicrotask(() => {
        if (side.other.closed) return;
        side.other.handlers.forEach((fn) => fn(copy));
      });
    },
    close() {
      fireClose(side);
      fireClose(side.other);
    },
    onMessage(fn) {
      side.handlers.push(fn);
    },
    onClose(fn) {
      side.closeHandlers.push(fn);
    }
  });

  return { clientEnd: endFor(a), hostEnd: endFor(b) };
}
