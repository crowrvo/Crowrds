// public/src/components/UnoChallengeOverlay.js
// Desafio UNO: espera -> alvo -> enviado|queimou -> resultado.
export default {
  name: 'UnoChallengeOverlay',
  props: {
    challenge: { type: Object, required: true },
    myPlayerId: { type: String, default: null },
    players: { type: Array, default: () => [] },
    result: { type: Object, default: null }
  },
  emits: ['respond'],
  data() {
    return { phase: 'waiting', myMs: null };
  },
  computed: {
    isParticipant() {
      return !!this.myPlayerId && (this.challenge.participants || []).includes(this.myPlayerId);
    },
    isTarget() {
      return this.challenge.targetId === this.myPlayerId;
    },
    targetName() {
      return this.nameOf(this.challenge.targetId);
    },
    showResult() {
      return !!this.result && this.result.challengeId === this.challenge.challengeId;
    },
    targetStyle() {
      const p = this.challenge.position || { x: 0.5, y: 0.5 };
      const m = 56; // metade do alvo (40px) + margem
      const x = Math.min(0.9, Math.max(0.1, Number(p.x) || 0.5));
      const y = Math.min(0.9, Math.max(0.1, Number(p.y) || 0.5));
      return {
        left: `clamp(${m}px, ${x * 100}%, calc(100% - ${m}px))`,
        top: `clamp(${m}px, ${y * 100}%, calc(100% - ${m}px))`
      };
    },
    rows() {
      if (!this.result) return [];
      return (this.result.results || []).map(r => ({
        id: r.playerId,
        name: this.nameOf(r.playerId),
        isTarget: r.playerId === this.result.targetId,
        isWinner: r.playerId === this.result.winnerId,
        text: r.falseStart ? 'Queimou a largada' : (r.reactionMs == null ? 'Sem resposta' : `${Math.round(r.reactionMs)} ms`)
      }));
    },
    headline() {
      if (!this.result) return '';
      const me = this.result.targetId === this.myPlayerId;
      if (me) return this.result.outcome === 'PENALIZED' ? 'Você foi pego! +2 cartas' : 'Você está seguro!';
      const t = this.targetName;
      return this.result.outcome === 'PENALIZED' ? `${t} foi pego! +2 cartas` : `${t} está seguro!`;
    },
    subline() {
      if (!this.result) return '';
      const w = this.result.winnerId ? this.nameOf(this.result.winnerId) : null;
      switch (this.result.reason) {
        case 'TARGET_FASTEST': return `${w} foi o mais rápido`;
        case 'CAUGHT': return `${w} foi mais rápido que o alvo`;
        case 'TIE_FAVORS_TARGET': return 'Empate: vale para o alvo';
        case 'NO_VALID_RESPONSE': return 'Ninguém respondeu a tempo';
        case 'CANCELLED': return 'Desafio cancelado';
        default: return '';
      }
    }
  },
  watch: {
    'challenge.challengeId'() { this.start(); },
    showResult(v) { if (v) { this.clearTimers(); this.phase = 'result'; } }
  },
  created() {
    this._timers = [];
    this._raf = 0;
    this._shownAt = null;
    this._responded = false;
  },
  mounted() { this.start(); },
  beforeUnmount() { this.clearTimers(); },
  methods: {
    nameOf(id) {
      const p = this.players.find(x => x.id === id);
      return p ? p.name : 'Jogador';
    },
    clearTimers() {
      this._timers.forEach(clearTimeout);
      this._timers = [];
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = 0;
    },
    start() {
      this.clearTimers();
      this._responded = false;
      this._shownAt = null;
      this.myMs = null;
      if (this.showResult) { this.phase = 'result'; return; }
      this.phase = 'waiting';
      if (!this.isParticipant) return; // só assiste
      const id = this.challenge.challengeId;
      this._timers.push(setTimeout(() => this.showTarget(id), this.challenge.delayMs));
    },
    showTarget(id) {
      if (id !== this.challenge.challengeId || this._responded || this.phase === 'result') return;
      this.phase = 'target';
      // rAF duplo: o alvo já foi pintado quando shownAt é registrado
      this._raf = requestAnimationFrame(() => {
        this._raf = requestAnimationFrame(() => {
          this._raf = 0;
          this._shownAt = performance.now();
          this._timers.push(setTimeout(() => {
            this.respond(false, null, 'sent');
          }, this.challenge.windowMs));
        });
      });
    },
    respond(falseStart, reactionMs, nextPhase) {
      if (this._responded) return;
      this._responded = true;
      this.clearTimers();
      if (this.phase !== 'result') this.phase = nextPhase;
      this.myMs = reactionMs;
      this.$emit('respond', { challengeId: this.challenge.challengeId, falseStart, reactionMs });
    },
    onAreaDown() {
      // toque fora do alvo (ou antes dele existir) = queimada
      if (!this.isParticipant || this._responded || this.phase === 'result') return;
      if (this.phase === 'waiting' || this.phase === 'target') this.respond(true, null, 'burned');
    },
    onTargetDown(e) {
      e.stopPropagation();
      if (!this.isParticipant || this._responded || this.phase !== 'target') return;
      if (this._shownAt == null) { this.respond(true, null, 'burned'); return; } // ainda não pintado
      const ms = Math.max(0, Math.round(performance.now() - this._shownAt));
      this.respond(false, ms, 'sent');
    }
  },
  template: `
    <div class="uno-ch" :class="'phase-' + phase" role="alertdialog" aria-live="assertive" @pointerdown="onAreaDown">
      <template v-if="phase === 'result'">
        <div class="uno-ch-card" :class="result && result.outcome === 'PENALIZED' ? 'caught' : 'safe'">
          <h2>{{ headline }}</h2>
          <p class="uno-ch-sub" v-if="subline">{{ subline }}</p>
          <ul class="uno-ch-rows">
            <li v-for="r in rows" :key="r.id" :class="{ winner: r.isWinner }">
              <span class="n">{{ r.name }}<em v-if="r.isTarget"> (UNO)</em></span>
              <span class="t">{{ r.text }}</span>
              <span class="w" v-if="r.isWinner">★</span>
            </li>
          </ul>
        </div>
      </template>
      <template v-else-if="!isParticipant">
        <div class="uno-ch-msg">
          <div class="uno-ch-title">Desafio UNO!</div>
          <p>{{ targetName }} está com 1 carta. Assistindo…</p>
        </div>
      </template>
      <template v-else-if="phase === 'waiting'">
        <div class="uno-ch-msg">
          <div class="uno-ch-title">{{ isTarget ? 'Você está com UNO!' : 'Desafio UNO!' }}</div>
          <p>Aguarde…</p>
          <small>Não toque antes de o botão aparecer</small>
        </div>
      </template>
      <template v-else-if="phase === 'target'">
        <button type="button" class="uno-ch-target" :style="targetStyle" @pointerdown="onTargetDown">UNO!</button>
      </template>
      <template v-else-if="phase === 'sent'">
        <div class="uno-ch-msg">
          <div class="uno-ch-title ok">Enviado!</div>
          <p v-if="myMs !== null">{{ myMs }} ms — aguardando os outros…</p>
          <p v-else>Tempo esgotado — aguardando os outros…</p>
        </div>
      </template>
      <template v-else>
        <div class="uno-ch-msg">
          <div class="uno-ch-title bad">Queimou a largada!</div>
          <p>Aguardando o resultado…</p>
        </div>
      </template>
    </div>
  `
};
