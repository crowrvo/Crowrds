// public/src/components/StartScreen.js
const { ref } = Vue;

export default {
  name: 'StartScreen',
  props: {
    startError: { type: String, default: '' },
    busy: { type: Boolean, default: false },
    initialRoomCode: { type: String, default: '' }
  },
  emits: ['create', 'join'],
  setup(props, { emit }) {
    const playerName = ref('');
    const roomCode = ref(props.initialRoomCode || '');

    function create() {
      emit('create', playerName.value.trim());
    }

    function join() {
      emit('join', roomCode.value.trim().toUpperCase(), playerName.value.trim());
    }

    return { playerName, roomCode, create, join };
  },
  template: `
    <section class="screen active">
      <div class="panel">
        <h1 class="brand">Crowrd</h1>
        <p class="subtitle">Cards &amp; Corvo — multiplayer online direto entre navegadores, sem servidor.</p>

        <div class="field">
          <label for="playerName">Seu nome</label>
          <input id="playerName" v-model="playerName" type="text" maxlength="16" placeholder="Ex: Crowr" />
        </div>

        <div class="start-actions">
          <button class="btn btn-primary" :disabled="busy" @click="create">{{ busy ? 'Conectando…' : 'Criar sala (virar Host)' }}</button>

          <div class="divider">ou</div>

          <div class="field">
            <label for="roomCodeInput">Código da sala</label>
            <input
              id="roomCodeInput"
              v-model="roomCode"
              type="text"
              maxlength="6"
              placeholder="ABC123"
              style="text-transform:uppercase"
              @keyup.enter="join"
            />
          </div>
          <button class="btn btn-secondary" :disabled="busy" @click="join">Entrar na sala</button>
        </div>

        <p class="error-text">{{ startError }}</p>
      </div>
    </section>
  `
};
