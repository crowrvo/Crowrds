// public/src/components/CrowPet.js
// Corvo narrador (e zoador). Arte: PNG externo (assets/crow/crow.png) com
// fallback para SVG inline. Só observa props; falas em ../crow/lines.js.
import { pick } from '../crow/lines.js';

const { ref, shallowRef, watch, computed, onMounted, onBeforeUnmount } = Vue;

const STORE_KEY = 'crowrd-crow-hidden';
// Tempo do balão: base + tempo de leitura proporcional ao tamanho da fala.
const SPEECH_BASE_MS = 3200;
const SPEECH_PER_CHAR_MS = 45;
const SPEECH_MAX_MS = 6500;
const speechMs = (txt) => Math.min(SPEECH_MAX_MS, SPEECH_BASE_MS + String(txt || '').length * SPEECH_PER_CHAR_MS);
const MAX_QUEUE = 3;
const IMG_IDLE = 'assets/crow/crow.png';
const IMG_TALK = 'assets/crow/crow-talk.png';
const SITUATION_GAP_MS = 6000; // anti-spam das zoeiras de situação
const IDLE_FIRST_MS = 12000;
const IDLE_STEPS_MS = [12000, 13000, 15000]; // cutucadas em 12s, 25s, 40s
const IDLE_LOOP_MS = 20000;
const SLOW_REACTION_MS = 600;
const FAST_REACTION_MS = 250;
const MANY_CARDS = 10;
const DRAW_STREAK_AT = 3;

// Prioridades: UNO/vitória > carta especial > demora > situação > genérico.
const PRIO = { generic: 1, situation: 2, idle: 3, special: 4, uno: 5 };

const COLORS = { RED: 'VERMELHO', BLUE: 'AZUL', GREEN: 'VERDE', YELLOW: 'AMARELO' };
const DRAW_TYPES = ['DRAW_TWO', 'DRAW_FOUR'];

