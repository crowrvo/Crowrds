// public/src/components/ToastList.js
export default {
  name: 'ToastList',
  props: {
    toasts: { type: Array, required: true }
  },
  template: `
    <div id="toast-container">
      <div v-for="t in toasts" :key="t.id" class="toast">{{ t.message }}</div>
    </div>
  `
};
