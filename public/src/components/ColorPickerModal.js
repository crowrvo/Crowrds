// public/src/components/ColorPickerModal.js
export default {
  name: 'ColorPickerModal',
  props: {
    visible: { type: Boolean, default: false }
  },
  emits: ['choose'],
  template: `
    <div v-if="visible" class="modal" role="dialog" aria-label="Escolha uma cor">
      <div class="modal-content modal-pop">
        <h3>Escolha uma cor</h3>
        <div class="color-choices">
          <button class="color-choice red" @click="$emit('choose', 'RED')"></button>
          <button class="color-choice blue" @click="$emit('choose', 'BLUE')"></button>
          <button class="color-choice green" @click="$emit('choose', 'GREEN')"></button>
          <button class="color-choice yellow" @click="$emit('choose', 'YELLOW')"></button>
        </div>
      </div>
    </div>
  `
};
