// Desafio UNO: lógica pura (sem DOM/rede/crypto). rng injetável.
import { UnoOutcome, UnoReason } from '../shared/MessageProtocol.js';

export const DELAY_MIN_MS = 800;
export const DELAY_MAX_MS = 2500;
export const RESPONSE_WINDOW_MS = 3000;
export const NETWORK_GRACE_MS = 1500;
export const MIN_REACTION_MS = 100;

const POS_MIN = 0.1;
const POS_MAX = 0.9;

let challengeSeq = 0;

export function createUnoChallenge({ targetId, participants, rng = Math.random }) {
  challengeSeq += 1;
  const delayMs = DELAY_MIN_MS + Math.floor(rng() * (DELAY_MAX_MS - DELAY_MIN_MS + 1));
  const pos = () => POS_MIN + rng() * (POS_MAX - POS_MIN);
  return {
    id: `uno-${challengeSeq}`,
    targetId,
    participants: [...participants],
    delayMs,
    position: { x: pos(), y: pos() },
    windowMs: RESPONSE_WINDOW_MS,
    responses: {}
  };
}

function isValidReaction(ms, windowMs) {
  return Number.isFinite(ms) && ms >= MIN_REACTION_MS && ms <= windowMs;
}

/** Registra a 1ª resposta de um participante. Retorna true se aceita. */
export function recordResponse(challenge, playerId, { falseStart = false, reactionMs = null } = {}) {
  if (!challenge.participants.includes(playerId)) return false;
  if (challenge.responses[playerId]) return false;
  const hasValue = reactionMs !== null && reactionMs !== undefined;
  const valid = !falseStart && hasValue && isValidReaction(reactionMs, challenge.windowMs);
  // queimada: falsa largada declarada ou tempo inválido (não finito, < mínimo, > janela)
  const burned = Boolean(falseStart) || (hasValue && !valid);
  challenge.responses[playerId] = {
    falseStart: burned,
    reactionMs: valid ? reactionMs : null,
    valid
  };
  return true;
}

export function allResponded(challenge) {
  return challenge.participants.every((id) => challenge.responses[id]);
}

/** @returns {{outcome, winnerId, reason, results}} */
export function decideUnoChallenge(challenge) {
  const results = challenge.participants.map((playerId) => {
    const r = challenge.responses[playerId];
    return {
      playerId,
      reactionMs: r && r.valid ? r.reactionMs : null,
      falseStart: r ? r.falseStart : false
    };
  });

  const valid = results.filter((r) => r.reactionMs !== null);
  if (valid.length === 0) {
    return { outcome: UnoOutcome.SAFE, winnerId: null, reason: UnoReason.NO_VALID_RESPONSE, results };
  }

  const best = Math.min(...valid.map((r) => r.reactionMs));
  const fastest = valid.filter((r) => r.reactionMs === best);
  const targetInFastest = fastest.some((r) => r.playerId === challenge.targetId);

  if (targetInFastest) {
    return {
      outcome: UnoOutcome.SAFE,
      winnerId: challenge.targetId,
      reason: fastest.length === 1 ? UnoReason.TARGET_FASTEST : UnoReason.TIE_FAVORS_TARGET,
      results
    };
  }
  // fastest segue a ordem dos participantes (= ordem dos jogadores)
  return { outcome: UnoOutcome.PENALIZED, winnerId: fastest[0].playerId, reason: UnoReason.CAUGHT, results };
}
