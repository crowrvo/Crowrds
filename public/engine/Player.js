// src/game/Player.js

export function createPlayer({ id, name, isHost = false }) {
  return {
    id,
    name,
    isHost,
    hand: [],
    connected: true,
    ready: false,
    hasCalledUno: false
  };
}

export function findPlayer(players, playerId) {
  return players.find((p) => p.id === playerId) || null;
}

export function removeCardFromHand(player, cardId) {
  const index = player.hand.findIndex((c) => c.id === cardId);
  if (index === -1) return null;
  const [card] = player.hand.splice(index, 1);
  return card;
}
