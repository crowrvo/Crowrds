import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../public/engine/GameEngine.js';
import { createCard, createNumberCard } from '../public/engine/Card.js';
import {
  createUnoChallenge,
  recordResponse,
  allResponded,
  decideUnoChallenge,
  DELAY_MIN_MS,
  DELAY_MAX_MS,
  RESPONSE_WINDOW_MS
} from '../public/engine/UnoChallenge.js';

function setup(n = 3) {
  const engine = new GameEngine({}, () => 0.42);
  for (let i = 1; i <= n; i += 1) engine.addPlayer(`p${i}`, `P${i}`);
  engine.start();
  const s = engine.state;
  s.currentPlayerId = 'p1';
  s.discardPile = [createNumberCard('RED', 1)];
  s.activeColor = 'RED';
  return engine;
}

// p1 joga a penúltima carta e abre desafio (alvo p1)
function openChallenge(engine) {
  const p1 = engine.getPlayer('p1');
  const last = createNumberCard('RED', 5);
  const play = createNumberCard('RED', 7);
  p1.hand = [play, last];
  engine.playCard('p1', play.id);
  return engine.unoChallenge;
}

test('createUnoChallenge é determinístico com rng e respeita faixas', () => {
  const ch = createUnoChallenge({ targetId: 'a', participants: ['a', 'b'], rng: () => 0 });
  assert.equal(ch.delayMs, DELAY_MIN_MS);
  assert.equal(ch.windowMs, RESPONSE_WINDOW_MS);
  assert.deepEqual(ch.position, { x: 0.1, y: 0.1 });
  const hi = createUnoChallenge({ targetId: 'a', participants: ['a'], rng: () => 0.999999 });
  assert.ok(hi.delayMs <= DELAY_MAX_MS);
  assert.ok(hi.position.x <= 0.9 && hi.position.y <= 0.9);
});

test('recordResponse aceita só a primeira e queima valores inválidos', () => {
  const ch = createUnoChallenge({ targetId: 'a', participants: ['a', 'b', 'c', 'd'], rng: () => 0.5 });
  assert.equal(recordResponse(ch, 'a', { falseStart: false, reactionMs: 300 }), true);
  assert.equal(recordResponse(ch, 'a', { falseStart: false, reactionMs: 200 }), false);
  assert.equal(recordResponse(ch, 'x', { falseStart: false, reactionMs: 200 }), false);
  recordResponse(ch, 'b', { falseStart: false, reactionMs: 50 }); // < MIN
  recordResponse(ch, 'c', { falseStart: false, reactionMs: RESPONSE_WINDOW_MS + 1 });
  recordResponse(ch, 'd', { falseStart: false, reactionMs: NaN });
  assert.equal(allResponded(ch), true);
  const r = decideUnoChallenge(ch);
  assert.equal(r.reason, 'TARGET_FASTEST');
  assert.deepEqual(r.results.map((x) => x.falseStart), [false, true, true, true]);
});

test('decide: alvo mais rápido, oponente mais rápido, empates e sem resposta', () => {
  const mk = (resp) => {
    const ch = createUnoChallenge({ targetId: 'a', participants: ['a', 'b', 'c'], rng: () => 0.5 });
    for (const [id, ms] of Object.entries(resp)) {
      recordResponse(ch, id, ms === 'burn' ? { falseStart: true, reactionMs: null } : { falseStart: false, reactionMs: ms });
    }
    return decideUnoChallenge(ch);
  };
  let r = mk({ a: 300, b: 400, c: 500 });
  assert.deepEqual([r.outcome, r.winnerId, r.reason], ['SAFE', 'a', 'TARGET_FASTEST']);
  r = mk({ a: 500, b: 300, c: 400 });
  assert.deepEqual([r.outcome, r.winnerId, r.reason], ['PENALIZED', 'b', 'CAUGHT']);
  r = mk({ a: 300, b: 300 });
  assert.deepEqual([r.outcome, r.winnerId, r.reason], ['SAFE', 'a', 'TIE_FAVORS_TARGET']);
  r = mk({ a: 500, b: 300, c: 300 });
  assert.deepEqual([r.outcome, r.winnerId, r.reason], ['PENALIZED', 'b', 'CAUGHT']);
  r = mk({ a: 500, b: 'burn', c: 'burn' });
  assert.deepEqual([r.outcome, r.winnerId, r.reason], ['SAFE', 'a', 'TARGET_FASTEST']);
  r = mk({ b: 'burn' });
  assert.deepEqual([r.outcome, r.winnerId, r.reason], ['SAFE', null, 'NO_VALID_RESPONSE']);
});

