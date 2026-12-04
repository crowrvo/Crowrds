import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HostRoom, RECONNECT_GRACE_MS } from '../public/src/host/HostRoom.js';
import { createLoopbackPair } from '../public/src/network/transports.js';
import { createNumberCard } from '../public/engine/Card.js';
import { MessageType, ErrorCode } from '../public/shared/MessageProtocol.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

function fakeTimers() {
  const list = [];
  let seq = 0;
  return {
    list,
    t: 0,
    now() { return this.t; },
    setTimeout(fn, ms) {
      seq += 1;
      list.push({ id: seq, fn, ms, active: true });
      return seq;
    },
    clearTimeout(id) {
      const t = list.find((x) => x.id === id);
      if (t) t.active = false;
    },
    fireAll() {
      for (const t of list.filter((x) => x.active)) {
        t.active = false;
        t.fn();
      }
    },
    active() {
      return list.filter((t) => t.active);
    }
  };
}

function seqUuid() {
  let n = 0;
  return () => `id-${++n}`;
}

function makeRoom(opts = {}) {
  const timers = fakeTimers();
  const room = new HostRoom({
    code: 'ABC234',
    inviteUrl: 'https://x.test/?room=ABC234',
    rng: () => 0.5,
    timers,
    uuid: seqUuid(),
    ...opts
  });
  return { room, timers };
}

function makeClient(room, { isLocal = false } = {}) {
  const { clientEnd, hostEnd } = createLoopbackPair({ isLocal });
  const inbox = [];
  let closed = false;
  clientEnd.onMessage((m) => inbox.push(m));
  clientEnd.onClose(() => { closed = true; });
  room.attach(hostEnd);
  return {
    inbox,
    conn: clientEnd,
    get closed() { return closed; },
    send(type, payload = {}) { clientEnd.send({ type, payload }); },
    last(type) { return [...inbox].reverse().find((m) => m.type === type)?.payload; },
    all(type) { return inbox.filter((m) => m.type === type).map((m) => m.payload); }
  };
}

async function setupGame(room, guests = 1) {
  const host = makeClient(room, { isLocal: true });
  host.send(MessageType.JOIN_ROOM, { isCreating: true, name: 'Host' });
  await tick();
  const gs = [];
  for (let i = 0; i < guests; i += 1) {
    const g = makeClient(room);
    g.send(MessageType.JOIN_ROOM, { code: 'abc234', name: `G${i}` });
    await tick();
    g.send(MessageType.SET_READY, { ready: true });
    gs.push(g);
  }
  await tick();
  host.send(MessageType.START_GAME);
  await tick();
  return { host, guests: gs };
}

test('criar, entrar e iniciar partida', async () => {
  const { room } = makeRoom();
  const { host, guests } = await setupGame(room);
  const [g] = guests;
  assert.equal(host.last(MessageType.JOINED).isHost, true);
  assert.equal(host.last(MessageType.JOINED).inviteUrl, 'https://x.test/?room=ABC234');
  assert.equal(g.last(MessageType.JOINED).isHost, false);
  assert.equal(host.last(MessageType.GAME_STATE).status, 'PLAYING');
  assert.equal(host.last(MessageType.GAME_STATE).myHand.length, 7);
  assert.equal(g.last(MessageType.ROOM_STATE).code, 'ABC234');
});

test('apenas conexão local pode criar a sala', async () => {
  const { room } = makeRoom();
  const c = makeClient(room, { isLocal: false });
  c.send(MessageType.JOIN_ROOM, { isCreating: true, name: 'X' });
  await tick();
  assert.ok(c.last(MessageType.ERROR));
  assert.equal(room.hostId, null);
});

test('START_GAME exige jogadores prontos e só o host inicia', async () => {
  const { room } = makeRoom();
  const host = makeClient(room, { isLocal: true });
  host.send(MessageType.JOIN_ROOM, { isCreating: true, name: 'Host' });
  await tick();
  const g = makeClient(room);
  g.send(MessageType.JOIN_ROOM, { code: 'ABC234', name: 'G' });
  await tick();
  g.send(MessageType.START_GAME);
  await tick();
  assert.match(g.last(MessageType.ERROR).message, /Host/);
  host.send(MessageType.START_GAME);
  await tick();
  assert.match(host.last(MessageType.ERROR).message, /prontos/);
  assert.equal(room.engine.state.status, 'WAITING');
});

