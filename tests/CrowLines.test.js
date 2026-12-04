import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LINES, MIN_VARIANTS, MAX_LINE_LENGTH, interpolate, pick, resetPick } from '../public/src/crow/lines.js';

test('interpolate troca {nome}, {cor}, {n} e vazio para ausentes', () => {
  assert.equal(interpolate('{nome} quer {cor} x{n}', { nome: 'Ana', cor: 'AZUL', n: 3 }), 'Ana quer AZUL x3');
  assert.equal(interpolate('Oi {vitima}!', {}), 'Oi !');
  assert.equal(interpolate('{nome} jogou. {nome} venceu!', { nome: 'você' }), 'Você jogou. Você venceu!');
});

test('pick interpola e nunca repete a última fala da categoria', () => {
  resetPick();
  let prev = null;
  for (let i = 0; i < 300; i++) {
    const t = pick('skip', { nome: 'Ana', vitima: 'Bia' });
    assert.ok(t.length > 0 && !t.includes('{'));
    assert.notEqual(t, prev);
    prev = t;
  }
  // rng adversarial (sempre o mesmo índice) também não repete
  resetPick();
  const a = pick('poke', {}, () => 0);
  const b = pick('poke', {}, () => 0);
  assert.notEqual(a, b);
});

test('categorias têm o mínimo de variações e sem duplicatas', () => {
  for (const [cat, list] of Object.entries(LINES)) {
    assert.ok(list.length >= MIN_VARIANTS[cat], `${cat}: ${list.length} < ${MIN_VARIANTS[cat]}`);
    assert.equal(new Set(list).size, list.length, `${cat} tem duplicatas`);
  }
});

test('nenhuma fala passa do limite (com variáveis típicas)', () => {
  const vars = { nome: 'Fulaninho', vitima: 'Ciclaninha', cor: 'AMARELO', n: 12, carta: '9 amarelo' };
  for (const [cat, list] of Object.entries(LINES)) {
    for (const l of list) {
      assert.ok(l.length <= MAX_LINE_LENGTH, `${cat}: "${l}" (${l.length})`);
      assert.ok(interpolate(l, vars).length <= MAX_LINE_LENGTH + 10, `${cat} interpolada longa: ${l}`);
    }
  }
});

test('lines.js é importável no Node (sem window/document/Vue)', () => {
  const src = readFileSync(new URL('../public/src/crow/lines.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/\b(window|document|Vue|localStorage)\b/.test(src));
});
