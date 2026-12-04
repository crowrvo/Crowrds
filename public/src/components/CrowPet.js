// public/src/components/CrowPet.js
// Corvo narrador. Arte: PNG externo (assets/crow/crow.png) com fallback para
// SVG inline original. Só observa props; não toca em lógica de jogo/host.
const { ref, shallowRef, watch, computed, onMounted, onBeforeUnmount } = Vue;

const STORE_KEY = 'crowrd-crow-hidden';
const SPEECH_MS = 2200;
const MAX_QUEUE = 3;
const IMG_IDLE = 'assets/crow/crow.png';
const IMG_TALK = 'assets/crow/crow-talk.png';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const COLORS = { RED: 'VERMELHO', BLUE: 'AZUL', GREEN: 'VERDE', YELLOW: 'AMARELO' };

const LINES = {
  welcome: [
    () => 'Crá! Bem-vindo ao Crowrd!',
    () => 'Opa, chegou carne nova no ninho.',
    () => 'Eu sou o Corvo. Eu vejo tudo. Tudo.',
    () => 'Cria uma sala aí, vamos ver quem chora.'
  ],
  join: [
    (n) => `${n} entrou. Mais uma vítima!`,
    (n) => `Crá! ${n} chegou na área.`,
    (n) => `${n} pousou no ninho.`
  ],
  leave: [
    (n) => `${n} fugiu. Amarelou!`,
    (n) => `${n} saiu. Já vai tarde.`,
    (n) => `Tchau, ${n}. Crá!`
  ],
  start: [
    () => 'Cartas na mesa. Bora!',
    () => 'Que comecem os jogos, crá!',
    () => 'Boa sorte. Vão precisar.'
  ],
  myTurn: [
    () => 'Sua vez!',
    () => 'Anda, é contigo!',
    () => 'Crá! Joga logo, tô com sono.',
    () => 'Tua vez, campeão.'
  ],
  play: [
    (n, c) => `${n} jogou ${c}.`,
    (n, c) => `${n} mandou ${c}. Ousado!`,
    (n, c) => `Olha só, ${n} e ${c}.`,
    (n, c) => `${n}: ${c}. Previsível.`
  ],
  chain: [
    (n) => `${n} soltou uma cadeia! Crá!`,
    (n) => `Cadeia do ${n}! Ninguém merece.`,
    (n) => `${n} tá empilhando carta à vera!`
  ],
  debt: [
    (n, d) => `+${d} acumulado! Quem aguenta?`,
    (n, d) => `Dívida em ${d}. Crá, que maldade!`,
    (n, d) => `${n} empilhou: já são +${d}!`,
    (n, d) => `+${d} na conta. Pagou, não levou.`
  ],
  color: [
    (n, c) => `Agora é ${c}!`,
    (n, c) => `${n} quer ${c}. Mandão.`,
    (n, c) => `Mudou pra ${c}, crá!`
  ],
  skip: [
    () => 'Pulou! Alguém ficou chupando dedo.',
    () => 'Pulou a vez. Que sofrência.',
    () => 'Crá! Foi de base.'
  ],
  reverse: [
    () => 'Inverteu! Tudo ao contrário.',
    () => 'Voltando! Crá, que confusão.',
    () => 'Sentido trocado. Tonto ainda?'
  ],
  draw: [
    (n) => `${n} comprou. Sem carta, sem glória.`,
    (n) => `${n} foi pescar.`,
    (n) => `${n} na pescaria de novo.`
  ],
  drawMany: [
    (n, k) => `${n} comprou ${k} cartas. Ai!`,
    (n, k) => `${n} pescou ${k}. Mão cheia!`,
    (n, k) => `Crá! ${n} levou ${k} cartas.`
  ],
  mercy: [
    (n) => `Misericórdia pro ${n}! Sortudo.`,
    (n) => `${n} se salvou. Corvo viu, corvo gostou.`,
    (n) => `Milagre! ${n} escapou da dívida.`
  ],
  unoTaunt: [
    () => 'UNO! Quem é mais rápido?',
    () => 'Crá! Alguém grita UNO!',
    () => 'Olho vivo! O desafio UNO vem aí.',
    () => 'Reflexo, gente! UNO!'
  ],
  unoCaught: [
    (n) => `Pego no pulo! +2 pro ${n}.`,
    (n) => `${n} dormiu no ponto! +2.`,
    (n) => `Crá! ${n} levou +2 cartas.`
  ],
  unoSafe: [
    (n) => `${n} escapou!`,
    (n) => `${n} se safou. Por hoje.`,
    (n) => `Ninguém pegou ${n}. Que sorte.`
  ],
  win: [
    (n) => `${n} venceu! Crá, parabéns!`,
    (n) => `Fim de papo: ${n} ganhou!`,
    (n) => `${n} limpou a mão. Respeito.`
  ],
  youWin: [
    () => 'Você ganhou! Eu sabia. Mentira.',
    () => 'Crá! Campeão, hein!',
    () => 'Vitória sua! Já pode se gabar.'
  ],
  poke: [
    () => 'Crá!',
    () => 'Tá olhando o quê?',
    () => 'Me dá uma semente.',
    () => 'Cuidado com as penas!',
    () => 'Eu só observo. E julgo.',
    () => 'Quer uma dica? Joga a carta certa.'
  ]
};