test('GAME_STATE não vaza a mão dos adversários', async () => {
  const { room } = makeRoom();
  const { host, guests } = await setupGame(room);
  const view = guests[0].last(MessageType.GAME_STATE);
  const hostId = host.last(MessageType.JOINED).playerId;
  const hostHandIds = room.engine.getPlayer(hostId).hand.map((c) => c.id);
  const json = JSON.stringify(view);
  for (const id of hostHandIds) assert.equal(json.includes(id), false);
  assert.equal(view.players.find((p) => p.id === hostId).cardCount, 7);
});

test('reconexão por token recupera o mesmo jogador', async () => {
  const { room } = makeRoom();
  const { guests } = await setupGame(room);
  const g = guests[0];
  const { playerId, token } = g.last(MessageType.JOINED);
  g.conn.close();
  await tick();
  assert.equal(room.engine.getPlayer(playerId).connected, false);

  const g2 = makeClient(room);
  g2.send(MessageType.JOIN_ROOM, { code: 'ABC234', token, resume: true });
  await tick();
  const j = g2.last(MessageType.JOINED);
  assert.equal(j.playerId, playerId);
  assert.equal(j.reconnected, true);
  assert.equal(room.engine.getPlayer(playerId).connected, true);
  assert.equal(g2.last(MessageType.GAME_STATE).myHand.length, 7);
});

test('close da conexão antiga após reconectar não marca offline (B4)', async () => {
  const { room } = makeRoom();
  const { guests } = await setupGame(room);
  const g = guests[0];
  const { playerId, token } = g.last(MessageType.JOINED);
  const g2 = makeClient(room);
  g2.send(MessageType.JOIN_ROOM, { code: 'ABC234', token, resume: true });
  await tick();
  await tick();
  assert.equal(g.closed, true); // conexão antiga foi encerrada pelo host
  assert.equal(room.engine.getPlayer(playerId).connected, true);
});

test('resume com token desconhecido -> SESSION_EXPIRED', async () => {
  const { room } = makeRoom();
  await setupGame(room);
  const c = makeClient(room);
  c.send(MessageType.JOIN_ROOM, { code: 'ABC234', token: 'nope', resume: true });
  await tick();
  assert.equal(c.last(MessageType.ERROR).code, ErrorCode.SESSION_EXPIRED);
  assert.equal(room.engine.state.players.length, 2);
});

test('sala inexistente e sala cheia (rejeita o nono jogador) retornam códigos', async () => {
  const { room } = makeRoom();
  const host = makeClient(room, { isLocal: true });
  host.send(MessageType.JOIN_ROOM, { isCreating: true, name: 'Host' });
  await tick();
  const wrong = makeClient(room);
  wrong.send(MessageType.JOIN_ROOM, { code: 'ZZZZZZ', name: 'X' });
  await tick();
  assert.equal(wrong.last(MessageType.ERROR).code, ErrorCode.ROOM_NOT_FOUND);

  for (let i = 0; i < 7; i += 1) {
    const g = makeClient(room);
    g.send(MessageType.JOIN_ROOM, { code: 'ABC234', name: `G${i}` });
    await tick();
  }
  const extra = makeClient(room);
  extra.send(MessageType.JOIN_ROOM, { code: 'ABC234', name: 'Extra' });
  await tick();
  assert.equal(extra.last(MessageType.ERROR).code, ErrorCode.ROOM_FULL);
});

test('convidado desconectado é removido após a carência', async () => {
  const { room, timers } = makeRoom();
  const host = makeClient(room, { isLocal: true });
  host.send(MessageType.JOIN_ROOM, { isCreating: true, name: 'Host' });
  await tick();
  const g = makeClient(room);
  g.send(MessageType.JOIN_ROOM, { code: 'ABC234', name: 'G' });
  await tick();
  g.conn.close();
  await tick();
  const grace = timers.active().find((t) => t.ms === RECONNECT_GRACE_MS);
  assert.ok(grace);
  timers.fireAll();
  assert.equal(room.engine.state.players.length, 1);
});

test('host sai: convidados recebem HOST_LEFT', async () => {
  const { room } = makeRoom();
  const { host, guests } = await setupGame(room);
  host.conn.close();
  await tick();
  await tick();
  assert.ok(guests[0].last(MessageType.HOST_LEFT));
  assert.equal(room.disposed, true);
});

