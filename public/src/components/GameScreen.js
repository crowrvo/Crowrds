// public/src/components/GameScreen.js
const { ref, computed, watch, onMounted, onUnmounted } = Vue;

import { MessageType, AnimationEvent } from '../../shared/MessageProtocol.js';
import { canPlayCard } from '../../engine/CardValidator.js';
import { flyCard, pulseColor, burst, stamp, shake, banner } from '../fx/fx.js';
import CardViewComp from './CardView.js';
import { COMPACT_OPPONENTS_THRESHOLD } from '../../shared/MessageProtocol.js';
import OpponentCardComp from './OpponentCard.js';
import ColorPickerModalComp from './ColorPickerModal.js';
import CardSizeControlComp from './CardSizeControl.js';
import UnoChallengeOverlayComp from './UnoChallengeOverlay.js';

const COLOR_VARS = { RED: 'var(--red)', BLUE: 'var(--blue)', GREEN: 'var(--green)', YELLOW: 'var(--yellow)' };
const CARD_W_BASE = 68;
const CARD_H_BASE = 100;
const RESULT_HOLD_MS = 2600;

// Retângulo de tamanho de carta centrado em el (ou null).
function cardRectAt(el) {
  if (!el || !el.getBoundingClientRect) return null;
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-scale')) || 1;
  const m = window.matchMedia && window.matchMedia('(max-width: 700px)').matches ? 0.82 : 1;
  const CARD_W = CARD_W_BASE * k * m;
  const CARD_H = CARD_H_BASE * k * m;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  return { left: cx - CARD_W / 2, top: cy - CARD_H / 2, width: CARD_W, height: CARD_H };
}

