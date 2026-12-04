// public/src/components/LobbyScreen.js
const { ref, reactive, computed, watch } = Vue;

import CardSizeControlComp from './CardSizeControl.js';
import { MessageType, MAX_PLAYERS } from '../../shared/MessageProtocol.js';

export default {
  name: 'LobbyScreen',
  components: { CardSizeControlComp },
  props: {
    client: { type: Object, required: true },
    isHost: { type: Boolean, required: true },
    roomCode: { type: String, required: true },
    inviteUrl: { type: String, required: true },
    lobby: { type: Object, required: true },
    myPlayerId: { type: String, default: null },
    lobbyError: { type: String, default: '' }
  },
  setup(props) {
    const ready = ref(false);

    const rules = reactive({
      stacking: true,
      allowDrawFourOnDrawTwo: true,
      allowDrawTwoOnDrawFour: false,
      chainPlay: true,
      mercyDraw: true
    });

    // B11: espelha as regras (e o "pronto") vindos do Host.
    watch(
      () => props.lobby.rules,
      (r) => {
        if (!r) return;
        if (r.stackDrawTwo !== undefined || r.stackDrawFour !== undefined || r.stacking !== undefined) {
          rules.stacking = r.stackDrawTwo !== undefined && r.stackDrawFour !== undefined
            ? !!(r.stackDrawTwo && r.stackDrawFour)
            : !!r.stacking;
        }
        for (const k of ['allowDrawFourOnDrawTwo', 'allowDrawTwoOnDrawFour', 'chainPlay', 'mercyDraw']) {
          if (r[k] !== undefined) rules[k] = !!r[k];
        }
      },
      { immediate: true, deep: true }
    );

    watch(
      () => (props.lobby.players || []).find((p) => p.id === props.myPlayerId),
      (me) => {
        if (me) ready.value = !!me.ready;
      },
      { immediate: true, deep: true }
    );

    const canStart = computed(() => {
      const players = props.lobby.players || [];
      return players.length >= 2 && players.every((p) => p.ready || p.isHost);
    });

    function toggleReady() {
      ready.value = !ready.value;
      props.client.send(MessageType.SET_READY, { ready: ready.value });
    }

    function sendRules() {
      if (!props.isHost) return;
      props.client.send(MessageType.UPDATE_RULES, {
        rules: {
          stacking: rules.stacking,
          stackDrawTwo: rules.stacking,
          stackDrawFour: rules.stacking,
          allowDrawFourOnDrawTwo: rules.allowDrawFourOnDrawTwo,
          allowDrawTwoOnDrawFour: rules.allowDrawTwoOnDrawFour,
          chainPlay: rules.chainPlay,
          mercyDraw: rules.mercyDraw
        }
      });
    }

    function startGame() {
      props.client.send(MessageType.START_GAME);
    }

    function copyLink() {
      navigator.clipboard?.writeText(props.inviteUrl).catch(() => {});
    }

    return { maxPlayers: MAX_PLAYERS, ready, rules, canStart, toggleReady, sendRules, startGame, copyLink };
  },
  template: `
    <section class="screen active">
      <div class="panel panel-lobby">
        <h2>Sala <span>{{ roomCode || '------' }}</span></h2>

        <div class="invite-box">
          <input :value="inviteUrl" type="text" readonly />
          <button class="btn btn-small" @click="copyLink">Copiar link</button>
        </div>
        <p class="hint">Compartilhe este link com seus amigos para que entrem na sala. O Host precisa manter esta aba aberta.</p>

        <p class="hint">Jogadores {{ (lobby.players || []).length }}/{{ maxPlayers }}</p>
        <ul class="player-list">
          <li v-for="p in lobby.players" :key="p.id">
            <span class="player-name">
              <span v-if="p.isHost" class="crown">👑</span> {{ p.name }}
            </span>
            <span
              class="status"
              :class="!p.connected ? 'offline' : (p.ready ? 'ready' : 'not-ready')"
            >{{ !p.connected ? 'OFFLINE' : (p.ready ? 'PRONTO' : 'NÃO PRONTO') }}</span>
          </li>
        </ul>

        <div v-if="isHost" class="rules-box">
          <h3>Regras da sala</h3>
          <label><input type="checkbox" v-model="rules.stacking" @change="sendRules" /> Permitir acúmulo (+2/+4)</label>
          <label><input type="checkbox" v-model="rules.allowDrawFourOnDrawTwo" @change="sendRules" /> +4 sobre +2 acumula</label>
          <label><input type="checkbox" v-model="rules.allowDrawTwoOnDrawFour" @change="sendRules" /> +2 sobre +4 acumula</label>
          <label><input type="checkbox" v-model="rules.chainPlay" @change="sendRules" /> Jogada em cadeia por número</label>
          <label><input type="checkbox" v-model="rules.mercyDraw" @change="sendRules" /> Compra da Misericórdia</label>
        </div>

        <div class="a11y-section">
          <h3>Acessibilidade</h3>
          <CardSizeControlComp variant="inline" />
        </div>

        <div class="lobby-actions">
          <button v-if="!isHost" class="btn btn-secondary" @click="toggleReady">
            {{ ready ? 'Cancelar' : 'Estou pronto' }}
          </button>
          <button v-if="isHost" class="btn btn-primary" :disabled="!canStart" @click="startGame">
            Iniciar partida
          </button>
        </div>
        <p class="error-text">{{ lobbyError }}</p>
      </div>
    </section>
  `
};