test('REQUEST_NEW_MATCH volta ao lobby e limpa a partida', async () => {
  const { room } = makeRoom();
  const { host, guests } = await setupGame(room);
  room.engine.state.pendingDraw = 4;
  host.send(MessageType.REQUEST_NEW_MATCH);
  await tick();
  assert.equal(room.engine.state.status, 'WAITING');
  assert.equal(room.engine.state.pendingDraw, 0);
  assert.equal(host.last(MessageType.GAME_STATE).myHand.length, 0);
  assert.equal(guests[0].last(MessageType.ROOM_STATE).players.every((p) => !p.ready), true);
});

test('jogada emite animação rica e atualiza estado', async () => {
  const { room } = makeRoom();
  const { host, guests } = await setupGame(room);
  const st = room.engine.state;
  const cur = room.engine.getPlayer(st.currentPlayerId);
  const top = createNumberCard('RED', 5);
  const play = createNumberCard('RED', 7);
  st.discardPile = [top];
  st.activeColor = 'RED';
  st.pendingDraw = 0;
  cur.hand = [play, createNumberCard('BLUE', 1), createNumberCard('BLUE', 2)];
  const sender = cur.isHost ? host : guests[0];
  sender.send(MessageType.PLAY_CARD, { cardId: play.id });
  await tick();
  const ev = guests[0].all(MessageType.ANIMATION_EVENT).find((e) => e.event === 'CARD_PLAYED');
  assert.ok(ev);
  assert.equal(ev.cards[0].number, 7);
  assert.ok(ev.nextPlayerId);
  assert.equal(ev.direction, 1);
});

test('desafio UNO: timeout sem respostas -> SAFE e fecha o desafio', async () => {
  const { room, timers } = makeRoom();
  const { host, guests } = await setupGame(room);
  const st = room.engine.state;
  const targetId = st.currentPlayerId;
  const target = room.engine.getPlayer(targetId);
  const sender = target.isHost ? host : guests[0];
  const play = createNumberCard('RED', 7);
  st.discardPile = [createNumberCard('RED', 5)];
  st.activeColor = 'RED';
  target.hand = [play, createNumberCard('BLUE', 1)];

  sender.send(MessageType.PLAY_CARD, { cardId: play.id });
  await tick();

  const ch = host.last(MessageType.UNO_CHALLENGE);
  assert.ok(ch, 'UNO_CHALLENGE enviado');
  assert.equal(ch.targetId, targetId);
  assert.equal(ch.participants.length, 2);
  assert.ok(room.engine.unoChallenge);

  const t = timers.active().find((x) => x.ms === ch.delayMs + ch.windowMs + 1500);
  assert.ok(t, 'timeout delayMs+windowMs+grace agendado');

  // ação bloqueada durante o desafio
  const other = target.isHost ? guests[0] : host;
  other.send(MessageType.DRAW_CARD);
  await tick();
  assert.match(other.last(MessageType.ERROR).message, /desafio UNO/i);

  timers.fireAll();
  await tick();
  const res = host.last(MessageType.UNO_RESULT);
  assert.equal(res.challengeId, ch.challengeId);
  assert.equal(res.outcome, 'SAFE');
  assert.equal(res.reason, 'NO_VALID_RESPONSE');
  assert.equal(room.engine.unoChallenge, null);
});

test('desafio UNO: oponente mais rápido pune o alvo com +2', async () => {
  const { room, timers } = makeRoom();
  const { host, guests } = await setupGame(room);
  const st = room.engine.state;
  const targetId = st.currentPlayerId;
  const target = room.engine.getPlayer(targetId);
  const targetClient = target.isHost ? host : guests[0];
  const oppClient = target.isHost ? guests[0] : host;
  const oppId = oppClient.last(MessageType.JOINED).playerId;
  const play = createNumberCard('RED', 7);
  st.discardPile = [createNumberCard('RED', 5)];
  st.activeColor = 'RED';
  target.hand = [play, createNumberCard('BLUE', 1)];

  targetClient.send(MessageType.PLAY_CARD, { cardId: play.id });
  await tick();
  const ch = host.last(MessageType.UNO_CHALLENGE);
  timers.t += ch.delayMs + 500; // tempo plausível de tela

  oppClient.send(MessageType.UNO_RESPONSE, { challengeId: ch.challengeId, falseStart: false, reactionMs: 250 });
  targetClient.send(MessageType.UNO_RESPONSE, { challengeId: ch.challengeId, falseStart: false, reactionMs: 400 });
  await tick();

  const res = host.last(MessageType.UNO_RESULT);
  assert.equal(res.outcome, 'PENALIZED');
  assert.equal(res.reason, 'CAUGHT');
  assert.equal(res.winnerId, oppId);
  assert.equal(target.hand.length, 3);
  assert.equal(timers.active().length, 0); // timer do desafio foi limpo
});