function say(kind, ...args) {
  return pick(LINES[kind])(...args);
}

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
    let lastDraw = null;
    let lastTurnPlayer = null;
    let lastScreen = null;
    let knownLobby = null;

    const nameOf = (id) => {
      if (id === props.myPlayerId) return 'Você';
      const p = (props.game.players || []).find((x) => x.id === id)
        || (props.lobby.players || []).find((x) => x.id === id);
      return (p && p.name) || 'Alguém';
    };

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
      timer = setTimeout(next, SPEECH_MS);
    }

    // prio: 3 = UNO/vitória, 2 = +2/+4, 1 = resto.
    function enqueue(txt, prio = 1, strong = false) {
      if (muted.value || !txt) return;
      const item = { text: txt, prio, strong: strong || prio >= 2 };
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

    function flushDraw() {
      if (!lastDraw) return;
      const d = lastDraw;
      lastDraw = null;
      clearTimeout(d.t);
      enqueue(d.count > 1 ? say('drawMany', nameOf(d.playerId), d.count) : say('draw', nameOf(d.playerId)), 1);
    }

    function onFx(fx) {
      if (!fx) return;
      const p = fx.payload || {};
      if (fx.type !== 'CARD_DRAWN') flushDraw();
      switch (fx.type) {
        case 'CARD_PLAYED': {
          const c = (p.cards || [])[0];
          const n = nameOf(p.playerId);
          if (c && c.type === 'SKIP') enqueue(say('skip'), 1, true);
          else if (c && c.type === 'REVERSE') enqueue(say('reverse'), 1, true);
          else if (c && (c.type === 'DRAW_TWO' || c.type === 'DRAW_FOUR')) { /* DEBT_STACKED narra */ }
          else enqueue(say('play', n, cardName(c)), 1);
          break;
        }
        case 'CHAIN_PLAYED':
          enqueue(say('chain', nameOf(p.playerId)), 1, true);
          break;
        case 'DEBT_STACKED':
          enqueue(say('debt', nameOf(p.playerId), p.pendingDraw), 2);
          break;
        case 'COLOR_CHOSEN':
          enqueue(say('color', nameOf(p.playerId), COLORS[p.color] || String(p.color || '').toUpperCase()), 1, true);
          break;
        case 'MERCY_DRAW':
          enqueue(say('mercy', nameOf(p.playerId)), 1, true);
          break;
        case 'CARD_DRAWN': {
          const same = lastDraw && lastDraw.playerId === p.playerId;
          if (lastDraw && !same) flushDraw();
          const count = (same && lastDraw ? lastDraw.count : 0) + (p.count || 1);
          if (lastDraw) clearTimeout(lastDraw.t);
          lastDraw = { playerId: p.playerId, count, t: setTimeout(flushDraw, 700) };
          break;
        }
        case 'UNO_CHALLENGE':
          enqueue(say('unoTaunt'), 3);
          break;
        case 'UNO_RESULT':
          enqueue(p.outcome === 'PENALIZED' ? say('unoCaught', nameOf(p.targetId)) : say('unoSafe', nameOf(p.targetId)), 3);
          break;
        case 'VICTORY':
          enqueue(p.winnerId === props.myPlayerId ? say('youWin') : say('win', nameOf(p.winnerId)), 3);
          break;
        default:
      }
    }

    watch(() => props.fxEvent && props.fxEvent.seq, () => onFx(props.fxEvent));

    watch(() => props.game.currentPlayerId, (id) => {
      if (props.screen !== 'game' || id === lastTurnPlayer) return;
      lastTurnPlayer = id;
      if (id && id === props.myPlayerId) enqueue(say('myTurn'), 1);
    });

    watch(() => props.screen, (s) => {
      if (s === lastScreen) return;
      const prev = lastScreen;
      lastScreen = s;
      if (s === 'start' && prev === null) setTimeout(() => enqueue(say('welcome'), 1, true), 600);
      if (s === 'game') { lastTurnPlayer = null; enqueue(say('start'), 1, true); }
      if (s === 'lobby') knownLobby = null;
    }, { immediate: true });

    watch(() => (props.lobby.players || []).map((p) => `${p.id}|${p.name}`).join(','), () => {
      const ids = new Map((props.lobby.players || []).map((p) => [p.id, p.name]));
      if (knownLobby && props.screen === 'lobby') {
        ids.forEach((name, id) => { if (!knownLobby.has(id) && id !== props.myPlayerId) enqueue(say('join', name), 1); });
        knownLobby.forEach((name, id) => { if (!ids.has(id)) enqueue(say('leave', name), 1); });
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

    function poke() {
      if (muted.value) return;
      doHop();
      resetSpeech();
      enqueue(say('poke'), 1);
    }

    onBeforeUnmount(() => {
      clearTimeout(timer); clearTimeout(hopTimer);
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
