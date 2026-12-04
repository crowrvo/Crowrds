// public/src/components/VictoryScreen.js
const { computed, ref, onMounted, onUnmounted } = Vue;

import { MessageType } from '../../shared/MessageProtocol.js';
import { confetti } from '../fx/fx.js';

export default {
  name: 'VictoryScreen',
  props: {
    client: { type: Object, required: true },
    myPlayerId: { type: String, required: true },
    isHost: { type: Boolean, required: true },
    game: { type: Object, required: true }
  },
  emits: ['back-to-start'],
  setup(props, { emit }) {
    const won = computed(() => props.game.winnerId === props.myPlayerId);
    const title = computed(() => (won.value ? '🎉 Você venceu!' : '😞 Fim de jogo'));
    const message = computed(() =>
      won.value
        ? 'Parabéns, você ficou sem cartas primeiro!'
        : 'Outro jogador ficou sem cartas primeiro.'
    );

    function newMatch() {
      props.client.send(MessageType.REQUEST_NEW_MATCH);
    }

    const rootEl = ref(null);
    let stopConfetti = () => {};
    onMounted(() => {
      stopConfetti = confetti(rootEl.value, { durationMs: won.value ? 6000 : 2500 });
    });
    onUnmounted(() => stopConfetti());

    return { won, title, message, newMatch, rootEl };
  },
  template: `
    <section class="screen active screen-victory" ref="rootEl">
      <div class="panel">
        <h2>{{ title }}</h2>
        <p>{{ message }}</p>
        <div class="lobby-actions">
          <button v-if="isHost" class="btn btn-primary" @click="newMatch">Nova partida</button>
          <button class="btn btn-secondary" @click="$emit('back-to-start')">Voltar ao início</button>
        </div>
      </div>
    </section>
  `
};