export default {
  name: 'GameScreen',
  components: { CardSizeControlComp, CardViewComp, OpponentCardComp, ColorPickerModalComp, UnoChallengeOverlayComp },
  props: {
    client: { type: Object, required: true },
    myPlayerId: { type: String, required: true },
    game: { type: Object, required: true },
    unoChallenge: { type: Object, default: null },
    unoResult: { type: Object, default: null },
    fxEvent: { type: Object, default: null }
  },
  emits: ['uno-respond'],
  setup(props, { emit }) {
    const selectedIds = ref(new Set());
    const rootEl = ref(null);
    const handEl = ref(null);
    const deckEl = ref(null);
    const discardEl = ref(null);
    const heldChallenge = ref(null);

    let pendingRects = [];
    let lastPlayedCards = [];
    let lastColorPulse = 0;
    let holdTimer = 0;
    const timers = new Set();

    function later(ms, fn) {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    }

    const locked = computed(() => !!props.game.unoChallenge || !!props.unoChallenge);
    const isMyTurn = computed(() => props.game.currentPlayerId === props.myPlayerId);
    const canAct = computed(() => isMyTurn.value && !locked.value);
    const waitingColorChoice = computed(() => props.game.pendingColorChoice === props.myPlayerId);
    const colorVar = computed(() => COLOR_VARS[String(props.game.activeColor || '').toUpperCase()] || null);

    const opponents = computed(() =>
      (props.game.players || []).filter((p) => p.id !== props.myPlayerId)
    );

    const compactOpponents = computed(() => opponents.value.length > COMPACT_OPPONENTS_THRESHOLD);

    const turnLabel = computed(() => {
      if (isMyTurn.value) return 'Sua vez!';
      const current = (props.game.players || []).find((p) => p.id === props.game.currentPlayerId);
      return current ? `Vez de ${current.name}` : '...';
    });

    function isPlayable(card) {
      if (!canAct.value || waitingColorChoice.value) return false;
      const fakeState = {
        pendingDraw: props.game.pendingDraw,
        pendingDrawType: props.game.pendingDrawType,
        activeColor: props.game.activeColor
      };
      return canPlayCard(card, props.game.topCard, fakeState, props.game.rules);
    }

    function toggleSelect(card) {
      if (!canAct.value) return;
      const has = selectedIds.value.has(card.id);
      if (!has && !isPlayable(card)) return; // B9: injogável não seleciona
      const s = new Set(selectedIds.value);
      if (has) s.delete(card.id);
      else s.add(card.id);
      selectedIds.value = s;
    }

    const hasSelection = computed(() => selectedIds.value.size > 0);

    function captureRects(ids) {
      const root = handEl.value;
      pendingRects = ids.map((id) => {
        const el = root && root.querySelector(`[data-card-id="${String(id).replace(/"/g, '')}"]`);
        return el ? el.getBoundingClientRect() : null;
      });
    }

    function playSelection() {
      if (!canAct.value) return;
      const hand = new Set((props.game.myHand || []).map((c) => c.id));
      const ids = [...selectedIds.value].filter((id) => hand.has(id));
      selectedIds.value = new Set();
      if (ids.length === 0) return;

      captureRects(ids);
      if (ids.length === 1) {
        props.client.send(MessageType.PLAY_CARD, { cardId: ids[0] });
      } else {
        props.client.send(MessageType.PLAY_CHAIN, { cardIds: ids });
      }
    }

    function draw() {
      if (!canAct.value || waitingColorChoice.value) return;
      props.client.send(MessageType.DRAW_CARD);
    }

    function chooseColor(color) {
      if (locked.value) return;
      props.client.send(MessageType.CHOOSE_COLOR, { color });
    }

    // B9: remove da seleção ids que saíram da mão; limpa ao perder a vez.
    watch(
      () => (props.game.myHand || []).map((c) => c.id).join(','),
      () => {
        if (selectedIds.value.size === 0) return;
        const hand = new Set((props.game.myHand || []).map((c) => c.id));
        const next = new Set([...selectedIds.value].filter((id) => hand.has(id)));
        if (next.size !== selectedIds.value.size) selectedIds.value = next;
      }
    );
    watch(canAct, (v) => {
      if (!v && selectedIds.value.size) selectedIds.value = new Set();
    });

    // ---------- overlay do desafio UNO (mantém visível durante o resultado) ----------
    function syncOverlay() {
      if (props.unoChallenge) {
        clearTimeout(holdTimer);
        heldChallenge.value = props.unoChallenge;
        return;
      }
      const h = heldChallenge.value;
      if (!h) return;
      if (props.unoResult && props.unoResult.challengeId === h.challengeId) {
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
          heldChallenge.value = null;
        }, RESULT_HOLD_MS);
      } else {
        // sem resultado ainda: aguarda um instante antes de fechar
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
          if (!props.unoChallenge) heldChallenge.value = null;
        }, props.unoResult ? 0 : 1200);
      }
    }
    watch(() => props.unoChallenge, syncOverlay, { immediate: true });
    watch(() => props.unoResult, syncOverlay);

    function onUnoRespond(r) {
      const ch = heldChallenge.value;
      emit('uno-respond', { challengeId: ch ? ch.challengeId : undefined, ...r });
    }

    // ---------- efeitos ----------
    function elFor(playerId) {
      if (playerId === props.myPlayerId) return handEl.value;
      if (!rootEl.value) return null;
      return rootEl.value.querySelector(`[data-player-id="${String(playerId).replace(/"/g, '')}"]`);
    }

    function flyBacks(playerId, count) {
      const to = elFor(playerId);
      const from = deckEl.value;
      if (!to || !from) return;
      const n = Math.min(Math.max(count || 1, 1), 4);
      for (let i = 0; i < n; i++) {
        later(i * 120, () => flyCard(from, cardRectAt(to), null, { rotate: 0 }));
      }
    }

    // Jogador pulado = quem estaria antes do próximo na direção do jogo.
    function skippedPlayerId(p) {
      const ids = (props.game.players || []).map((x) => x.id);
      const idx = ids.indexOf(p.nextPlayerId);
      if (idx < 0 || ids.length < 2) return p.nextPlayerId;
      const dir = p.direction === -1 ? -1 : 1;
      return ids[(idx - dir + ids.length * 2) % ids.length];
    }

    function onPlayed(p) {
      const cards = p.cards || [];
      lastPlayedCards = cards;
      const to = discardEl.value;
      if (to) {
        const rects = p.playerId === props.myPlayerId ? pendingRects : [];
        pendingRects = [];
        cards.forEach((c, i) => {
          const from = rects[i] || cardRectAt(elFor(p.playerId));
          if (from) later(i * 130, () => flyCard(from, to, c));
        });
      }
      const delay = Math.max(0, cards.length - 1) * 130 + 380;
      if (cards.some((c) => c.type === 'SKIP')) {
        const target = elFor(skippedPlayerId(p));
        if (target) later(delay, () => stamp(target, '⊘'));
      }
      if (cards.some((c) => c.type === 'REVERSE') && to) {
        later(delay, () => stamp(to, '⟲'));
      }
    }

    function onDebt(p) {
      const sum = lastPlayedCards.reduce(
        (a, c) => a + (c.type === 'DRAW_TWO' ? 2 : c.type === 'DRAW_FOUR' ? 4 : 0),
        0
      );
      const text = '+' + (sum || p.pendingDraw || 2);
      later(420, () => {
        const el = (rootEl.value && rootEl.value.querySelector('.debt-indicator')) || discardEl.value;
        if (!el) return;
        burst(el, text);
        shake(el);
      });
    }

    function handleFx(ev) {
      if (!ev) return;
      const p = ev.payload || {};
      switch (ev.type) {
        case AnimationEvent.CARD_PLAYED:
        case AnimationEvent.CHAIN_PLAYED:
          onPlayed(p);
          break;
        case AnimationEvent.DEBT_STACKED:
          onDebt(p);
          break;
        case AnimationEvent.COLOR_CHOSEN:
          if (discardEl.value) {
            lastColorPulse = Date.now();
            pulseColor(discardEl.value, p.color);
          }
          break;
        case AnimationEvent.MERCY_DRAW:
        case AnimationEvent.CARD_DRAWN:
        case AnimationEvent.CARD_DRAWN_PENALTY:
          flyBacks(p.playerId, p.count || (p.cards && p.cards.length) || 1);
          break;
        default:
          break;
      }
    }

    watch(
      () => props.fxEvent && props.fxEvent.seq,
      (seq) => {
        if (seq != null) handleFx(props.fxEvent);
      },
      { flush: 'sync' }
    );

    // onda de cor quando activeColor muda sem um COLOR_CHOSEN recente
    watch(
      () => props.game.activeColor,
      (c, old) => {
        if (!c || c === old || !discardEl.value) return;
        if (Date.now() - lastColorPulse < 900) return;
        pulseColor(discardEl.value, String(c).toLowerCase());
      }
    );

    watch(isMyTurn, (v) => {
      if (v && !locked.value) banner('Sua vez!');
    });

    onMounted(() => {
      if (isMyTurn.value && !locked.value) banner('Sua vez!');
    });

    onUnmounted(() => {
      clearTimeout(holdTimer);
      timers.forEach(clearTimeout);
      timers.clear();
    });

    return {
      selectedIds,
      rootEl,
      handEl,
      deckEl,
      discardEl,
      heldChallenge,
      locked,
      canAct,
      colorVar,
      isMyTurn,
      waitingColorChoice,
      opponents,
      compactOpponents,
      turnLabel,
      isPlayable,
      toggleSelect,
      hasSelection,
      playSelection,
      draw,
      chooseColor,
      onUnoRespond
    };
  },
  template: `
    <section class="screen screen-game active" ref="rootEl">
      <div class="table">
        <CardSizeControlComp variant="popover" />
        <div class="opponents-row" :class="{ compact: compactOpponents }">
          <OpponentCardComp
            v-for="p in opponents"
            :key="p.id"
            :player="p"
            :is-active-turn="p.id === game.currentPlayerId"
            :compact="compactOpponents"
          />
        </div>

        <div class="center-area">
          <div class="direction-ring-wrap" aria-hidden="true">
            <div class="direction-ring" :class="{ reversed: game.direction === -1 }"></div>
          </div>

          <div class="deck-stack" ref="deckEl" @click="draw">
            <div class="card card-back"></div>
            <span class="badge">{{ game.deckCount }}</span>
          </div>

          <div class="discard-stack" ref="discardEl" :class="{ 'color-ring': colorVar }" :style="colorVar ? { '--active-color': colorVar } : null">
            <CardViewComp v-if="game.topCard" :card="game.topCard" />
          </div>

          <div v-if="game.pendingDraw > 0" class="debt-indicator">
            Dívida: {{ game.pendingDraw }} cartas
          </div>
          <div class="turn-indicator">{{ turnLabel }}</div>
        </div>

        <div class="hand-area" :class="{ 'turn-glow': canAct }" ref="handEl">
          <div class="hand-actions">
            <button class="btn btn-secondary" :disabled="!canAct || waitingColorChoice" @click="draw" style="width:auto">Comprar</button>
            <button v-if="hasSelection" class="btn btn-primary" :disabled="!canAct" @click="playSelection" style="width:auto">Jogar selecionadas</button>
          </div>
          <div class="hand">
            <CardViewComp
              v-for="card in game.myHand"
              :key="card.id"
              :card="card"
              :selected="selectedIds.has(card.id)"
              :disabled="!isPlayable(card) && !selectedIds.has(card.id)"
              @click="toggleSelect(card)"
            />
          </div>
        </div>
      </div>

      <ColorPickerModalComp :visible="waitingColorChoice && !locked" @choose="chooseColor" />

      <UnoChallengeOverlayComp
        v-if="heldChallenge"
        :challenge="heldChallenge"
        :my-player-id="myPlayerId"
        :players="game.players || []"
        :result="unoResult"
        @respond="onUnoRespond"
      />
    </section>
  `
};
