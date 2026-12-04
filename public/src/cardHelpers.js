// public/src/cardHelpers.js
const LABELS = {
  SKIP: '⊘',
  REVERSE: '⇄',
  DRAW_TWO: '+2',
  WILD: '★',
  DRAW_FOUR: '+4'
};

export function cardColorClass(card) {
  if (!card || !card.color) return 'card-wild';
  return `card-${card.color.toLowerCase()}`;
}

export function cardLabel(card) {
  if (!card) return '';
  if (card.type === 'NUMBER') return String(card.number);
  return LABELS[card.type] || '?';
}
