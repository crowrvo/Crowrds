// public/src/App.js
import { createGameStore } from './composables/useGame.js';
import StartScreen from './components/StartScreen.js';
import LobbyScreen from './components/LobbyScreen.js';
import GameScreen from './components/GameScreen.js';
import VictoryScreen from './components/VictoryScreen.js';
import CrowPet from './components/CrowPet.js';
import ToastList from './components/ToastList.js';

export default {
  name: 'App',
  components: { StartScreen, LobbyScreen, GameScreen, VictoryScreen, ToastList, CrowPet },
  setup() {
    const store = createGameStore();

    const params = new URLSearchParams(location.search);
    const initialRoomCode = params.get('room') || '';

    store.connect(initialRoomCode);

    return { ...store, initialRoomCode };
  },
  template: `
    <div>
      <StartScreen
        v-if="screen === 'start'"
        :start-error="startError"
        :busy="busy"
        :initial-room-code="initialRoomCode"
        @create="createRoom"
        @join="joinRoom"
      />

      <LobbyScreen
        v-else-if="screen === 'lobby'"
        :client="client"
        :is-host="isHost"
        :room-code="roomCode"
        :invite-url="inviteUrl"
        :lobby="lobby"
        :lobby-error="lobbyError"
        :my-player-id="myPlayerId"
      />

      <GameScreen
        v-else-if="screen === 'game'"
        :client="client"
        :my-player-id="myPlayerId"
        :game="game"
        :uno-challenge="unoChallenge"
        :uno-result="unoResult"
        :fx-event="fxEvent"
        @uno-respond="respondUno"
      />

      <VictoryScreen
        v-else-if="screen === 'victory'"
        :client="client"
        :my-player-id="myPlayerId"
        :is-host="isHost"
        :game="game"
        @back-to-start="backToStart"
      />

      <CrowPet :screen="screen" :game="game" :lobby="lobby" :my-player-id="myPlayerId" :fx-event="fxEvent" />
      <ToastList :toasts="toasts" />
    </div>
  `
};
