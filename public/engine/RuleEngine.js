// src/game/RuleEngine.js
// Regras configuráveis da sala.

export function createDefaultRules(overrides = {}) {
  return {
    stacking: true,
    stackDrawTwo: true,
    stackDrawFour: true,
    allowDrawTwoOnDrawFour: false,
    allowDrawFourOnDrawTwo: true,
    chainPlay: true,
    mercyDraw: true,
    ...overrides
  };
}
