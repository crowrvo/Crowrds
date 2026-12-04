// public/src/components/OpponentCard.js
import CardViewComp from './CardView.js';

export default {
  name: 'OpponentCard',
  components: { CardViewComp },
  props: {
    player: { type: Object, required: true },
    isActiveTurn: { type: Boolean, default: false }
  },
  template: `
    <div class="opponent" :data-player-id="player.id" :class="{ 'active-turn': isActiveTurn, offline: !player.connected }">
      <div class="name">{{ player.isHost ? '👑 ' : '' }}{{ player.name }}</div>
      <div class="hidden-cards">
        <CardViewComp
          v-for="n in Math.min(player.cardCount, 7)"
          :key="n"
          :face-up="false"
          :small="true"
        />
      </div>
      <div v-if="player.cardCount === 1 && player.hasCalledUno" class="uno-flag">UNO!</div>
      <div v-if="!player.connected" class="uno-flag">desconectado</div>
    </div>
  `
};
