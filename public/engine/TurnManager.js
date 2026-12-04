// src/game/TurnManager.js

export function nextIndex(currentIndex, direction, playerCount) {
  const next = (currentIndex + direction + playerCount) % playerCount;
  return next;
}

export function reverseDirection(direction) {
  return direction * -1;
}

/**
 * Avança o turno, aplicando skip quando necessário.
 * @param {object} gameState
 * @param {{skip?: boolean, reverse?: boolean, players: Array}} options
 */
export function advanceTurn(gameState, players, { skip = false, reverse = false } = {}) {
  if (reverse) {
    gameState.direction = reverseDirection(gameState.direction);

    if (players.length === 2) {
      skip = true;
    }
  }

  const currentIndex = players.findIndex((p) => p.id === gameState.currentPlayerId);
  let idx = nextIndex(currentIndex, gameState.direction, players.length);

  if (skip) {
    idx = nextIndex(idx, gameState.direction, players.length);
  }

  gameState.currentPlayerId = players[idx].id;
  return gameState.currentPlayerId;
}
