// public/src/components/CardSizeControl.js
// Preferência local (não vai pela rede) de tamanho das cartas.
const { ref, onMounted, onUnmounted, nextTick } = Vue;

const STORAGE_KEY = 'crowrd-card-scale';
export const CARD_SCALES = [
  { value: 1, label: 'Normal' },
  { value: 1.25, label: 'Grande' },
  { value: 1.5, label: 'Enorme' }
];

function valid(v) {
  return CARD_SCALES.some((s) => s.value === v) ? v : 1;
}

function load() {
  try {
    return valid(parseFloat(localStorage.getItem(STORAGE_KEY)));
  } catch (e) {
    return 1;
  }
}

// Estado compartilhado entre todas as instâncias do controle.
const scale = ref(1);

function apply(v) {
  document.documentElement.style.setProperty('--card-scale', String(v));
}

export function initCardScale() {
  scale.value = load();
  apply(scale.value);
}

export function setCardScale(v) {
  v = valid(v);
  scale.value = v;
  apply(v);
  try {
    localStorage.setItem(STORAGE_KEY, String(v));
  } catch (e) {
    /* storage indisponível: mantém só em memória */
  }
}

export default {
  name: 'CardSizeControl',
  props: { variant: { type: String, default: 'inline' } },
  setup() {
    const open = ref(false);
    const root = ref(null);
    const btn = ref(null);
    const group = ref(null);

    function focusChecked() {
      const el = group.value && group.value.querySelector('[aria-checked="true"]');
      if (el) el.focus();
    }
    function toggle() {
      open.value = !open.value;
      if (open.value) nextTick(focusChecked);
    }
    function close(refocus) {
      open.value = false;
      if (refocus && btn.value) btn.value.focus();
    }
    function choose(v) {
      setCardScale(v);
    }
    function onKey(e) {
      const i = CARD_SCALES.findIndex((s) => s.value === scale.value);
      let n;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % CARD_SCALES.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i + CARD_SCALES.length - 1) % CARD_SCALES.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = CARD_SCALES.length - 1;
      else return;
      e.preventDefault();
      choose(CARD_SCALES[n].value);
      nextTick(focusChecked);
    }
    function onDocKey(e) {
      if (open.value && e.key === 'Escape') close(true);
    }
    function onDocClick(e) {
      if (open.value && root.value && !root.value.contains(e.target)) close(false);
    }
    onMounted(() => {
      document.addEventListener('keydown', onDocKey);
      document.addEventListener('pointerdown', onDocClick);
    });
    onUnmounted(() => {
      document.removeEventListener('keydown', onDocKey);
      document.removeEventListener('pointerdown', onDocClick);
    });

    return { scale, open, root, btn, group, scales: CARD_SCALES, toggle, choose, onKey };
  },
  template: `
    <div ref="root" class="card-size" :class="'card-size--' + variant">
      <button
        v-if="variant === 'popover'"
        ref="btn"
        type="button"
        class="card-size-toggle"
        aria-haspopup="true"
        :aria-expanded="open ? 'true' : 'false'"
        aria-label="Tamanho das cartas"
        title="Tamanho das cartas"
        @click="toggle"
      ><span aria-hidden="true">🪶</span> Cartas</button>
      <div
        v-if="variant === 'inline' || open"
        ref="group"
        class="card-size-group"
        :class="{ 'card-size-pop': variant === 'popover' }"
        role="radiogroup"
        aria-label="Tamanho das cartas"
        @keydown="onKey"
      >
        <button
          v-for="s in scales"
          :key="s.value"
          type="button"
          role="radio"
          class="card-size-opt"
          :aria-checked="scale === s.value ? 'true' : 'false'"
          :tabindex="scale === s.value ? 0 : -1"
          @click="choose(s.value)"
        >{{ s.label }}</button>
      </div>
    </div>
  `
};