test('jogar a penúltima carta abre desafio e bloqueia ações', () => {
  const engine = setup(3);
  const ch = openChallenge(engine);
  assert.ok(ch);
  assert.equal(ch.targetId, 'p1');
  assert.deepEqual(ch.participants, ['p1', 'p2', 'p3']);
  assert.equal(engine.state.currentPlayerId, 'p2');
  const p2 = engine.getPlayer('p2');
  const c = createNumberCard('RED', 3);
  p2.hand.push(c);
  assert.throws(() => engine.playCard('p2', c.id), /desafio UNO/);
  assert.throws(() => engine.drawCard('p2'), /desafio UNO/);
  const view = engine.createViewFor('p2');
  assert.equal(view.unoChallenge.id, ch.id);
  assert.equal(view.unoChallenge.responses, undefined);
});

test('oponente mais rápido pune o alvo com +2 e libera o jogo', () => {
  const engine = setup(3);
  const ch = openChallenge(engine);
  const before = engine.getPlayer('p1').hand.length;
  engine.submitUnoResponse('p1', ch.id, { falseStart: false, reactionMs: 500 });
  engine.submitUnoResponse('p2', ch.id, { falseStart: false, reactionMs: 300 });
  const sub = engine.submitUnoResponse('p3', ch.id, { falseStart: false, reactionMs: null });
  assert.equal(sub.allResponded, true);
  const res = engine.resolveUnoChallenge();
  assert.equal(res.outcome, 'PENALIZED');
  assert.equal(res.winnerId, 'p2');
  assert.equal(res.reason, 'CAUGHT');
  assert.equal(engine.getPlayer('p1').hand.length, before + 2);
  assert.equal(engine.unoChallenge, null);
  assert.equal(engine.state.lastUnoResult.challengeId, ch.id);
  assert.equal(engine.resolveUnoChallenge(), null); // idempotente
});

test('alvo mais rápido fica SAFE e marcado com hasCalledUno', () => {
  const engine = setup(2);
  const ch = openChallenge(engine);
  engine.submitUnoResponse('p1', ch.id, { falseStart: false, reactionMs: 250 });
  const res = engine.resolveUnoChallenge();
  assert.equal(res.outcome, 'SAFE');
  assert.equal(engine.getPlayer('p1').hand.length, 1);
  assert.equal(engine.getPlayer('p1').hasCalledUno, true);
});

test('resposta com id de desafio errado é rejeitada', () => {
  const engine = setup(2);
  openChallenge(engine);
  assert.equal(engine.submitUnoResponse('p2', 'outro', { falseStart: false, reactionMs: 300 }).accepted, false);
});

test('dívida pendente do próximo jogador permanece intacta após resolver', () => {
  const engine = setup(3);
  const p1 = engine.getPlayer('p1');
  const d2 = createCard({ type: 'DRAW_TWO', color: 'RED' });
  p1.hand = [d2, createNumberCard('RED', 5)];
  engine.playCard('p1', d2.id);
  const ch = engine.unoChallenge;
  assert.ok(ch);
  assert.equal(engine.state.pendingDraw, 2);
  engine.submitUnoResponse('p2', ch.id, { falseStart: false, reactionMs: 200 });
  const res = engine.resolveUnoChallenge();
  assert.equal(res.outcome, 'PENALIZED');
  assert.equal(engine.state.pendingDraw, 2);
  assert.equal(engine.state.pendingDrawType, 'DRAW_TWO');
  assert.equal(engine.state.currentPlayerId, 'p2');
});