async function openUnoChallenge(room, host, guests, guestCount = 1) {
  const st = room.engine.state;
  const target = room.engine.getPlayer(st.currentPlayerId);
  const targetClient = target.isHost ? host : guests[0];
  const play = createNumberCard('RED', 7);
  st.discardPile = [createNumberCard('RED', 5)];
  st.activeColor = 'RED';
  target.hand = [play, createNumberCard('BLUE', 1)];
  targetClient.send(MessageType.PLAY_CARD, { cardId: play.id });
  await tick();
  const all = [host, ...guests];
  const others = all.filter((c) => c !== targetClient);
  return { target, targetClient, others, ch: host.last(MessageType.UNO_CHALLENGE) };
}

test('anti-trapaça: resposta rápida demais vira queimada; plausível é aceita', async () => {
  const { room, timers } = makeRoom();
  const { host, guests } = await setupGame(room);
  const { target, targetClient, others, ch } = await openUnoChallenge(room, host, guests);
  const opp = others[0];
  const oppId = opp.last(MessageType.JOINED).playerId;
  // alvo responde "rápido demais": 10ms após abrir, mas diz 150ms de reação
  timers.t = 10;
  targetClient.send(MessageType.UNO_RESPONSE, { challengeId: ch.challengeId, falseStart: false, reactionMs: 150 });
  await tick();
  // oponente responde em tempo plausível
  timers.t = ch.delayMs + 500;
  opp.send(MessageType.UNO_RESPONSE, { challengeId: ch.challengeId, falseStart: false, reactionMs: 400 });
  await tick();
  const res = host.last(MessageType.UNO_RESULT);
  const tr = res.results.find((r) => r.playerId === target.id);
  assert.equal(tr.falseStart, true);
  assert.equal(tr.reactionMs, null);
  const or = res.results.find((r) => r.playerId === oppId);
  assert.equal(or.falseStart, false);
  assert.equal(or.reactionMs, 400);
});

test('desafio UNO: desconexão de participante não-alvo resolve se os demais já responderam', async () => {
  const { room, timers } = makeRoom();
  const { host, guests } = await setupGame(room, 2);
  const { targetClient, others, ch } = await openUnoChallenge(room, host, guests);
  assert.equal(ch.participants.length, 3);
  timers.t += ch.delayMs + 500;
  targetClient.send(MessageType.UNO_RESPONSE, { challengeId: ch.challengeId, falseStart: false, reactionMs: 300 });
  const [a, b] = others;
  a.send(MessageType.UNO_RESPONSE, { challengeId: ch.challengeId, falseStart: false, reactionMs: 400 });
  await tick();
  assert.ok(room.engine.unoChallenge, 'ainda aguardando o terceiro');
  b.conn.close();
  await tick();
  assert.equal(room.engine.unoChallenge, null);
  assert.ok(host.last(MessageType.UNO_RESULT));
});

test('JOIN_ROOM repetido na mesma conexão é ignorado', async () => {
  const { room } = makeRoom();
  const host = makeClient(room, { isLocal: true });
  host.send(MessageType.JOIN_ROOM, { isCreating: true, name: 'Host' });
  await tick();
  const g = makeClient(room);
  g.send(MessageType.JOIN_ROOM, { code: 'ABC234', name: 'G' });
  await tick();
  g.send(MessageType.JOIN_ROOM, { code: 'ABC234', name: 'G2' });
  await tick();
  assert.equal(room.engine.state.players.length, 2);
  assert.equal(g.all(MessageType.JOINED).length, 1);
});

test('loopback entrega cópias, não referências', async () => {
  const { clientEnd, hostEnd } = createLoopbackPair();
  const original = { type: 'X', payload: { a: [1, 2] } };
  let received;
  hostEnd.onMessage((m) => { received = m; });
  clientEnd.send(original);
  assert.equal(received, undefined); // assíncrono
  await tick();
  assert.deepEqual(received, original);
  assert.notEqual(received, original);
  assert.notEqual(received.payload.a, original.payload.a);
});

test('loopback propaga close para os dois lados', async () => {
  const { clientEnd, hostEnd } = createLoopbackPair();
  let a = 0;
  let b = 0;
  clientEnd.onClose(() => { a += 1; });
  hostEnd.onClose(() => { b += 1; });
  clientEnd.close();
  clientEnd.close();
  await tick();
  assert.equal(a, 1);
  assert.equal(b, 1);
});
