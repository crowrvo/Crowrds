// public/src/components/CardView.js
import { cardColorClass, cardLabel } from '../cardHelpers.js';

export default {
  name: 'CardView',
  props: {
    card: { type: Object, default: null },
    faceUp: { type: Boolean, default: true },
    selected: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    small: { type: Boolean, default: false }
  },
  emits: ['click'],
  setup(props) {
    return { cardColorClass, cardLabel };
  },
  template: `
    <div
      v-if="!faceUp"
      class="card card-back"
      :class="{ small }"
    ></div>
    <div
      v-else
      class="card"
      :class="[cardColorClass(card), { selected, disabled, small }]"
      :data-card-id="card ? card.id : null"
      @click="$emit('click')"
    >
      <span class="corner">{{ cardLabel(card) }}</span>
      <span>{{ cardLabel(card) }}</span>
    </div>
  `
};