test('coringa só abre desafio após escolher cor', () => {
  const engine = setup(3);
  const p1 = engine.getPlayer('p1');
  const wild = createCard({ type: 'WILD', color: null });
  p1.hand = [wild, createNumberCard('RED', 5)];
  engine.playCard('p1', wild.id);
  assert.equal(engine.unoChallenge, null);
  engine.chooseColor('p1', 'BLUE');
  assert.ok(engine.unoChallenge);
  assert.equal(engine.unoChallenge.targetId, 'p1');
});

test('zerar a mão é vitória, sem desafio', () => {
  const engine = setup(3);
  const p1 = engine.getPlayer('p1');
  const c = createNumberCard('RED', 9);
  p1.hand = [c];
  engine.playCard('p1', c.id);
  assert.equal(engine.state.status, 'FINISHED');
  assert.equal(engine.unoChallenge, null);
});

test('só um participante conectado: SAFE imediato sem desafio', () => {
  const engine = setup(3);
  engine.setConnected('p2', false);
  engine.setConnected('p3', false);
  const ch = openChallenge(engine);
  assert.equal(ch, null);
  assert.equal(engine.state.lastUnoResult.outcome, 'SAFE');
  assert.equal(engine.getPlayer('p1').hasCalledUno, true);
});

test('jogadores desconectados não participam', () => {
  const engine = setup(3);
  engine.setConnected('p3', false);
  const ch = openChallenge(engine);
  assert.deepEqual(ch.participants, ['p1', 'p2']);
});

test('alvo sair cancela o desafio e corrige o turno (B3)', () => {
  const engine = setup(3);
  openChallenge(engine); // turno em p2
  engine.removePlayer('p1');
  assert.equal(engine.unoChallenge, null);
  assert.equal(engine.state.lastUnoResult.reason, 'CANCELLED');
  assert.equal(engine.state.currentPlayerId, 'p2');
});

test('removePlayer do jogador da vez passa o turno ao próximo', () => {
  const engine = setup(3);
  engine.state.currentPlayerId = 'p2';
  engine.removePlayer('p2');
  assert.equal(engine.state.currentPlayerId, 'p3');
  engine.state.currentPlayerId = 'p3';
  engine.removePlayer('p3');
  assert.equal(engine.state.currentPlayerId, 'p1');
});

test('B1: +4 já com cor escolhida gera dívida', () => {
  const engine = setup(3);
  const p1 = engine.getPlayer('p1');
  const d4 = createCard({ type: 'DRAW_FOUR', color: null });
  p1.hand = [d4, createNumberCard('RED', 5), createNumberCard('RED', 6)];
  engine.playCard('p1', d4.id, 'GREEN');
  assert.equal(engine.state.pendingDraw, 4);
  assert.equal(engine.state.pendingDrawType, 'DRAW_FOUR');
  assert.equal(engine.state.activeColor, 'GREEN');
});

test('nova partida não herda dívida, cor pendente nem desafio', () => {
  const engine = setup(3);
  const s = engine.state;
  s.pendingDraw = 4;
  s.pendingDrawType = 'DRAW_FOUR';
  s.pendingColorChoice = 'p1';
  s.direction = -1;
  s.winnerId = 'p2';
  engine.getPlayer('p1').ready = true;
  engine.resetForNewMatch();
  assert.equal(s.status, 'WAITING');
  assert.equal(s.pendingDraw, 0);
  assert.equal(s.pendingDrawType, null);
  assert.equal(s.pendingColorChoice, null);
  assert.equal(s.direction, 1);
  assert.equal(s.winnerId, null);
  assert.equal(engine.getPlayer('p1').ready, false);
  assert.equal(engine.getPlayer('p1').hand.length, 0);

  s.pendingDraw = 2;
  s.pendingColorChoice = 'p2';
  engine.start();
  assert.equal(s.pendingDraw, 0);
  assert.equal(s.pendingColorChoice, null);
  assert.equal(s.status, 'PLAYING');
});