export default {
  name: 'CrowPet',
  props: {
    screen: { type: String, default: 'start' },
    game: { type: Object, default: () => ({}) },
    lobby: { type: Object, default: () => ({}) },
    myPlayerId: { type: String, default: null },
    fxEvent: { type: Object, default: null }
  },
  setup(props) {
    let hidden = false;
    try { hidden = localStorage.getItem(STORE_KEY) === '1'; } catch (e) { /* sem storage */ }
    const muted = ref(hidden);
    const text = ref('');
    const speaking = ref(false);
    const hop = ref(false);
    const anchor = shallowRef(null); // elemento onde o corvo pousa (borda superior)
    const imgFailed = ref(false); // crow.png falhou -> SVG inline
    const talkFailed = ref(false); // crow-talk.png falhou -> usa crow.png

    let queue = [];
    let current = null;
    let timer = null;
    let hopTimer = null;
    let idleTimer = null;
    let idleStage = 0;
    let lastDraw = null;
    let lastTurnPlayer = null;
    let lastScreen = null;
    let knownLobby = null;
    let lastSituationAt = 0;
    let debtTotal = 0; // dívida +2/+4 acumulada (rastreada pelos eventos)
    let localChallenge = false;
    let prevCounts = null;
    const drawStreak = {}; // playerId -> compras seguidas

    const nameOf = (id) => {
      if (id === props.myPlayerId) return 'Você';
      const p = (props.game.players || []).find((x) => x.id === id)
        || (props.lobby.players || []).find((x) => x.id === id);
      return (p && p.name) || 'Alguém';
    };
    // Versão para meio de frase ("você" minúsculo).
    const midName = (id) => (id === props.myPlayerId ? 'você' : nameOf(id));

    function cardName(c) {
      if (!c) return 'uma carta';
      const col = c.color ? (COLORS[c.color] || c.color).toLowerCase() : '';
      switch (c.type) {
        case 'NUMBER': return `${c.number}${col ? ' ' + col : ''}`;
        case 'SKIP': return 'um Pular';
        case 'REVERSE': return 'um Inverter';
        case 'DRAW_TWO': return 'um +2';
        case 'WILD': return 'um Coringa';
        case 'DRAW_FOUR': return 'um +4';
        default: return 'uma carta';
      }
    }

    // Quem fica sem jogar num Pular: o vizinho do jogador na direção atual.
    function skipVictim(p) {
      const players = props.game.players || [];
      const i = players.findIndex((x) => x.id === p.playerId);
      if (i < 0 || !players.length) return p.nextPlayerId;
      const dir = p.direction === -1 ? -1 : 1;
      return players[(i + dir + players.length) % players.length].id;
    }

    function doHop() {
      hop.value = true;
      clearTimeout(hopTimer);
      hopTimer = setTimeout(() => { hop.value = false; }, 600);
    }

    function next() {
      clearTimeout(timer);
      current = queue.shift() || null;
      if (!current) {
        speaking.value = false;
        text.value = '';
        return;
      }
      text.value = current.text;
      speaking.value = true;
      if (current.strong) doHop();
      timer = setTimeout(next, speechMs(current.text));
    }

    function enqueue(txt, prio = PRIO.generic, strong = false) {
      if (muted.value || !txt) return;
      const item = { text: txt, prio, strong: strong || prio >= PRIO.special };
      if (current && prio > current.prio) {
        queue = queue.filter((q) => q.prio >= prio);
        queue.unshift(item);
        next();
        return;
      }
      queue.push(item);
      queue.sort((a, b) => b.prio - a.prio);
      while (queue.length > MAX_QUEUE) {
        let idx = -1;
        let low = Infinity;
        queue.forEach((q, i) => { if (q.prio <= low) { low = q.prio; idx = i; } });
        queue.splice(idx, 1);
      }
      if (!current) next();
    }

    // Zoeira de situação: no máximo 1 a cada SITUATION_GAP_MS.
    function situation(txt) {
      const now = Date.now();
      if (!txt || now - lastSituationAt < SITUATION_GAP_MS) return;
      lastSituationAt = now;
      enqueue(txt, PRIO.situation);
    }

    // ---- demora para jogar ----
    function idleActive() {
      return props.screen === 'game' && !!props.game.currentPlayerId
        && !props.game.winnerId && !props.game.unoChallenge && !localChallenge;
    }

    function stopIdle() { clearTimeout(idleTimer); idleTimer = null; }

    function scheduleIdle(ms) {
      stopIdle();
      idleTimer = setTimeout(onIdle, ms);
    }

    function resetIdle() {
      idleStage = 0;
      if (idleActive()) scheduleIdle(IDLE_FIRST_MS);
      else stopIdle();
    }

    function onIdle() {
      idleTimer = null;
      if (!idleActive()) return;
      idleStage += 1;
      const g = props.game;
      let line;
      if (g.pendingColorChoice) {
        const id = g.pendingColorChoice;
        line = id === props.myPlayerId ? pick('colorIdleMe') : pick('colorIdle', { nome: nameOf(id) });
      } else {
        const id = g.currentPlayerId;
        const key = (id === props.myPlayerId ? 'idleMe' : 'idle') + (idleStage >= 4 ? 'Loop' : idleStage);
        line = pick(key, { nome: nameOf(id) });
      }
      enqueue(line, PRIO.idle);
      scheduleIdle(IDLE_STEPS_MS[idleStage] ?? IDLE_LOOP_MS);
    }

    function flushDraw() {
      if (!lastDraw) return;
      const d = lastDraw;
      lastDraw = null;
      clearTimeout(d.t);
      const vars = { nome: nameOf(d.playerId), n: d.count };
      if (d.count >= 4) enqueue(pick('debtTaken', vars), PRIO.special, true);
      else if (d.count > 1) enqueue(pick('drawMany', vars), PRIO.generic);
      else enqueue(pick('draw', vars), PRIO.generic);
    }

    function onPlayed(p, isChain) {
      const cards = p.cards || [];
      const c = cards[0];
      const nome = nameOf(p.playerId);
      drawStreak[p.playerId] = 0;
      if (isChain) {
        enqueue(pick('chain', { nome, n: cards.length }), PRIO.special, true);
        return;
      }
      if (!c) return;
      if (c.type === 'SKIP') {
        enqueue(pick('skip', { nome, vitima: midName(skipVictim(p)) }), PRIO.special, true);
      } else if (c.type === 'REVERSE') {
        enqueue(pick('reverse', { nome, vitima: midName(p.nextPlayerId) }), PRIO.special, true);
      } else if (DRAW_TYPES.includes(c.type)) {
        // Se já havia dívida, DEBT_STACKED narra a escalada.
        if (debtTotal === 0) {
          enqueue(pick(c.type === 'DRAW_FOUR' ? 'drawFour' : 'drawTwo', { nome, vitima: midName(p.nextPlayerId) }), PRIO.special, true);
        }
      } else if (c.type === 'WILD') {
        enqueue(pick('wild', { nome }), PRIO.special, true);
      } else {
        enqueue(pick('play', { nome, carta: cardName(c) }), PRIO.generic);
      }
    }

    function onUnoResult(p) {
      const nome = nameOf(p.targetId);
      enqueue(p.outcome === 'PENALIZED' ? pick('unoCaught', { nome }) : pick('unoSafe', { nome }), PRIO.uno);
      const results = p.results || [];
      const fs = results.find((r) => r.falseStart);
      if (fs) {
        enqueue(pick('unoFalseStart', { nome: nameOf(fs.playerId) }), PRIO.uno);
        return;
      }
      const valid = results.filter((r) => typeof r.reactionMs === 'number');
      if (!valid.length) return;
      const best = valid.reduce((a, b) => (b.reactionMs < a.reactionMs ? b : a));
      const vars = { nome: nameOf(best.playerId), n: Math.round(best.reactionMs) };
      if (best.reactionMs > SLOW_REACTION_MS) enqueue(pick('unoSlow', vars), PRIO.uno);
      else if (best.reactionMs < FAST_REACTION_MS) enqueue(pick('unoFast', vars), PRIO.uno);
    }

    function onVictory(p) {
      const losers = (props.game.players || []).filter((x) => x.id !== p.winnerId);
      const worst = losers.reduce((a, b) => (!a || (b.cardCount || 0) > (a.cardCount || 0) ? b : a), null);
      const vitima = worst ? midName(worst.id) : 'o resto';
      enqueue(p.winnerId === props.myPlayerId
        ? pick('youWin', { vitima })
        : pick('win', { nome: nameOf(p.winnerId), vitima }), PRIO.uno);
    }

    function onFx(fx) {
      if (!fx) return;
      const p = fx.payload || {};
      if (fx.type !== 'CARD_DRAWN') flushDraw();
      // Qualquer jogada/compra reinicia a contagem de demora.
      if (['CARD_PLAYED', 'CHAIN_PLAYED', 'COLOR_CHOSEN', 'MERCY_DRAW', 'CARD_DRAWN'].includes(fx.type)) resetIdle();
      switch (fx.type) {
        case 'CARD_PLAYED':
          onPlayed(p, false);
          break;
        case 'CHAIN_PLAYED':
          onPlayed(p, true);
          break;
        case 'DEBT_STACKED': {
          const total = p.pendingDraw || 0;
          const stacked = debtTotal > 0;
          debtTotal = total;
          if (!stacked) break; // 1ª carta da dívida: narrada em CARD_PLAYED
          const key = total >= 8 ? 'debt8' : total >= 6 ? 'debt6' : 'debt4';
          enqueue(pick(key, { nome: nameOf(p.playerId), n: total }), PRIO.special, true);
          break;
        }
        case 'COLOR_CHOSEN':
          enqueue(pick('color', { nome: nameOf(p.playerId), cor: COLORS[p.color] || String(p.color || '').toUpperCase() }), PRIO.special, true);
          break;
        case 'MERCY_DRAW':
          debtTotal = 0;
          enqueue(pick('mercy', { nome: nameOf(p.playerId) }), PRIO.generic, true);
          break;
        case 'CARD_DRAWN': {
          const same = lastDraw && lastDraw.playerId === p.playerId;
          if (lastDraw && !same) flushDraw();
          const added = p.count || 1;
          const count = (same && lastDraw ? lastDraw.count : 0) + added;
          if (lastDraw) clearTimeout(lastDraw.t);
          lastDraw = { playerId: p.playerId, count, t: setTimeout(flushDraw, 700) };
          if (added > 1) {
            debtTotal = 0; // pagou a dívida
          } else {
            const s = (drawStreak[p.playerId] || 0) + 1;
            drawStreak[p.playerId] = s;
            if (s >= DRAW_STREAK_AT && (s - DRAW_STREAK_AT) % 2 === 0) {
              situation(pick('drawStreak', { nome: nameOf(p.playerId), n: s }));
            }
          }
          break;
        }
        case 'UNO_CHALLENGE':
          localChallenge = true;
          stopIdle();
          enqueue(pick('unoTaunt'), PRIO.uno);
          break;
        case 'UNO_RESULT':
          localChallenge = false;
          onUnoResult(p);
          resetIdle();
          break;
        case 'VICTORY':
          stopIdle();
          onVictory(p);
          break;
        default:
      }
    }

    watch(() => props.fxEvent && props.fxEvent.seq, () => onFx(props.fxEvent));

    watch(() => props.game.currentPlayerId, (id) => {
      if (props.screen !== 'game') return;
      resetIdle();
      if (id === lastTurnPlayer) return;
      lastTurnPlayer = id;
      if (id && id === props.myPlayerId) {
        const good = (props.game.myHand || []).some((c) => c.type !== 'NUMBER');
        enqueue(pick(good && Math.random() < 0.5 ? 'myTurnGood' : 'myTurn'), PRIO.generic);
      }
    });

    watch(() => !!props.game.unoChallenge, () => resetIdle());
    watch(() => props.game.pendingColorChoice, () => resetIdle());

    // Situação das mãos: muitas cartas / chegando a 2.
    watch(() => (props.game.players || []).map((p) => `${p.id}:${p.cardCount}`).join(','), () => {
      const players = props.game.players || [];
      const counts = {};
      players.forEach((p) => { counts[p.id] = p.cardCount; });
      const before = prevCounts;
      prevCounts = counts;
      if (!before || props.screen !== 'game') return;
      players.forEach((p) => {
        const prev = before[p.id];
        if (prev === undefined) return;
        if (p.cardCount >= MANY_CARDS && prev < MANY_CARDS) {
          situation(pick('manyCards', { nome: nameOf(p.id), n: p.cardCount }));
        } else if (p.cardCount === 2 && prev > 2) {
          situation(pick('twoCards', { nome: nameOf(p.id) }));
        }
      });
    });

    watch(() => props.screen, (s) => {
      if (s === lastScreen) return;
      const prev = lastScreen;
      lastScreen = s;
      if (s === 'start' && prev === null) setTimeout(() => enqueue(pick('welcome'), PRIO.generic, true), 600);
      if (s === 'game') {
        lastTurnPlayer = null;
        debtTotal = 0;
        prevCounts = null;
        Object.keys(drawStreak).forEach((k) => delete drawStreak[k]);
        enqueue(pick('start'), PRIO.generic, true);
      }
      if (s === 'lobby') knownLobby = null;
      resetIdle(); // pausa fora de 'game', reinicia ao entrar
    }, { immediate: true });

    watch(() => (props.lobby.players || []).map((p) => `${p.id}|${p.name}`).join(','), () => {
      const ids = new Map((props.lobby.players || []).map((p) => [p.id, p.name]));
      if (knownLobby && props.screen === 'lobby') {
        ids.forEach((name, id) => { if (!knownLobby.has(id) && id !== props.myPlayerId) enqueue(pick('join', { nome: name }), PRIO.generic); });
        knownLobby.forEach((name, id) => { if (!ids.has(id)) enqueue(pick('leave', { nome: name }), PRIO.generic); });
      }
      knownLobby = ids;
    });

    function resetSpeech() {
      queue = [];
      clearTimeout(timer);
      current = null;
      speaking.value = false;
      text.value = '';
    }

    function toggle() {
      muted.value = !muted.value;
      try { localStorage.setItem(STORE_KEY, muted.value ? '1' : '0'); } catch (e) { /* ignora */ }
      resetSpeech();
    }

    // Clique: frase aleatória; no jogo, às vezes zoa quem lidera / quem perde.
    function poke() {
      if (muted.value) return;
      doHop();
      resetSpeech();
      const players = props.screen === 'game' ? (props.game.players || []).filter((p) => typeof p.cardCount === 'number') : [];
      if (players.length > 1 && Math.random() < 0.5) {
        const sorted = [...players].sort((a, b) => a.cardCount - b.cardCount);
        const leader = Math.random() < 0.5;
        const p = leader ? sorted[0] : sorted[sorted.length - 1];
        enqueue(pick(leader ? 'pokeLeader' : 'pokeLoser', { nome: nameOf(p.id), n: p.cardCount }), PRIO.generic);
        return;
      }
      enqueue(pick('poke'), PRIO.generic);
    }

    onBeforeUnmount(() => {
      clearTimeout(timer); clearTimeout(hopTimer); stopIdle();
      if (lastDraw) clearTimeout(lastDraw.t);
    });

    const cls = computed(() => ({
      'is-speaking': speaking.value,
      'is-hop': hop.value,
      [`crow-screen-${props.screen}`]: true
    }));
    const talkShown = computed(() => speaking.value && !talkFailed.value);

    // Pouso: game -> borda superior da mao; demais telas -> borda do painel.
    const findAnchor = () => document.querySelector(props.screen === 'game' ? '.hand-area' : '.screen .panel');
    onMounted(() => { anchor.value = findAnchor(); });
    watch(() => props.screen, () => { anchor.value = null; }, { flush: 'pre' });
    watch(() => props.screen, () => { anchor.value = findAnchor(); }, { flush: 'post' });

    return { muted, text, speaking, cls, imgFailed, talkFailed, talkShown, anchor, IMG_IDLE, IMG_TALK, toggle, poke };
  },
  template: `
    <Teleport v-if="anchor" :to="anchor">
    <aside class="crow-pet" :class="cls" aria-label="Corvo narrador">
      <button v-if="muted" class="crow-toggle crow-toggle-solo" type="button"
              title="Mostrar o Corvo" aria-label="Mostrar o Corvo" @click="toggle">🐦‍⬛</button>
      <template v-else>
        <div class="crow-bubble" :class="{ show: speaking }" aria-live="polite" role="status">{{ text }}</div>
        <button class="crow-body" type="button" aria-label="Corvo narrador (clique para uma frase)" @click="poke">
          <span class="crow-art">
            <template v-if="!imgFailed">
              <img class="crow-img crow-img-idle" :class="{ off: talkShown }" :src="IMG_IDLE" alt="" draggable="false" @error="imgFailed = true" />
              <img v-if="!talkFailed" class="crow-img crow-img-talk" :class="{ on: talkShown }" :src="IMG_TALK" alt="" draggable="false" @error="talkFailed = true" />
            </template>
            <svg v-else viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true">
              <path d="M78 92 L108 112 L92 84 Z" fill="#232338"/>
              <ellipse cx="58" cy="76" rx="32" ry="28" fill="#2d2d4a"/>
              <ellipse cx="54" cy="86" rx="18" ry="15" fill="#3d3d63"/>
              <path d="M62 66 Q92 66 96 94 Q70 96 56 80 Z" fill="#1c1c30"/>
              <path d="M70 76 Q84 78 90 90" stroke="#4a4a78" stroke-width="2" fill="none" stroke-linecap="round"/>
              <path d="M48 102 L48 112 M44 112 H54 M66 102 L66 112 M62 112 H72" stroke="#f5b82e" stroke-width="3" stroke-linecap="round" fill="none"/>
              <circle cx="46" cy="42" r="26" fill="#2d2d4a"/>
              <path d="M34 20 Q40 8 48 18 Q52 6 58 20 Z" fill="#232338"/>
              <path d="M20 42 L2 50 L22 56 Z" fill="#ffc933"/>
              <path d="M20 42 L5 49 L21 50 Z" fill="#ffe27a"/>
              <circle cx="34" cy="56" r="5" fill="#ff7b9c" opacity="0.5"/>
              <circle cx="36" cy="38" r="9" fill="#fff"/>
              <circle cx="34" cy="39" r="5" fill="#16162a"/>
              <circle cx="32" cy="36.5" r="2" fill="#fff"/>
              <circle cx="36.5" cy="41.5" r="1" fill="#7cf3ff"/>
              <path d="M28 27 Q36 23 44 29" stroke="#16162a" stroke-width="2.5" fill="none" stroke-linecap="round"/>
            </svg>
          </span>
        </button>
        <button class="crow-toggle" type="button" title="Silenciar o Corvo" aria-label="Silenciar o Corvo" @click="toggle">×</button>
      </template>
    </aside>
    </Teleport>
  `
};
